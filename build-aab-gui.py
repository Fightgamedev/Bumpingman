#!/usr/bin/env python3
"""
Bumping Man — Google Play Signed AAB Builder (GUI + Live Debug Console)

Supports:
  - GTK 3 (primary — native on Linux Mint, Ubuntu, XFCE, GNOME, MATE)
  - Tkinter (automatic fallback when GTK 3 is unavailable)
  - Headless CLI checks (--check-only / --repair-permissions / --json-status)

Security guarantees:
  - Passwords are NEVER saved to disk, written to logs, or passed via CLI flags.
  - Passwords are scrubbed from every line displayed in the Debug Console and log file.
  - Keystores are generated with owner-only permissions (0600).
"""

from __future__ import annotations

import json
import os
import platform
import queue
import re
import shutil
import signal
import stat
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

APP_NAME = "Bumping Man"
APP_ID = "com.bumpingman.arcade"
DEFAULT_ALIAS = "upload"
DEFAULT_KEYSTORE_NAME = "bumping-man-upload.jks"
MIN_NODE_MAJOR = 20
REQUIRED_JAVA_MAJOR = 21
ANDROID_COMPILE_SDK = "36"
ANDROID_BUILD_TOOLS = "36.0.0"

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_DIR = SCRIPT_DIR
XDG_DATA_HOME = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local" / "share"))
TOOLS_DIR = XDG_DATA_HOME / "bumping-man-tools"
JDK_DIR = TOOLS_DIR / "jdk-21"
SDK_DIR = TOOLS_DIR / "android-sdk"
NODE_DIR = TOOLS_DIR / "node"
PREFS_FILE = TOOLS_DIR / "builder-prefs.json"
LOG_FILE = Path("/tmp/bumping-man-aab-build.log")

REQUIRED_PROJECT_FILES: List[str] = [
    "package.json",
    "vite.config.ts",
    "tsconfig.json",
    "capacitor.config.json",
    "index.html",
    "src/App.tsx",
    "src/main.tsx",
    "android/build.gradle",
    "android/app/build.gradle",
    "android/gradlew",
    "android/gradle/wrapper/gradle-wrapper.jar",
    "android/gradle/wrapper/gradle-wrapper.properties",
    "public/assets/models/bumping_man.glb",
    "public/assets/models/npc_headphone_guy.glb",
    "public/assets/models/npc_ramen_customer.glb",
    "public/assets/models/npc_salaryman.glb",
    "public/assets/models/npc_tourist.glb",
]

EXECUTABLE_FILES: List[str] = [
    "build-aab-linux.sh",
    "build-aab-gui.py",
    "Build Bumping Man AAB.desktop",
    "android/gradlew",
]

CMDLINE_TOOLS_FALLBACK_VERSIONS = ["15859902", "13114758", "11076708"]


# ---------------------------------------------------------------------------
# Data models
# ---------------------------------------------------------------------------

@dataclass
class CheckResult:
    name: str
    ok: bool
    detail: str
    category: str = "tool"  # "tool" | "file" | "perm"


@dataclass
class EnvStatus:
    version_name: str = "1.0.0"
    java_home: Optional[Path] = None
    java_detail: str = "Not found"
    node_bin: Optional[Path] = None
    node_detail: str = "Not found"
    sdk_dir: Optional[Path] = None
    sdk_detail: str = "Not found"
    deps_ok: bool = False
    deps_detail: str = "Missing"
    disk_free_mb: int = 0
    missing_files: List[str] = field(default_factory=list)
    non_exec_files: List[str] = field(default_factory=list)
    stale_local_props: bool = False
    git_remote_url: str = ""
    checks: List[CheckResult] = field(default_factory=list)

    @property
    def tools_ready(self) -> bool:
        return bool(self.java_home and self.node_bin and self.sdk_dir)

    @property
    def files_ready(self) -> bool:
        return len(self.missing_files) == 0


# ---------------------------------------------------------------------------
# Preferences (non-secret only, e.g. last key folder & GitHub repo URL)
# ---------------------------------------------------------------------------

def load_prefs() -> Dict[str, str]:
    try:
        if PREFS_FILE.is_file():
            data = json.loads(PREFS_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return {str(k): str(v) for k, v in data.items() if "pass" not in str(k).lower()}
    except Exception:
        pass
    return {}


def save_prefs(prefs: Dict[str, str]) -> None:
    try:
        safe = {k: v for k, v in prefs.items() if "pass" not in k.lower()}
        TOOLS_DIR.mkdir(parents=True, exist_ok=True)
        PREFS_FILE.write_text(json.dumps(safe, indent=2), encoding="utf-8")
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Shared Backend Engine (pure stdlib, fully testable headless)
# ---------------------------------------------------------------------------

class BuilderCore:
    def __init__(
        self,
        project_dir: Path = PROJECT_DIR,
        on_log: Optional[Callable[[str, str], None]] = None,
        on_progress: Optional[Callable[[float, str], None]] = None,
    ) -> None:
        self.project_dir = project_dir.resolve()
        self._on_log = on_log or (lambda level, text: print(f"[{level}] {text}"))
        self._on_progress = on_progress or (lambda frac, label: None)
        self._secrets: List[str] = []
        self._active_proc: Optional[subprocess.Popen] = None
        self._cancel_requested = False
        self._log_lock = threading.Lock()
        self._init_log_file()

    def _init_log_file(self) -> None:
        try:
            LOG_FILE.write_text(
                f"=== {APP_NAME} Google Play AAB Build Log ===\n"
                f"Started: {time.strftime('%Y-%m-%d %H:%M:%S')}\n"
                f"Project: {self.project_dir}\n"
                f"Tools cache: {TOOLS_DIR}\n\n",
                encoding="utf-8",
            )
            os.chmod(LOG_FILE, 0o600)
        except Exception:
            pass

    def register_secret(self, secret: str) -> None:
        if secret and len(secret) >= 3 and secret not in self._secrets:
            self._secrets.append(secret)

    def clear_secrets(self) -> None:
        self._secrets.clear()

    def scrub(self, text: str) -> str:
        out = text
        for sec in self._secrets:
            if sec and sec in out:
                out = out.replace(sec, "***")
        return out

    def log(self, text: str, level: str = "INFO") -> None:
        clean = self.scrub(str(text)).rstrip("\n")
        ts = time.strftime("%H:%M:%S")
        line = f"[{ts}] [{level}] {clean}\n"
        with self._log_lock:
            try:
                with LOG_FILE.open("a", encoding="utf-8") as fh:
                    fh.write(line)
            except Exception:
                pass
        self._on_log(level, clean)

    def progress(self, fraction: float, label: str) -> None:
        self._on_progress(max(0.0, min(1.0, fraction)), label)

    def request_cancel(self) -> None:
        self._cancel_requested = True
        proc = self._active_proc
        if proc and proc.poll() is None:
            self.log("Stopping active command...", "WARN")
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            except Exception:
                try:
                    proc.terminate()
                except Exception:
                    pass

    def reset_cancel(self) -> None:
        self._cancel_requested = False

    def is_cancelled(self) -> bool:
        return self._cancel_requested

    # -- Detection helpers --------------------------------------------------

    def read_version_name(self) -> str:
        gradle_file = self.project_dir / "android" / "app" / "build.gradle"
        if gradle_file.is_file():
            try:
                text = gradle_file.read_text(encoding="utf-8", errors="replace")
                m = re.search(r'versionName\s+"([^"]+)"', text)
                if m:
                    return m.group(1)
            except Exception:
                pass
        return "1.0.0"

    @staticmethod
    def _detect_arch() -> str:
        m = platform.machine().lower()
        if m in ("x86_64", "amd64"):
            return "x64"
        if m in ("aarch64", "arm64"):
            return "aarch64"
        raise RuntimeError(f"Unsupported Linux CPU architecture: {m}")

    @staticmethod
    def _java_major(java_bin: Path) -> int:
        if not (java_bin.is_file() and os.access(java_bin, os.X_OK)):
            return 0
        try:
            proc = subprocess.run(
                [str(java_bin), "-version"],
                capture_output=True,
                text=True,
                timeout=10,
            )
            first = ((proc.stderr or "") + "\n" + (proc.stdout or "")).strip().splitlines()
            if not first:
                return 0
            m = re.search(r'version "(\d+)(?:\.\d+)?', first[0])
            return int(m.group(1)) if m else 0
        except Exception:
            return 0

    @staticmethod
    def _node_major(node_bin: Path) -> int:
        if not (node_bin.is_file() and os.access(node_bin, os.X_OK)):
            return 0
        try:
            proc = subprocess.run(
                [str(node_bin), "-v"],
                capture_output=True,
                text=True,
                timeout=10,
            )
            m = re.match(r"v(\d+)", (proc.stdout or "").strip())
            return int(m.group(1)) if m else 0
        except Exception:
            return 0

    def find_valid_java(self) -> Tuple[Optional[Path], str]:
        candidates: List[Path] = []
        env_java = os.environ.get("JAVA_HOME")
        if env_java:
            candidates.append(Path(env_java) / "bin" / "java")
        which_java = shutil.which("java")
        if which_java:
            candidates.append(Path(which_java))
        candidates.append(JDK_DIR / "bin" / "java")

        found_other = ""
        for cand in candidates:
            major = self._java_major(cand)
            if major == REQUIRED_JAVA_MAJOR:
                return cand.resolve().parent.parent, f"Java {major} ({cand.resolve().parent.parent})"
            if major > 0 and not found_other:
                found_other = f"Found Java {major} (need Java {REQUIRED_JAVA_MAJOR})"
        return None, found_other or f"Not installed (will install Temurin JDK {REQUIRED_JAVA_MAJOR})"

    def find_valid_node(self) -> Tuple[Optional[Path], str]:
        candidates: List[Path] = []
        which_node = shutil.which("node")
        if which_node:
            candidates.append(Path(which_node))
        candidates.append(NODE_DIR / "bin" / "node")

        found_other = ""
        for cand in candidates:
            major = self._node_major(cand)
            if major >= MIN_NODE_MAJOR:
                return cand.resolve().parent, f"Node v{major} ({cand.resolve().parent})"
            if major > 0 and not found_other:
                found_other = f"Found Node v{major} (need v{MIN_NODE_MAJOR}+)"
        return None, found_other or "Not installed (will install Node.js 22 LTS)"

    def find_valid_sdk(self) -> Tuple[Optional[Path], str]:
        candidates: List[Path] = []
        for env_key in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
            val = os.environ.get(env_key)
            if val:
                candidates.append(Path(val))
        candidates.append(Path.home() / "Android" / "Sdk")
        candidates.append(SDK_DIR)

        for cand in candidates:
            plat = cand / "platforms" / f"android-{ANDROID_COMPILE_SDK}"
            bt = cand / "build-tools" / ANDROID_BUILD_TOOLS
            if plat.is_dir() and bt.is_dir():
                return cand, f"SDK {ANDROID_COMPILE_SDK} ({cand})"
        return None, f"Missing API {ANDROID_COMPILE_SDK} / build-tools {ANDROID_BUILD_TOOLS}"

    def _detect_git_remote(self) -> str:
        if not shutil.which("git"):
            return ""
        try:
            proc = subprocess.run(
                ["git", "-C", str(self.project_dir), "remote", "get-url", "origin"],
                capture_output=True,
                text=True,
                timeout=5,
            )
            if proc.returncode == 0:
                return proc.stdout.strip()
        except Exception:
            pass
        return ""

    def _check_stale_local_props(self) -> bool:
        lp = self.project_dir / "android" / "local.properties"
        if not lp.is_file():
            return False
        try:
            for line in lp.read_text(encoding="utf-8", errors="replace").splitlines():
                if line.strip().startswith("sdk.dir="):
                    val = line.split("=", 1)[1].strip().replace("\\:", ":").replace("\\\\", "\\")
                    if val and not Path(val).is_dir():
                        return True
        except Exception:
            pass
        return False

    def inspect(self) -> EnvStatus:
        st = EnvStatus(version_name=self.read_version_name())

        st.java_home, st.java_detail = self.find_valid_java()
        st.node_bin, st.node_detail = self.find_valid_node()
        st.sdk_dir, st.sdk_detail = self.find_valid_sdk()

        nm = self.project_dir / "node_modules" / ".bin"
        if (nm / "vite").exists() and (nm / "cap").exists() and (nm / "tsc").exists():
            st.deps_ok = True
            st.deps_detail = "Installed"
        else:
            st.deps_ok = False
            st.deps_detail = "Will run npm install"

        try:
            usage = shutil.disk_usage(Path.home())
            st.disk_free_mb = int(usage.free // (1024 * 1024))
        except Exception:
            st.disk_free_mb = 99999

        for rel in REQUIRED_PROJECT_FILES:
            if not (self.project_dir / rel).is_file():
                st.missing_files.append(rel)

        for rel in EXECUTABLE_FILES:
            fp = self.project_dir / rel
            if fp.is_file() and not os.access(fp, os.X_OK):
                st.non_exec_files.append(rel)

        st.stale_local_props = self._check_stale_local_props()
        st.git_remote_url = self._detect_git_remote()

        st.checks = [
            CheckResult("Node.js 20+", st.node_bin is not None, st.node_detail, "tool"),
            CheckResult("Java 21 (JDK)", st.java_home is not None, st.java_detail, "tool"),
            CheckResult(f"Android SDK {ANDROID_COMPILE_SDK}", st.sdk_dir is not None, st.sdk_detail, "tool"),
            CheckResult("Project packages", st.deps_ok, st.deps_detail, "tool"),
            CheckResult(
                "Disk space",
                st.disk_free_mb >= 2500,
                f"{st.disk_free_mb / 1024:.1f} GB free",
                "tool",
            ),
            CheckResult(
                "Project files",
                len(st.missing_files) == 0,
                "All present" if not st.missing_files else f"{len(st.missing_files)} missing",
                "file",
            ),
            CheckResult(
                "Script permissions",
                len(st.non_exec_files) == 0,
                "Executable" if not st.non_exec_files else f"{len(st.non_exec_files)} need chmod +x",
                "perm",
            ),
        ]
        if st.stale_local_props:
            st.checks.append(
                CheckResult("android/local.properties", False, "Points to old SDK path (will repair)", "perm")
            )
        return st

    def is_inside_project_or_git(self, target_dir: Path) -> bool:
        try:
            real_dir = target_dir.resolve()
            real_proj = self.project_dir.resolve()
            if real_dir == real_proj or real_proj in real_dir.parents:
                return True
            if shutil.which("git"):
                p1 = subprocess.run(
                    ["git", "-C", str(real_dir), "rev-parse", "--show-toplevel"],
                    capture_output=True, text=True, timeout=5,
                )
                p2 = subprocess.run(
                    ["git", "-C", str(real_proj), "rev-parse", "--show-toplevel"],
                    capture_output=True, text=True, timeout=5,
                )
                if p1.returncode == 0 and p2.returncode == 0 and p1.stdout.strip() == p2.stdout.strip():
                    return True
        except Exception:
            pass
        return False

    # -- Subprocess runner with live console streaming ----------------------

    def build_env(self, status: EnvStatus, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
        env = os.environ.copy()
        path_parts: List[str] = []
        if status.node_bin:
            path_parts.append(str(status.node_bin))
        if status.java_home:
            env["JAVA_HOME"] = str(status.java_home)
            path_parts.append(str(status.java_home / "bin"))
        if status.sdk_dir:
            env["ANDROID_HOME"] = str(status.sdk_dir)
            env["ANDROID_SDK_ROOT"] = str(status.sdk_dir)
            path_parts.append(str(status.sdk_dir / "platform-tools"))
            path_parts.append(str(status.sdk_dir / "cmdline-tools" / "latest" / "bin"))
        path_parts.append(env.get("PATH", ""))
        env["PATH"] = ":".join(p for p in path_parts if p)
        if extra:
            env.update(extra)
        return env

    def run_cmd(
        self,
        cmd: List[str],
        cwd: Optional[Path] = None,
        env: Optional[Dict[str, str]] = None,
        stdin_text: Optional[str] = None,
        display_cmd: Optional[str] = None,
    ) -> int:
        if self._cancel_requested:
            raise RuntimeError("Cancelled by user.")
        shown = display_cmd or " ".join(cmd)
        self.log(f"$ {shown}", "CMD")
        proc = subprocess.Popen(
            cmd,
            cwd=str(cwd) if cwd else None,
            env=env,
            stdin=subprocess.PIPE if stdin_text is not None else None,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            errors="replace",
            start_new_session=True,
        )
        self._active_proc = proc
        try:
            if stdin_text is not None and proc.stdin is not None:
                try:
                    proc.stdin.write(stdin_text)
                    proc.stdin.flush()
                    proc.stdin.close()
                except Exception:
                    pass
            if proc.stdout is not None:
                for raw in proc.stdout:
                    line = raw.rstrip("\r\n")
                    if line:
                        lvl = "INFO"
                        low = line.lower()
                        if any(k in low for k in ("error:", "failure:", "exception", "failed", "fatal:")):
                            lvl = "ERROR"
                        elif any(k in low for k in ("warning:", "warn:", "deprecated")):
                            lvl = "WARN"
                        self.log(line, lvl)
            proc.wait()
            if self._cancel_requested:
                raise RuntimeError("Cancelled by user.")
            return proc.returncode
        finally:
            self._active_proc = None

    # -- Download helpers with live progress --------------------------------

    def download_file(self, url: str, dest: Path, label: str = "file") -> None:
        self.log(f"Downloading {label}: {url}", "CMD")
        req = urllib.request.Request(url, headers={"User-Agent": "BumpingMan-AAB-Builder/2.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            total = int(resp.headers.get("Content-Length") or 0)
            downloaded = 0
            last_pct = -1
            dest.parent.mkdir(parents=True, exist_ok=True)
            with dest.open("wb") as out:
                while True:
                    if self._cancel_requested:
                        raise RuntimeError("Download cancelled by user.")
                    chunk = resp.read(256 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
                    downloaded += len(chunk)
                    if total > 0:
                        pct = int(downloaded * 100 / total)
                        if pct >= last_pct + 10 or pct == 100:
                            last_pct = pct
                            self.log(
                                f"  {label}: {pct}% ({downloaded / 1048576:.1f} / {total / 1048576:.1f} MB)",
                                "INFO",
                            )
                    elif downloaded % (5 * 1048576) < 256 * 1024:
                        self.log(f"  {label}: {downloaded / 1048576:.1f} MB downloaded...", "INFO")
        self.log(f"Downloaded {label} ({downloaded / 1048576:.1f} MB).", "OK")

    @staticmethod
    def fetch_text(url: str) -> str:
        req = urllib.request.Request(url, headers={"User-Agent": "BumpingMan-AAB-Builder/2.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.read().decode("utf-8", errors="replace")

    # -- Repair: permissions, stale local.properties, missing repo files ----

    def repair_permissions(self) -> List[str]:
        fixed: List[str] = []
        for rel in EXECUTABLE_FILES:
            fp = self.project_dir / rel
            if fp.is_file() and not os.access(fp, os.X_OK):
                try:
                    mode = fp.stat().st_mode
                    os.chmod(fp, mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
                    fixed.append(rel)
                    self.log(f"Marked executable: {rel}", "OK")
                except Exception as exc:
                    self.log(f"Could not chmod +x {rel}: {exc}", "WARN")
        return fixed

    def repair_local_properties(self, sdk_dir: Optional[Path]) -> None:
        if not sdk_dir:
            return
        android_dir = self.project_dir / "android"
        if not android_dir.is_dir():
            return
        lp = android_dir / "local.properties"
        if self._check_stale_local_props() or not lp.exists():
            escaped = str(sdk_dir).replace("\\", "\\\\").replace(":", "\\:")
            lp.write_text(f"sdk.dir={escaped}\n", encoding="utf-8")
            self.log(f"Updated android/local.properties -> {sdk_dir}", "OK")

    @staticmethod
    def github_url_to_zip_urls(raw_url: str) -> List[str]:
        url = raw_url.strip().rstrip("/")
        if not url:
            return []
        if url.endswith(".zip"):
            return [url]
        if url.startswith("git@github.com:"):
            path = url.split("git@github.com:", 1)[1]
            url = f"https://github.com/{path}"
        if url.endswith(".git"):
            url = url[:-4]
        if "github.com/" in url:
            m = re.match(r"https?://github\.com/([^/]+)/([^/]+)", url)
            if m:
                owner, repo = m.group(1), m.group(2)
                return [
                    f"https://github.com/{owner}/{repo}/archive/refs/heads/main.zip",
                    f"https://github.com/{owner}/{repo}/archive/refs/heads/master.zip",
                ]
        return [url]

    def repair_missing_files_from_git(self, missing: List[str]) -> List[str]:
        if not missing or not shutil.which("git"):
            return []
        if not (self.project_dir / ".git").exists():
            return []
        self.log("Attempting to restore missing files via git checkout...", "STEP")
        restored: List[str] = []
        for rel in missing:
            rc = self.run_cmd(["git", "-C", str(self.project_dir), "checkout", "--", rel])
            if rc == 0 and (self.project_dir / rel).is_file():
                restored.append(rel)
                self.log(f"Restored from git: {rel}", "OK")
        return restored

    def repair_missing_files_from_github_zip(
        self,
        repo_or_zip_url: str,
        missing: List[str],
        refresh_scripts: bool = False,
    ) -> List[str]:
        urls = self.github_url_to_zip_urls(repo_or_zip_url)
        if not urls:
            raise RuntimeError("No valid GitHub repository or ZIP URL provided.")

        with tempfile.TemporaryDirectory(prefix="bumping-man-repair-") as td:
            tmp = Path(td)
            archive = tmp / "repo.zip"
            last_err: Optional[Exception] = None
            downloaded = False
            for url in urls:
                try:
                    self.download_file(url, archive, label="project archive")
                    downloaded = True
                    break
                except Exception as exc:
                    last_err = exc
                    self.log(f"Could not fetch {url}: {exc}", "WARN")
            if not downloaded:
                raise RuntimeError(f"Failed to download project archive: {last_err}")

            extract_dir = tmp / "extracted"
            self.log("Extracting archive to inspect missing files...", "STEP")
            with zipfile.ZipFile(archive, "r") as zf:
                zf.extractall(extract_dir)

            # Find archive root (GitHub zips wrap contents inside <repo>-main/)
            children = [p for p in extract_dir.iterdir()]
            src_root = children[0] if len(children) == 1 and children[0].is_dir() else extract_dir

            targets = list(missing)
            if refresh_scripts:
                for extra in (
                    "build-aab-linux.sh",
                    "build-aab-gui.py",
                    "Build Bumping Man AAB.desktop",
                    "bumping-man-aab-builder.desktop.template",
                ):
                    if extra not in targets:
                        targets.append(extra)

            restored: List[str] = []
            for rel in targets:
                src_file = src_root / rel
                dst_file = self.project_dir / rel
                if src_file.is_file():
                    dst_file.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src_file, dst_file)
                    restored.append(rel)
                    self.log(f"Restored: {rel}", "OK")
                else:
                    self.log(f"Not found in archive: {rel}", "WARN")

            # Also restore any missing directories referenced by build (e.g., src/, android/, public/)
            for top in ("src", "android", "public"):
                src_top = src_root / top
                dst_top = self.project_dir / top
                if src_top.is_dir():
                    for f in src_top.rglob("*"):
                        if not f.is_file():
                            continue
                        rel = f.relative_to(src_root).as_posix()
                        # Never copy local secrets or build outputs
                        if any(skip in rel for skip in ("/build/", "/.gradle/", "keystore.properties", ".jks", ".keystore")):
                            continue
                        target = dst_top / f.relative_to(src_top)
                        if not target.exists():
                            target.parent.mkdir(parents=True, exist_ok=True)
                            shutil.copy2(f, target)
                            if rel not in restored:
                                restored.append(rel)
                                self.log(f"Restored missing asset/source: {rel}", "OK")
            return restored

    # -- Provision missing portable tools -----------------------------------

    def install_portable_node(self) -> Path:
        arch = self._detect_arch()
        node_arch = "arm64" if arch == "aarch64" else "x64"
        self.log("Checking latest Node.js 22 LTS release...", "STEP")
        html = self.fetch_text("https://nodejs.org/dist/latest-v22.x/")
        m = re.search(rf"node-v22\.\d+\.\d+-linux-{node_arch}\.tar\.xz", html)
        if not m:
            raise RuntimeError("Could not detect latest Node.js 22 Linux download URL.")
        tarball = m.group(0)
        url = f"https://nodejs.org/dist/latest-v22.x/{tarball}"

        with tempfile.TemporaryDirectory(prefix="bm-node-") as td:
            archive = Path(td) / tarball
            self.download_file(url, archive, label=tarball)
            self.log(f"Unpacking Node.js into {NODE_DIR}...", "STEP")
            if NODE_DIR.exists():
                shutil.rmtree(NODE_DIR)
            NODE_DIR.mkdir(parents=True, exist_ok=True)
            with tarfile.open(archive, "r:xz") as tf:
                for member in tf.getmembers():
                    parts = Path(member.name).parts[1:]
                    if not parts:
                        continue
                    member.name = str(Path(*parts))
                    tf.extract(member, NODE_DIR)
        node_bin = NODE_DIR / "bin"
        self.log(f"Installed Node.js 22 to {node_bin}", "OK")
        return node_bin

    def install_portable_jdk(self) -> Path:
        arch = self._detect_arch()
        url = f"https://api.adoptium.net/v3/binary/latest/21/ga/linux/{arch}/jdk/hotspot/normal/eclipse"
        with tempfile.TemporaryDirectory(prefix="bm-jdk-") as td:
            archive = Path(td) / "temurin-21.tar.gz"
            self.download_file(url, archive, label="Temurin JDK 21")
            self.log(f"Unpacking Java 21 into {JDK_DIR}...", "STEP")
            if JDK_DIR.exists():
                shutil.rmtree(JDK_DIR)
            JDK_DIR.mkdir(parents=True, exist_ok=True)
            with tarfile.open(archive, "r:gz") as tf:
                for member in tf.getmembers():
                    parts = Path(member.name).parts[1:]
                    if not parts:
                        continue
                    member.name = str(Path(*parts))
                    tf.extract(member, JDK_DIR)
        self.log(f"Installed Java 21 to {JDK_DIR}", "OK")
        return JDK_DIR

    def install_android_sdk(self, status: EnvStatus) -> Path:
        clt_latest = SDK_DIR / "cmdline-tools" / "latest"
        sdkmanager = clt_latest / "bin" / "sdkmanager"

        if not (sdkmanager.is_file() and os.access(sdkmanager, os.X_OK)):
            self.log("Resolving latest Google Android Command-Line Tools URL...", "STEP")
            urls: List[str] = []
            try:
                html = self.fetch_text("https://developer.android.com/studio")
                m = re.search(
                    r"https://dl\.google\.com/android/repository/commandlinetools-linux-\d+_latest\.zip",
                    html,
                )
                if m:
                    urls.append(m.group(0))
            except Exception as exc:
                self.log(f"Could not scrape studio page ({exc}); trying known versions.", "WARN")
            for ver in CMDLINE_TOOLS_FALLBACK_VERSIONS:
                u = f"https://dl.google.com/android/repository/commandlinetools-linux-{ver}_latest.zip"
                if u not in urls:
                    urls.append(u)

            with tempfile.TemporaryDirectory(prefix="bm-sdk-") as td:
                archive = Path(td) / "cmdline-tools.zip"
                fetched = False
                for u in urls:
                    try:
                        self.download_file(u, archive, label="Android Command-Line Tools")
                        fetched = True
                        break
                    except Exception as exc:
                        self.log(f"Failed {u}: {exc}", "WARN")
                if not fetched:
                    raise RuntimeError("Could not download Android Command-Line Tools. Check your internet.")

                extract_dir = Path(td) / "clt"
                self.log("Unpacking Android Command-Line Tools...", "STEP")
                with zipfile.ZipFile(archive, "r") as zf:
                    zf.extractall(extract_dir)
                if clt_latest.exists():
                    shutil.rmtree(clt_latest)
                clt_latest.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(extract_dir / "cmdline-tools"), str(clt_latest))
                for bin_file in (clt_latest / "bin").glob("*"):
                    try:
                        os.chmod(bin_file, bin_file.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
                    except Exception:
                        pass

        env = self.build_env(status)
        self.log("Accepting Android SDK licenses...", "STEP")
        self.run_cmd(
            [str(sdkmanager), f"--sdk_root={SDK_DIR}", "--licenses"],
            env=env,
            stdin_text="y\n" * 40,
            display_cmd="sdkmanager --licenses",
        )
        self.log(
            f"Installing Android SDK {ANDROID_COMPILE_SDK} & Build Tools {ANDROID_BUILD_TOOLS}...",
            "STEP",
        )
        rc = self.run_cmd(
            [
                str(sdkmanager),
                f"--sdk_root={SDK_DIR}",
                "platform-tools",
                f"platforms;android-{ANDROID_COMPILE_SDK}",
                f"build-tools;{ANDROID_BUILD_TOOLS}",
            ],
            env=env,
        )
        if rc != 0:
            raise RuntimeError(f"sdkmanager failed with exit code {rc}.")
        self.log(f"Installed Android SDK {ANDROID_COMPILE_SDK} to {SDK_DIR}", "OK")
        return SDK_DIR

    # -- Keystore helpers ---------------------------------------------------

    def verify_keystore(self, status: EnvStatus, keystore_path: Path, alias: str, password: str) -> bool:
        self.register_secret(password)
        keytool_bin = str(status.java_home / "bin" / "keytool") if status.java_home else "keytool"
        env = self.build_env(status, {"KEYTOOL_STORE_PASS": password})
        proc = subprocess.run(
            [
                keytool_bin,
                "-list",
                "-keystore", str(keystore_path),
                "-alias", alias,
                "-storepass:env", "KEYTOOL_STORE_PASS",
            ],
            env=env,
            capture_output=True,
            text=True,
            timeout=20,
        )
        return proc.returncode == 0

    def create_keystore(
        self,
        status: EnvStatus,
        keystore_path: Path,
        alias: str,
        creator_name: str,
        password: str,
    ) -> None:
        self.register_secret(password)
        safe_name = re.sub(r'[",=\\+<>#;]', "", creator_name).strip() or APP_NAME
        safe_alias = re.sub(r"\s+", "", alias).strip() or DEFAULT_ALIAS
        keystore_path.parent.mkdir(parents=True, exist_ok=True)
        keytool_bin = str(status.java_home / "bin" / "keytool") if status.java_home else "keytool"
        env = self.build_env(status, {"KEYTOOL_STORE_PASS": password, "KEYTOOL_KEY_PASS": password})
        rc = self.run_cmd(
            [
                keytool_bin,
                "-genkeypair",
                "-v",
                "-keystore", str(keystore_path),
                "-alias", safe_alias,
                "-keyalg", "RSA",
                "-keysize", "2048",
                "-validity", "10000",
                "-storetype", "PKCS12",
                "-dname", f"CN={safe_name}, O={safe_name}, C=US",
                "-storepass:env", "KEYTOOL_STORE_PASS",
                "-keypass:env", "KEYTOOL_KEY_PASS",
            ],
            env=env,
            display_cmd=f"keytool -genkeypair -keystore {keystore_path.name} -alias {safe_alias} (password hidden)",
        )
        if rc != 0:
            if keystore_path.exists():
                try:
                    keystore_path.unlink()
                except Exception:
                    pass
            raise RuntimeError("keytool failed to create your upload signing key.")
        os.chmod(keystore_path, 0o600)
        self.log(f"Created new upload keystore: {keystore_path} (chmod 600)", "OK")

    # -- Full Build + Sign + Verify Pipeline --------------------------------

    def build_and_verify_aab(
        self,
        status: EnvStatus,
        keystore_path: Path,
        alias: str,
        password: str,
        output_dir: Path,
    ) -> Path:
        self.register_secret(password)
        env = self.build_env(status)

        # Ensure android/local.properties points to valid SDK
        self.repair_local_properties(status.sdk_dir)

        # Step 1: npm install if needed
        self.progress(0.15, "Step 1/5: Checking project packages...")
        nm = self.project_dir / "node_modules" / ".bin"
        if not ((nm / "vite").exists() and (nm / "cap").exists() and (nm / "tsc").exists()):
            self.log("Installing project packages (npm install)...", "STEP")
            rc = self.run_cmd(["npm", "install", "--no-audit", "--no-fund"], cwd=self.project_dir, env=env)
            if rc != 0:
                raise RuntimeError("npm install failed. Check internet connection and console output.")
        else:
            self.log("Project packages already installed.", "OK")

        # Step 2: TypeScript check
        self.progress(0.32, "Step 2/5: Running TypeScript check...")
        self.log("Running TypeScript check (npm run lint)...", "STEP")
        rc = self.run_cmd(["npm", "run", "lint"], cwd=self.project_dir, env=env)
        if rc != 0:
            raise RuntimeError("TypeScript check failed. See red lines in the Debug Console.")

        # Step 3: Build web assets & sync Capacitor
        self.progress(0.48, "Step 3/5: Building web game & syncing Android...")
        self.log("Building web assets (npm run build)...", "STEP")
        rc = self.run_cmd(["npm", "run", "build"], cwd=self.project_dir, env=env)
        if rc != 0:
            raise RuntimeError("Web build (vite build) failed.")
        self.log("Syncing assets to Android (npx cap sync android)...", "STEP")
        rc = self.run_cmd(["npx", "cap", "sync", "android"], cwd=self.project_dir, env=env)
        if rc != 0:
            raise RuntimeError("Capacitor Android sync failed.")

        # Step 4: Build & sign release AAB
        self.progress(0.65, "Step 4/5: Compiling & signing release .aab (may take a few minutes)...")
        gradlew = self.project_dir / "android" / "gradlew"
        if not os.access(gradlew, os.X_OK):
            os.chmod(gradlew, gradlew.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        signing_env = self.build_env(
            status,
            {
                "ANDROID_KEYSTORE_PATH": str(keystore_path),
                "ANDROID_KEYSTORE_PASSWORD": password,
                "ANDROID_KEY_ALIAS": alias,
                "ANDROID_KEY_PASSWORD": password,
                "REQUIRE_RELEASE_SIGNING": "true",
            },
        )
        self.log("Running Gradle bundleRelease (signing credentials passed in memory only)...", "STEP")
        rc = self.run_cmd(
            ["./gradlew", "bundleRelease", "--no-daemon"],
            cwd=self.project_dir / "android",
            env=signing_env,
            display_cmd="./gradlew bundleRelease --no-daemon",
        )
        if rc != 0:
            raise RuntimeError("Gradle release build failed. Check the red error lines above.")

        # Step 5: Verify signature & bundled assets
        self.progress(0.88, "Step 5/5: Verifying AAB signature & game files...")
        src_aab = self.project_dir / "android" / "app" / "build" / "outputs" / "bundle" / "release" / "app-release.aab"
        if not src_aab.is_file():
            raise RuntimeError(f"Expected AAB file was not produced at {src_aab}")

        jarsigner_bin = str(status.java_home / "bin" / "jarsigner") if status.java_home else "jarsigner"
        self.log("Verifying cryptographic signature (jarsigner -verify)...", "STEP")
        verify_proc = subprocess.run(
            [jarsigner_bin, "-verify", str(src_aab)],
            env=env,
            capture_output=True,
            text=True,
            timeout=30,
        )
        out = ((verify_proc.stdout or "") + "\n" + (verify_proc.stderr or "")).strip()
        self.log(out, "INFO")
        if "jar verified." not in out:
            raise RuntimeError("AAB signature verification FAILED! Do not upload this file.")

        with zipfile.ZipFile(src_aab, "r") as zf:
            names = zf.namelist()
        if "base/assets/public/index.html" not in names:
            raise RuntimeError("Verification failed: missing index.html inside AAB.")
        if "base/assets/public/assets/models/bumping_man.glb" not in names:
            raise RuntimeError("Verification failed: missing bumping_man.glb inside AAB.")
        if any("aistudio" in n for n in names):
            raise RuntimeError("Verification failed: unused aistudio/ images found inside AAB.")
        self.log("Verified bundled web app and 3D models (aistudio/ excluded).", "OK")

        version_name = self.read_version_name()
        output_dir.mkdir(parents=True, exist_ok=True)
        final_aab = output_dir / f"bumping-man-release-v{version_name}.aab"
        shutil.copy2(src_aab, final_aab)
        size_mb = final_aab.stat().st_size / 1048576
        self.progress(1.0, f"Done! Saved {final_aab.name} ({size_mb:.1f} MB)")
        self.log(f"SUCCESS: Signed, verified AAB saved to {final_aab} ({size_mb:.1f} MB)", "OK")
        return final_aab


# ---------------------------------------------------------------------------
# Open folder helper
# ---------------------------------------------------------------------------

def open_folder(path: Path) -> None:
    try:
        if shutil.which("xdg-open"):
            subprocess.Popen(
                ["xdg-open", str(path)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
            )
    except Exception:
        pass


# ---------------------------------------------------------------------------
# GTK 3 GUI Frontend (Dark Arcade Theme + Live Debug Console)
# ---------------------------------------------------------------------------

GTK_CSS = b"""
window {
    background-color: #0b1120;
    color: #e2e8f0;
}
.header-box {
    background: linear-gradient(135deg, #0f172a 0%, #172554 100%);
    border-bottom: 1px solid #1e3a8a;
    padding: 14px 18px;
}
.app-title {
    font-size: 16px;
    font-weight: 800;
    color: #facc15;
}
.app-subtitle {
    font-size: 11px;
    color: #93c5fd;
}
.status-badge {
    border-radius: 6px;
    padding: 4px 10px;
    font-size: 11px;
    font-weight: 700;
    background-color: #1e293b;
    color: #e2e8f0;
    border: 1px solid #334155;
}
.status-ok { background-color: #052e16; color: #4ade80; border-color: #166534; }
.status-warn { background-color: #451a03; color: #fbbf24; border-color: #92400e; }
.status-err { background-color: #450a0a; color: #f87171; border-color: #991b1b; }
.status-run { background-color: #082f49; color: #38bdf8; border-color: #0369a1; }
.card {
    background-color: #111827;
    border: 1px solid #1f2937;
    border-radius: 8px;
    padding: 10px 12px;
}
.card-title {
    font-size: 11px;
    font-weight: 700;
    color: #60a5fa;
    margin-bottom: 4px;
}
.console-view, .console-view text {
    background-color: #050811;
    color: #cbd5e1;
    font-family: monospace;
    font-size: 11px;
}
button.primary-btn {
    background: linear-gradient(180deg, #facc15 0%, #eab308 100%);
    color: #0f172a;
    font-weight: 800;
    border-radius: 6px;
    padding: 8px 18px;
    border: none;
}
button.primary-btn:hover {
    background: linear-gradient(180deg, #fde047 0%, #facc15 100%);
}
button.primary-btn:disabled {
    background: #334155;
    color: #64748b;
}
button.secondary-btn {
    background-color: #1e293b;
    color: #e2e8f0;
    border: 1px solid #334155;
    border-radius: 6px;
    padding: 6px 12px;
    font-weight: 600;
}
button.secondary-btn:hover { background-color: #334155; }
button.danger-btn {
    background-color: #7f1d1d;
    color: #fecaca;
    border: 1px solid #b91c1c;
    border-radius: 6px;
    padding: 6px 12px;
    font-weight: 700;
}
progressbar trough {
    background-color: #1e293b;
    border-radius: 4px;
    min-height: 10px;
}
progressbar progress {
    background: linear-gradient(90deg, #38bdf8, #facc15);
    border-radius: 4px;
    min-height: 10px;
}
"""


def run_gtk_gui() -> int:
    import gi
    gi.require_version("Gtk", "3.0")
    from gi.repository import Gdk, GLib, Gtk

    provider = Gtk.CssProvider()
    provider.load_from_data(GTK_CSS)
    Gtk.StyleContext.add_provider_for_screen(
        Gdk.Screen.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
    )

    class GtkBuilderApp(Gtk.Window):
        def __init__(self) -> None:
            super().__init__(title=f"{APP_NAME} — Google Play AAB Builder")
            self.set_default_size(900, 680)
            self.set_position(Gtk.WindowPosition.CENTER)

            self.prefs = load_prefs()
            default_key_dir = self.prefs.get("key_dir") or str(Path.home() / "BumpingMan-Release-Key")
            self.key_dir = Path(default_key_dir)
            self.busy = False
            self.last_aab: Optional[Path] = None
            self.log_records: List[Tuple[str, str]] = []
            self.errors_only = False

            self.core = BuilderCore(
                project_dir=PROJECT_DIR,
                on_log=self._schedule_log,
                on_progress=self._schedule_progress,
            )

            self.status: EnvStatus = EnvStatus()
            self._build_ui()
            self.connect("destroy", self._on_close)

            # Log startup diagnostics immediately so user sees activity right away!
            self.core.log(f"{APP_NAME} AAB Builder ready (GTK 3 GUI).", "OK")
            self.core.log(f"Project folder: {self.core.project_dir}", "INFO")
            self.core.log(f"Sanitized log file: {LOG_FILE}", "INFO")
            self._refresh_status()

        def _build_ui(self) -> None:
            root = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
            self.add(root)

            # Header
            header = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=12)
            header.get_style_context().add_class("header-box")
            title_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2)
            lbl_title = Gtk.Label(label=f"{APP_NAME.upper()} — GOOGLE PLAY AAB BUILDER")
            lbl_title.set_xalign(0)
            lbl_title.get_style_context().add_class("app-title")
            self.lbl_sub = Gtk.Label(label=f"{APP_ID}  •  v{self.core.read_version_name()}  •  Android API {ANDROID_COMPILE_SDK}")
            self.lbl_sub.set_xalign(0)
            self.lbl_sub.get_style_context().add_class("app-subtitle")
            title_box.pack_start(lbl_title, False, False, 0)
            title_box.pack_start(self.lbl_sub, False, False, 0)
            header.pack_start(title_box, True, True, 0)

            self.badge = Gtk.Label(label="READY")
            self.badge.get_style_context().add_class("status-badge")
            header.pack_end(self.badge, False, False, 0)
            root.pack_start(header, False, False, 0)

            # Body
            body = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
            body.set_border_width(12)
            root.pack_start(body, True, True, 0)

            # Status cards row
            cards_row = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=10)
            cards_row.set_homogeneous(True)

            self.tools_card_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=3)
            self.tools_card_box.get_style_context().add_class("card")
            t_hdr = Gtk.Label(label="SYSTEM & ANDROID TOOLS")
            t_hdr.set_xalign(0)
            t_hdr.get_style_context().add_class("card-title")
            self.tools_card_box.pack_start(t_hdr, False, False, 0)
            self.tools_list_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2)
            self.tools_card_box.pack_start(self.tools_list_box, True, True, 0)
            cards_row.pack_start(self.tools_card_box, True, True, 0)

            self.files_card_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=3)
            self.files_card_box.get_style_context().add_class("card")
            f_hdr = Gtk.Label(label="PROJECT FILES & PERMISSIONS")
            f_hdr.set_xalign(0)
            f_hdr.get_style_context().add_class("card-title")
            self.files_card_box.pack_start(f_hdr, False, False, 0)
            self.files_list_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2)
            self.files_card_box.pack_start(self.files_list_box, True, True, 0)
            cards_row.pack_start(self.files_card_box, True, True, 0)
            body.pack_start(cards_row, False, False, 0)

            # Key Folder card
            key_card = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=10)
            key_card.get_style_context().add_class("card")
            key_info = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2)
            k_hdr = Gtk.Label(label="PRIVATE UPLOAD SIGNING KEY & OUTPUT FOLDER")
            k_hdr.set_xalign(0)
            k_hdr.get_style_context().add_class("card-title")
            self.lbl_key_path = Gtk.Label()
            self.lbl_key_path.set_xalign(0)
            self.lbl_key_path.set_line_wrap(True)
            self.lbl_key_hint = Gtk.Label()
            self.lbl_key_hint.set_xalign(0)
            key_info.pack_start(k_hdr, False, False, 0)
            key_info.pack_start(self.lbl_key_path, False, False, 0)
            key_info.pack_start(self.lbl_key_hint, False, False, 0)
            key_card.pack_start(key_info, True, True, 0)

            self.btn_pick_key = Gtk.Button(label="Choose Folder…")
            self.btn_pick_key.get_style_context().add_class("secondary-btn")
            self.btn_pick_key.connect("clicked", self._on_pick_key_dir)
            key_card.pack_end(self.btn_pick_key, False, False, 0)
            body.pack_start(key_card, False, False, 0)

            # Progress row
            prog_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
            self.lbl_step = Gtk.Label(label="Ready. Click 'Build Signed AAB' or 'Check & Repair Files'.")
            self.lbl_step.set_xalign(0)
            self.progress_bar = Gtk.ProgressBar()
            prog_box.pack_start(self.lbl_step, False, False, 0)
            prog_box.pack_start(self.progress_bar, False, False, 0)
            body.pack_start(prog_box, False, False, 0)

            # Debug Console header + tools
            con_hdr = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
            lbl_con = Gtk.Label(label="LIVE DEBUG CONSOLE")
            lbl_con.get_style_context().add_class("card-title")
            con_hdr.pack_start(lbl_con, False, False, 0)

            self.chk_errors = Gtk.CheckButton(label="Errors only")
            self.chk_errors.connect("toggled", self._on_toggle_errors)
            con_hdr.pack_end(self.chk_errors, False, False, 0)

            btn_save_log = Gtk.Button(label="Save Log")
            btn_save_log.get_style_context().add_class("secondary-btn")
            btn_save_log.connect("clicked", self._on_save_log)
            con_hdr.pack_end(btn_save_log, False, False, 0)

            btn_copy_log = Gtk.Button(label="Copy Log")
            btn_copy_log.get_style_context().add_class("secondary-btn")
            btn_copy_log.connect("clicked", self._on_copy_log)
            con_hdr.pack_end(btn_copy_log, False, False, 0)

            btn_clear_log = Gtk.Button(label="Clear")
            btn_clear_log.get_style_context().add_class("secondary-btn")
            btn_clear_log.connect("clicked", self._on_clear_log)
            con_hdr.pack_end(btn_clear_log, False, False, 0)
            body.pack_start(con_hdr, False, False, 0)

            # Debug Console text view
            scroll = Gtk.ScrolledWindow()
            scroll.set_policy(Gtk.PolicyType.AUTOMATIC, Gtk.PolicyType.AUTOMATIC)
            scroll.set_shadow_type(Gtk.ShadowType.IN)
            scroll.set_min_content_height(240)
            self.console = Gtk.TextView()
            self.console.set_editable(False)
            self.console.set_cursor_visible(False)
            self.console.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
            self.console.set_left_margin(8)
            self.console.set_right_margin(8)
            self.console.set_top_margin(6)
            self.console.set_bottom_margin(6)
            self.console.get_style_context().add_class("console-view")
            self.buf = self.console.get_buffer()
            self.buf.create_tag("OK", foreground="#4ade80")
            self.buf.create_tag("WARN", foreground="#fbbf24")
            self.buf.create_tag("ERROR", foreground="#f87171")
            self.buf.create_tag("STEP", foreground="#facc15", weight=700)
            self.buf.create_tag("CMD", foreground="#38bdf8")
            self.buf.create_tag("INFO", foreground="#cbd5e1")
            scroll.add(self.console)
            self.console_scroll = scroll
            body.pack_start(scroll, True, True, 0)

            # Action bar
            actions = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=8)
            self.btn_repair = Gtk.Button(label="Check & Repair Files")
            self.btn_repair.get_style_context().add_class("secondary-btn")
            self.btn_repair.connect("clicked", self._on_repair)
            actions.pack_start(self.btn_repair, False, False, 0)

            self.btn_open_dir = Gtk.Button(label="Open Output Folder")
            self.btn_open_dir.get_style_context().add_class("secondary-btn")
            self.btn_open_dir.connect("clicked", lambda *_: open_folder(self.key_dir))
            actions.pack_start(self.btn_open_dir, False, False, 0)

            self.btn_stop = Gtk.Button(label="Stop")
            self.btn_stop.get_style_context().add_class("danger-btn")
            self.btn_stop.set_sensitive(False)
            self.btn_stop.connect("clicked", lambda *_: self.core.request_cancel())
            actions.pack_end(self.btn_stop, False, False, 0)

            self.btn_build = Gtk.Button(label="▶  Build Signed AAB")
            self.btn_build.get_style_context().add_class("primary-btn")
            self.btn_build.connect("clicked", self._on_build)
            actions.pack_end(self.btn_build, False, False, 0)
            body.pack_start(actions, False, False, 0)

        # -- Thread-safe UI updaters ----------------------------------------

        def _set_badge(self, text: str, style: str = "") -> None:
            ctx = self.badge.get_style_context()
            for cls in ("status-ok", "status-warn", "status-err", "status-run"):
                ctx.remove_class(cls)
            if style:
                ctx.add_class(style)
            self.badge.set_text(text)

        def _set_busy(self, busy: bool) -> None:
            self.busy = busy
            self.btn_build.set_sensitive(not busy)
            self.btn_repair.set_sensitive(not busy)
            self.btn_pick_key.set_sensitive(not busy)
            self.btn_stop.set_sensitive(busy)

        def _schedule_log(self, level: str, text: str) -> None:
            GLib.idle_add(self._append_log_ui, level, text)

        def _append_log_ui(self, level: str, text: str) -> bool:
            self.log_records.append((level, text))
            if not self.errors_only or level in ("ERROR", "WARN", "STEP"):
                self._insert_log_line(level, text)
            return False

        def _insert_log_line(self, level: str, text: str) -> None:
            end_iter = self.buf.get_end_iter()
            tag = level if level in ("OK", "WARN", "ERROR", "STEP", "CMD", "INFO") else "INFO"
            self.buf.insert_with_tags_by_name(end_iter, f"[{level}] {text}\n", tag)
            mark = self.buf.create_mark(None, self.buf.get_end_iter(), False)
            self.console.scroll_to_mark(mark, 0.0, False, 0.0, 1.0)
            self.buf.delete_mark(mark)

        def _schedule_progress(self, frac: float, label: str) -> None:
            GLib.idle_add(self._update_progress_ui, frac, label)

        def _update_progress_ui(self, frac: float, label: str) -> bool:
            self.progress_bar.set_fraction(frac)
            self.lbl_step.set_text(label)
            return False

        def _render_key_info(self) -> None:
            self.lbl_key_path.set_text(str(self.key_dir / DEFAULT_KEYSTORE_NAME))
            if self.core.is_inside_project_or_git(self.key_dir):
                self.lbl_key_hint.set_markup(
                    "<span foreground='#f87171'>Warning: inside project folder! Pick a safer folder outside Git.</span>"
                )
            elif (self.key_dir / DEFAULT_KEYSTORE_NAME).is_file():
                self.lbl_key_hint.set_markup(
                    "<span foreground='#4ade80'>Existing key found — will reuse for Google Play updates.</span>"
                )
            else:
                self.lbl_key_hint.set_markup(
                    "<span foreground='#fbbf24'>New key will be created when you click Build Signed AAB.</span>"
                )

        def _refresh_status(self) -> None:
            self.status = self.core.inspect()
            self.lbl_sub.set_text(
                f"{APP_ID}  •  v{self.status.version_name}  •  Android API {ANDROID_COMPILE_SDK}"
            )
            for box in (self.tools_list_box, self.files_list_box):
                for child in box.get_children():
                    box.remove(child)

            for chk in self.status.checks:
                icon = "✓" if chk.ok else "✗"
                color = "#4ade80" if chk.ok else "#fbbf24"
                lbl = Gtk.Label()
                lbl.set_xalign(0)
                lbl.set_line_wrap(True)
                lbl.set_markup(
                    f"<span foreground='{color}'><b>{icon}</b></span> "
                    f"<b>{GLib.markup_escape_text(chk.name)}:</b> "
                    f"<span foreground='#94a3b8'>{GLib.markup_escape_text(chk.detail)}</span>"
                )
                if chk.category == "tool":
                    self.tools_list_box.pack_start(lbl, False, False, 0)
                else:
                    self.files_list_box.pack_start(lbl, False, False, 0)

            self.tools_list_box.show_all()
            self.files_list_box.show_all()
            self._render_key_info()

            if self.status.missing_files:
                self._set_badge(f"{len(self.status.missing_files)} FILES MISSING", "status-err")
            elif not self.status.tools_ready:
                self._set_badge("SETUP NEEDED", "status-warn")
            else:
                self._set_badge("READY", "status-ok")

        # -- Dialog helpers -------------------------------------------------

        def _ask_yes_no(self, title: str, text: str) -> bool:
            dlg = Gtk.MessageDialog(
                transient_for=self,
                flags=0,
                message_type=Gtk.MessageType.QUESTION,
                buttons=Gtk.ButtonsType.YES_NO,
                text=title,
            )
            dlg.format_secondary_text(text)
            resp = dlg.run()
            dlg.destroy()
            return resp == Gtk.ResponseType.YES

        def _show_msg(self, title: str, text: str, kind: str = "info") -> None:
            mtype = {
                "error": Gtk.MessageType.ERROR,
                "warn": Gtk.MessageType.WARNING,
            }.get(kind, Gtk.MessageType.INFO)
            dlg = Gtk.MessageDialog(
                transient_for=self,
                flags=0,
                message_type=mtype,
                buttons=Gtk.ButtonsType.OK,
                text=title,
            )
            dlg.format_secondary_text(text)
            dlg.run()
            dlg.destroy()

        def _ask_repo_url(self, default_url: str) -> Tuple[Optional[str], bool]:
            dlg = Gtk.Dialog(title="Restore Missing Project Files", transient_for=self, flags=0)
            dlg.add_buttons(
                Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL,
                "Download & Repair", Gtk.ResponseType.OK,
            )
            dlg.set_default_size(520, -1)
            box = dlg.get_content_area()
            box.set_border_width(12)
            box.set_spacing(8)
            info = Gtk.Label(
                label="Enter your GitHub repository URL (or a direct .zip link).\n"
                      "Only missing files will be restored — your existing work won't be overwritten."
            )
            info.set_xalign(0)
            info.set_line_wrap(True)
            entry = Gtk.Entry()
            entry.set_placeholder_text("https://github.com/YOUR-USERNAME/Bumpingman")
            entry.set_text(default_url)
            chk = Gtk.CheckButton(label="Also update build scripts (build-aab-linux.sh, build-aab-gui.py, .desktop)")
            box.add(info)
            box.add(entry)
            box.add(chk)
            dlg.show_all()
            resp = dlg.run()
            url = entry.get_text().strip()
            refresh = chk.get_active()
            dlg.destroy()
            if resp == Gtk.ResponseType.OK and url:
                return url, refresh
            return None, False

        def _ask_keystore_credentials(self, exists: bool) -> Optional[Tuple[str, str, str]]:
            dlg = Gtk.Dialog(
                title="Unlock Existing Key" if exists else "Create Private Upload Key",
                transient_for=self,
                flags=0,
            )
            dlg.add_buttons(
                Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL,
                "Continue", Gtk.ResponseType.OK,
            )
            dlg.set_default_size(460, -1)
            box = dlg.get_content_area()
            box.set_border_width(12)
            box.set_spacing(8)

            msg = Gtk.Label(
                label=(
                    f"Enter the password for your existing key:\n{self.key_dir / DEFAULT_KEYSTORE_NAME}"
                    if exists
                    else "Create a password (at least 6 characters). Write it down somewhere safe — "
                         "it is NEVER saved to disk or written into logs."
                )
            )
            msg.set_xalign(0)
            msg.set_line_wrap(True)
            box.add(msg)

            name_entry = Gtk.Entry()
            if not exists:
                l_name = Gtk.Label(label="Your name or studio name:")
                l_name.set_xalign(0)
                name_entry.set_text(APP_NAME)
                box.add(l_name)
                box.add(name_entry)

            l_alias = Gtk.Label(label="Key alias:")
            l_alias.set_xalign(0)
            alias_entry = Gtk.Entry()
            alias_entry.set_text(DEFAULT_ALIAS)
            box.add(l_alias)
            box.add(alias_entry)

            l_pw = Gtk.Label(label="Password:")
            l_pw.set_xalign(0)
            pw_entry = Gtk.Entry()
            pw_entry.set_visibility(False)
            box.add(l_pw)
            box.add(pw_entry)

            pw2_entry = Gtk.Entry()
            if not exists:
                l_pw2 = Gtk.Label(label="Confirm password:")
                l_pw2.set_xalign(0)
                pw2_entry.set_visibility(False)
                box.add(l_pw2)
                box.add(pw2_entry)

            dlg.show_all()
            while True:
                resp = dlg.run()
                if resp != Gtk.ResponseType.OK:
                    dlg.destroy()
                    return None
                alias = alias_entry.get_text().strip() or DEFAULT_ALIAS
                pw = pw_entry.get_text()
                if len(pw) < 6 and not exists:
                    self._show_msg("Password Too Short", "Password must be at least 6 characters.", "warn")
                    continue
                if not exists and pw != pw2_entry.get_text():
                    self._show_msg("Passwords Don't Match", "Please re-enter the exact same password.", "warn")
                    continue
                if not pw:
                    self._show_msg("Empty Password", "Please enter your key password.", "warn")
                    continue
                creator = name_entry.get_text().strip() or APP_NAME
                dlg.destroy()
                return creator, alias, pw

        # -- Event handlers -------------------------------------------------

        def _on_toggle_errors(self, chk: Gtk.CheckButton) -> None:
            self.errors_only = chk.get_active()
            self.buf.set_text("")
            for lvl, txt in self.log_records:
                if not self.errors_only or lvl in ("ERROR", "WARN", "STEP"):
                    self._insert_log_line(lvl, txt)

        def _on_clear_log(self, *_) -> None:
            self.log_records.clear()
            self.buf.set_text("")

        def _on_copy_log(self, *_) -> None:
            cb = Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD)
            text = "\n".join(f"[{lvl}] {txt}" for lvl, txt in self.log_records)
            cb.set_text(text, -1)
            self.core.log("Copied debug console log to clipboard.", "OK")

        def _on_save_log(self, *_) -> None:
            dlg = Gtk.FileChooserDialog(
                title="Save Debug Log",
                parent=self,
                action=Gtk.FileChooserAction.SAVE,
            )
            dlg.add_buttons(
                Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL,
                Gtk.STOCK_SAVE, Gtk.ResponseType.OK,
            )
            dlg.set_current_name("bumping-man-aab-debug.log")
            dlg.set_do_overwrite_confirmation(True)
            if dlg.run() == Gtk.ResponseType.OK:
                dest = Path(dlg.get_filename())
                text = "\n".join(f"[{lvl}] {txt}" for lvl, txt in self.log_records) + "\n"
                dest.write_text(text, encoding="utf-8")
                self.core.log(f"Saved debug log to {dest}", "OK")
            dlg.destroy()

        def _on_pick_key_dir(self, *_) -> None:
            dlg = Gtk.FileChooserDialog(
                title="Choose Safe Folder for Private Upload Key",
                parent=self,
                action=Gtk.FileChooserAction.SELECT_FOLDER,
            )
            dlg.add_buttons(
                Gtk.STOCK_CANCEL, Gtk.ResponseType.CANCEL,
                Gtk.STOCK_OPEN, Gtk.ResponseType.OK,
            )
            start = self.key_dir if self.key_dir.is_dir() else Path.home()
            dlg.set_current_folder(str(start))
            if dlg.run() == Gtk.ResponseType.OK:
                chosen = Path(dlg.get_filename())
                self.key_dir = chosen
                self.prefs["key_dir"] = str(chosen)
                save_prefs(self.prefs)
                self._render_key_info()
                self.core.log(f"Selected key/output folder: {chosen}", "INFO")
            dlg.destroy()

        def _on_repair(self, *_) -> None:
            if self.busy:
                return
            self._refresh_status()
            repo_url = ""
            refresh_scripts = False
            if self.status.missing_files:
                default_url = self.prefs.get("repo_url") or self.status.git_remote_url
                url, refresh_scripts = self._ask_repo_url(default_url)
                if not url:
                    self.core.log("Skipped downloading missing project files (no URL entered).", "WARN")
                else:
                    repo_url = url
                    self.prefs["repo_url"] = url
                    save_prefs(self.prefs)

            self._set_busy(True)
            self._set_badge("REPAIRING...", "status-run")
            self.core.reset_cancel()

            def worker() -> None:
                try:
                    self.core.progress(0.1, "Repairing script permissions...")
                    self.core.repair_permissions()

                    if self.status.missing_files:
                        restored = self.core.repair_missing_files_from_git(self.status.missing_files)
                        still_missing = [f for f in self.status.missing_files if f not in restored]
                        if still_missing and repo_url:
                            self.core.progress(0.25, "Restoring missing project files from GitHub...")
                            self.core.repair_missing_files_from_github_zip(repo_url, still_missing, refresh_scripts)
                        elif still_missing:
                            self.core.log(f"Still missing {len(still_missing)} files: {', '.join(still_missing)}", "WARN")

                    st = self.core.inspect()
                    if not st.node_bin:
                        self.core.progress(0.42, "Downloading Node.js 22 LTS...")
                        st.node_bin = self.core.install_portable_node()
                    if not st.java_home:
                        self.core.progress(0.6, "Downloading Temurin Java 21...")
                        st.java_home = self.core.install_portable_jdk()
                    if not st.sdk_dir:
                        self.core.progress(0.78, f"Installing Android SDK {ANDROID_COMPILE_SDK}...")
                        st.sdk_dir = self.core.install_android_sdk(st)

                    self.core.repair_local_properties(st.sdk_dir)
                    self.core.progress(1.0, "Check & repair finished!")
                    self.core.log("All checks & repairs completed.", "OK")
                    GLib.idle_add(self._finish_repair, None)
                except Exception as exc:
                    self.core.log(str(exc), "ERROR")
                    GLib.idle_add(self._finish_repair, str(exc))

            threading.Thread(target=worker, daemon=True).start()

        def _finish_repair(self, err: Optional[str]) -> bool:
            self._set_busy(False)
            self._refresh_status()
            if err:
                self._set_badge("REPAIR FAILED", "status-err")
                self._show_msg("Repair Error", f"{err}\n\nCheck the red lines in the Debug Console.", "error")
            else:
                self._show_msg("Check & Repair Complete", "Tools, permissions, and files have been checked and updated.")
            return False

        def _on_build(self, *_) -> None:
            if self.busy:
                return
            self._refresh_status()

            if self.core.is_inside_project_or_git(self.key_dir):
                if not self._ask_yes_no(
                    "Unsafe Key Folder",
                    "Your selected key folder is inside the game repository!\n"
                    "This risks pushing your private key to GitHub.\n\n"
                    "Continue anyway? (No lets you choose a safer folder.)",
                ):
                    self._on_pick_key_dir()
                    return

            if self.status.missing_files:
                if self._ask_yes_no(
                    f"{len(self.status.missing_files)} Project Files Missing",
                    "Some required game/Android files are missing:\n• "
                    + "\n• ".join(self.status.missing_files[:8])
                    + "\n\nWould you like to download and restore them first?",
                ):
                    self._on_repair()
                return

            if not self.status.tools_ready:
                missing_tools = []
                if not self.status.node_bin:
                    missing_tools.append("Node.js 22 LTS")
                if not self.status.java_home:
                    missing_tools.append("Java 21 (Temurin JDK)")
                if not self.status.sdk_dir:
                    missing_tools.append(f"Android SDK {ANDROID_COMPILE_SDK} (accepts Google SDK license)")
                if not self._ask_yes_no(
                    "First-Time Tool Setup",
                    "The following missing tools will be downloaded automatically into:\n"
                    f"{TOOLS_DIR}\n\n• " + "\n• ".join(missing_tools) +
                    "\n\nNo sudo password or Android Studio is needed. Continue?",
                ):
                    return

            keystore_path = self.key_dir / DEFAULT_KEYSTORE_NAME
            exists = keystore_path.is_file()
            creds = self._ask_keystore_credentials(exists)
            if not creds:
                return
            creator, alias, password = creds

            self._set_busy(True)
            self._set_badge("BUILDING...", "status-run")
            self.core.reset_cancel()

            def worker() -> None:
                try:
                    self.core.repair_permissions()
                    st = self.core.inspect()
                    if not st.node_bin:
                        self.core.progress(0.05, "Downloading Node.js 22 LTS...")
                        st.node_bin = self.core.install_portable_node()
                    if not st.java_home:
                        self.core.progress(0.10, "Downloading Temurin Java 21...")
                        st.java_home = self.core.install_portable_jdk()
                    if not st.sdk_dir:
                        self.core.progress(0.14, f"Installing Android SDK {ANDROID_COMPILE_SDK}...")
                        st.sdk_dir = self.core.install_android_sdk(st)

                    if exists:
                        self.core.log(f"Verifying password for existing key {keystore_path.name}...", "STEP")
                        if not self.core.verify_keystore(st, keystore_path, alias, password):
                            raise RuntimeError("Wrong password or key alias for existing upload key.")
                        self.core.log("Existing upload key unlocked.", "OK")
                    else:
                        self.core.log("Generating new private upload signing key...", "STEP")
                        self.core.create_keystore(st, keystore_path, alias, creator, password)

                    final_aab = self.core.build_and_verify_aab(st, keystore_path, alias, password, self.key_dir)
                    self.core.clear_secrets()
                    GLib.idle_add(self._finish_build, final_aab, None)
                except Exception as exc:
                    self.core.clear_secrets()
                    self.core.log(str(exc), "ERROR")
                    GLib.idle_add(self._finish_build, None, str(exc))

            threading.Thread(target=worker, daemon=True).start()

        def _finish_build(self, final_aab: Optional[Path], err: Optional[str]) -> bool:
            self._set_busy(False)
            self._refresh_status()
            if err:
                self._set_badge("BUILD FAILED", "status-err")
                self._show_msg(
                    "Build Failed",
                    f"{err}\n\nLook at the red lines in the Debug Console below, or click Save Log.",
                    "error",
                )
            else:
                self.last_aab = final_aab
                self._set_badge("AAB READY ✓", "status-ok")
                self._show_msg(
                    "Success! Your Signed .aab Is Ready",
                    f"Saved verified Google Play bundle to:\n{final_aab}\n\n"
                    f"1. Back up {DEFAULT_KEYSTORE_NAME} AND your password somewhere safe.\n"
                    "2. Upload ONLY the .aab file to Google Play Console.",
                )
                if final_aab:
                    open_folder(final_aab.parent)
            return False

        def _on_close(self, *_) -> None:
            self.core.request_cancel()
            self.core.clear_secrets()
            Gtk.main_quit()

    win = GtkBuilderApp()
    win.show_all()
    Gtk.main()
    return 0


# ---------------------------------------------------------------------------
# Tkinter Fallback GUI (Dark Theme + Live Debug Console)
# ---------------------------------------------------------------------------

def run_tk_gui() -> int:
    import tkinter as tk
    from tkinter import filedialog, messagebox, scrolledtext, simpledialog

    root = tk.Tk()
    root.title(f"{APP_NAME} — Google Play AAB Builder")
    root.geometry("880x660")
    root.configure(bg="#0b1120")

    prefs = load_prefs()
    state = {
        "key_dir": Path(prefs.get("key_dir") or (Path.home() / "BumpingMan-Release-Key")),
        "busy": False,
        "status": None,
        "records": [],
    }
    ui_queue: "queue.Queue[Tuple[str, object]]" = queue.Queue()

    core = BuilderCore(
        project_dir=PROJECT_DIR,
        on_log=lambda lvl, txt: ui_queue.put(("log", (lvl, txt))),
        on_progress=lambda frac, label: ui_queue.put(("prog", (frac, label))),
    )

    hdr = tk.Frame(root, bg="#172554", padx=14, pady=10)
    hdr.pack(fill="x")
    tk.Label(hdr, text=f"{APP_NAME.upper()} — GOOGLE PLAY AAB BUILDER", fg="#facc15", bg="#172554",
             font=("Sans", 13, "bold")).pack(anchor="w")
    sub_lbl = tk.Label(hdr, text=f"{APP_ID} • Android API {ANDROID_COMPILE_SDK}", fg="#93c5fd", bg="#172554",
                       font=("Sans", 9))
    sub_lbl.pack(anchor="w")

    info_frame = tk.Frame(root, bg="#111827", padx=12, pady=8)
    info_frame.pack(fill="x", padx=12, pady=(10, 4))
    status_lbl = tk.Label(info_frame, text="Checking system & files...", fg="#e2e8f0", bg="#111827",
                          justify="left", anchor="w", font=("Monospace", 9))
    status_lbl.pack(fill="x")

    key_frame = tk.Frame(root, bg="#111827", padx=12, pady=8)
    key_frame.pack(fill="x", padx=12, pady=4)
    key_lbl = tk.Label(key_frame, text="", fg="#e2e8f0", bg="#111827", anchor="w", font=("Sans", 9))
    key_lbl.pack(side="left", fill="x", expand=True)

    def pick_key_dir() -> None:
        chosen = filedialog.askdirectory(initialdir=str(state["key_dir"] if state["key_dir"].is_dir() else Path.home()))
        if chosen:
            state["key_dir"] = Path(chosen)
            prefs["key_dir"] = chosen
            save_prefs(prefs)
            refresh_status()

    btn_pick = tk.Button(key_frame, text="Choose Folder…", command=pick_key_dir, bg="#1e293b", fg="#e2e8f0")
    btn_pick.pack(side="right")

    step_lbl = tk.Label(root, text="Ready.", fg="#e2e8f0", bg="#0b1120", anchor="w", font=("Sans", 9))
    step_lbl.pack(fill="x", padx=12, pady=(6, 2))

    console = scrolledtext.ScrolledText(
        root, bg="#050811", fg="#cbd5e1", font=("Monospace", 9), wrap="word", height=20
    )
    console.pack(fill="both", expand=True, padx=12, pady=4)
    console.tag_config("OK", foreground="#4ade80")
    console.tag_config("WARN", foreground="#fbbf24")
    console.tag_config("ERROR", foreground="#f87171")
    console.tag_config("STEP", foreground="#facc15")
    console.tag_config("CMD", foreground="#38bdf8")
    console.tag_config("INFO", foreground="#cbd5e1")
    console.configure(state="disabled")

    def refresh_status() -> None:
        st = core.inspect()
        state["status"] = st
        lines = [f"{'✓' if c.ok else '✗'} {c.name}: {c.detail}" for c in st.checks]
        status_lbl.configure(text="\n".join(lines))
        key_lbl.configure(text=f"Key & output folder: {state['key_dir'] / DEFAULT_KEYSTORE_NAME}")
        sub_lbl.configure(text=f"{APP_ID} • v{st.version_name} • Android API {ANDROID_COMPILE_SDK}")

    def set_busy(val: bool) -> None:
        state["busy"] = val
        st = "disabled" if val else "normal"
        btn_build.configure(state=st)
        btn_repair.configure(state=st)
        btn_pick.configure(state=st)
        btn_stop.configure(state="normal" if val else "disabled")

    def on_repair() -> None:
        if state["busy"]:
            return
        refresh_status()
        st: EnvStatus = state["status"]
        repo_url = ""
        if st.missing_files:
            default_url = prefs.get("repo_url") or st.git_remote_url
            repo_url = simpledialog.askstring(
                "Restore Missing Files",
                "Enter GitHub repo URL (or .zip URL) to restore missing files:",
                initialvalue=default_url,
                parent=root,
            ) or ""
            if repo_url:
                prefs["repo_url"] = repo_url
                save_prefs(prefs)
        set_busy(True)
        core.reset_cancel()

        def worker() -> None:
            try:
                core.repair_permissions()
                if st.missing_files:
                    restored = core.repair_missing_files_from_git(st.missing_files)
                    left = [f for f in st.missing_files if f not in restored]
                    if left and repo_url:
                        core.repair_missing_files_from_github_zip(repo_url, left, False)
                st2 = core.inspect()
                if not st2.node_bin:
                    st2.node_bin = core.install_portable_node()
                if not st2.java_home:
                    st2.java_home = core.install_portable_jdk()
                if not st2.sdk_dir:
                    st2.sdk_dir = core.install_android_sdk(st2)
                core.repair_local_properties(st2.sdk_dir)
                ui_queue.put(("done_repair", None))
            except Exception as exc:
                core.log(str(exc), "ERROR")
                ui_queue.put(("done_repair", str(exc)))

        threading.Thread(target=worker, daemon=True).start()

    def on_build() -> None:
        if state["busy"]:
            return
        refresh_status()
        st: EnvStatus = state["status"]
        if st.missing_files:
            if messagebox.askyesno("Missing Files", f"{len(st.missing_files)} files are missing. Repair them now?"):
                on_repair()
            return
        key_dir: Path = state["key_dir"]
        ks_path = key_dir / DEFAULT_KEYSTORE_NAME
        exists = ks_path.is_file()
        pw = simpledialog.askstring(
            "Unlock Key" if exists else "Create Key Password",
            f"Enter password for {DEFAULT_KEYSTORE_NAME}:" if exists else "Choose a strong password (6+ chars):",
            show="*",
            parent=root,
        )
        if not pw:
            return
        if not exists:
            if len(pw) < 6:
                messagebox.showwarning("Too Short", "Password must be at least 6 characters.")
                return
            pw2 = simpledialog.askstring("Confirm Password", "Re-enter the exact same password:", show="*", parent=root)
            if pw != pw2:
                messagebox.showwarning("Mismatch", "Passwords did not match.")
                return
        set_busy(True)
        core.reset_cancel()

        def worker() -> None:
            try:
                core.repair_permissions()
                st2 = core.inspect()
                if not st2.node_bin:
                    st2.node_bin = core.install_portable_node()
                if not st2.java_home:
                    st2.java_home = core.install_portable_jdk()
                if not st2.sdk_dir:
                    st2.sdk_dir = core.install_android_sdk(st2)
                if exists:
                    if not core.verify_keystore(st2, ks_path, DEFAULT_ALIAS, pw):
                        raise RuntimeError("Wrong password or key alias.")
                else:
                    core.create_keystore(st2, ks_path, DEFAULT_ALIAS, APP_NAME, pw)
                final_aab = core.build_and_verify_aab(st2, ks_path, DEFAULT_ALIAS, pw, key_dir)
                core.clear_secrets()
                ui_queue.put(("done_build", (str(final_aab), None)))
            except Exception as exc:
                core.clear_secrets()
                core.log(str(exc), "ERROR")
                ui_queue.put(("done_build", (None, str(exc))))

        threading.Thread(target=worker, daemon=True).start()

    bar = tk.Frame(root, bg="#0b1120", padx=12, pady=10)
    bar.pack(fill="x")
    btn_repair = tk.Button(bar, text="Check & Repair Files", command=on_repair, bg="#1e293b", fg="#e2e8f0")
    btn_repair.pack(side="left", padx=(0, 6))
    btn_open = tk.Button(bar, text="Open Output Folder", command=lambda: open_folder(state["key_dir"]), bg="#1e293b", fg="#e2e8f0")
    btn_open.pack(side="left", padx=(0, 6))
    btn_stop = tk.Button(bar, text="Stop", command=core.request_cancel, bg="#7f1d1d", fg="#fecaca", state="disabled")
    btn_stop.pack(side="right", padx=(6, 0))
    btn_build = tk.Button(bar, text="▶ Build Signed AAB", command=on_build, bg="#facc15", fg="#0f172a", font=("Sans", 10, "bold"))
    btn_build.pack(side="right")

    def poll() -> None:
        while True:
            try:
                kind, payload = ui_queue.get_nowait()
            except queue.Empty:
                break
            if kind == "log":
                lvl, txt = payload  # type: ignore[misc]
                console.configure(state="normal")
                console.insert("end", f"[{lvl}] {txt}\n", lvl)
                console.see("end")
                console.configure(state="disabled")
            elif kind == "prog":
                frac, label = payload  # type: ignore[misc]
                step_lbl.configure(text=f"{int(frac * 100)}% — {label}")
            elif kind == "done_repair":
                set_busy(False)
                refresh_status()
                if payload:
                    messagebox.showerror("Repair Failed", str(payload))
                else:
                    messagebox.showinfo("Repair Complete", "Files, permissions, and tools checked and repaired.")
            elif kind == "done_build":
                aab, err = payload  # type: ignore[misc]
                set_busy(False)
                refresh_status()
                if err:
                    messagebox.showerror("Build Failed", str(err))
                else:
                    messagebox.showinfo("Success!", f"Signed AAB saved to:\n{aab}")
                    open_folder(Path(str(aab)).parent)
        root.after(100, poll)

    core.log(f"{APP_NAME} AAB Builder ready (Tkinter GUI).", "OK")
    refresh_status()
    root.after(100, poll)
    root.mainloop()
    return 0


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

def has_gtk3() -> bool:
    try:
        import gi
        gi.require_version("Gtk", "3.0")
        from gi.repository import Gtk  # noqa: F401
        return True
    except Exception:
        return False


def has_tk() -> bool:
    try:
        import tkinter  # noqa: F401
        return True
    except Exception:
        return False


def main(argv: List[str]) -> int:
    if "--help" in argv or "-h" in argv:
        print("Usage: build-aab-gui.py [--check-only | --json-status | --repair-permissions | --can-gui]")
        return 0

    if "--can-gui" in argv:
        if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
            return 1
        return 0 if (has_gtk3() or has_tk()) else 1

    core = BuilderCore(project_dir=PROJECT_DIR)

    if "--repair-permissions" in argv:
        fixed = core.repair_permissions()
        print(f"Repaired permissions: {fixed}" if fixed else "Permissions OK.")
        return 0

    if "--json-status" in argv:
        st = core.inspect()
        print(json.dumps({
            "version": st.version_name,
            "tools_ready": st.tools_ready,
            "files_ready": st.files_ready,
            "java": st.java_detail,
            "node": st.node_detail,
            "sdk": st.sdk_detail,
            "deps_ok": st.deps_ok,
            "disk_free_mb": st.disk_free_mb,
            "missing_files": st.missing_files,
            "non_exec_files": st.non_exec_files,
            "stale_local_props": st.stale_local_props,
            "git_remote_url": st.git_remote_url,
        }, indent=2))
        return 0

    if "--check-only" in argv:
        st = core.inspect()
        print(f"Project: {PROJECT_DIR}")
        print(f"Version: {st.version_name}")
        for c in st.checks:
            print(f"  [{'OK' if c.ok else 'MISSING'}] {c.name}: {c.detail}")
        if st.missing_files:
            print("Missing files:")
            for rel in st.missing_files:
                print(f"  - {rel}")
        print(f"GUI backend: {'GTK3' if has_gtk3() else ('Tkinter' if has_tk() else 'none')}")
        return 0

    if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
        print("No graphical display detected. Run ./build-aab-linux.sh --cli instead.", file=sys.stderr)
        return 2

    if has_gtk3():
        return run_gtk_gui()
    if has_tk():
        return run_tk_gui()

    print("Neither GTK 3 (python3-gi) nor Tkinter (python3-tk) is installed.", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
