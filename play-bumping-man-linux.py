#!/usr/bin/env python3
"""
Bumping Man — Linux Mint Desktop App Launcher

Double-click "Play Bumping Man.desktop" (or run play-bumping-man-linux.sh) to:
  1. Ensure the offline game bundle (dist/) is built (builds automatically if missing)
  2. Serve dist/ locally on 127.0.0.1 (ephemeral free port, exact .glb MIME types)
  3. Open Bumping Man in its own standalone desktop window:
       - Priority 1: Chromium / Chrome / Brave / Vivaldi / Edge (--app standalone window)
       - Priority 2: Native GTK 3 + WebKit2GTK window (Linux Mint's native WebApp engine)
       - Priority 3: Firefox / default browser fallback (keeps local server alive while playing)
  4. Shut down the local server cleanly as soon as you close the game window.

Supports:
  --check-only   Show detected window backend, Node.js, and dist/ status
  --build-only   Build dist/ if missing or outdated without opening a window
  --rebuild      Force a fresh npm run build before launching
"""

from __future__ import annotations

import functools
import http.server
import mimetypes
import os
import platform
import re
import shutil
import signal
import socket
import subprocess
import sys
import tarfile
import tempfile
import threading
import urllib.request
from pathlib import Path
from typing import List, Optional, Tuple

APP_NAME = "Bumping Man"
APP_TITLE = "Bumping Man (ぶつかり男)"
MIN_NODE_MAJOR = 20

SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_DIR = SCRIPT_DIR
DIST_DIR = PROJECT_DIR / "dist"
ICON_PATH = PROJECT_DIR / "android" / "app" / "src" / "main" / "res" / "mipmap-xxxhdpi" / "ic_launcher.png"

XDG_DATA_HOME = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local" / "share"))
DESKTOP_DATA_DIR = XDG_DATA_HOME / "bumping-man-desktop"
TOOLS_NODE_DIR = XDG_DATA_HOME / "bumping-man-tools" / "node"
LOG_FILE = Path("/tmp/bumping-man-desktop.log")

REQUIRED_MODELS = [
    "bumping_man.glb",
    "npc_headphone_guy.glb",
    "npc_ramen_customer.glb",
    "npc_salaryman.glb",
    "npc_tourist.glb",
]

CHROMIUM_BINARIES = [
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
    "brave-browser",
    "vivaldi-stable",
    "microsoft-edge",
    "microsoft-edge-stable",
]

# Register exact MIME types so 3D GLB models & ES modules load properly everywhere
mimetypes.add_type("model/gltf-binary", ".glb")
mimetypes.add_type("model/gltf+json", ".gltf")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("image/svg+xml", ".svg")


def log_line(msg: str) -> None:
    try:
        with LOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(f"{msg}\n")
    except Exception:
        pass


def has_display() -> bool:
    return bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))


def show_error(title: str, msg: str) -> None:
    log_line(f"ERROR: {title} — {msg}")
    if has_display() and shutil.which("zenity"):
        subprocess.run(
            ["zenity", "--error", f"--title={title}", f"--text={msg}", "--width=480"],
            stderr=subprocess.DEVNULL,
        )
        return
    if has_display() and shutil.which("kdialog"):
        subprocess.run(["kdialog", "--title", title, "--error", msg], stderr=subprocess.DEVNULL)
        return
    print(f"\nERROR: {title}\n{msg}\nLog: {LOG_FILE}\n", file=sys.stderr)


def show_running_dialog(url: str) -> None:
    """Keep local server alive when falling back to Firefox/xdg-open."""
    text = (
        f"{APP_NAME} is running in your browser ({url}).\n\n"
        "Leave this small window open while you play.\n"
        "Click OK when you're finished playing to stop the local game server."
    )
    if has_display() and shutil.which("zenity"):
        subprocess.run(
            ["zenity", "--info", f"--title={APP_TITLE}", f"--text={text}", "--ok-label=Quit Game Server", "--width=420"],
            stderr=subprocess.DEVNULL,
        )
        return
    if has_display() and shutil.which("kdialog"):
        subprocess.run(["kdialog", "--title", APP_TITLE, "--msgbox", text], stderr=subprocess.DEVNULL)
        return
    try:
        input(f"\n{APP_NAME} is running at {url}\nPress Enter to stop the game server and exit...\n")
    except EOFError:
        pass


# ---------------------------------------------------------------------------
# Detect & Build dist/ automatically if missing
# ---------------------------------------------------------------------------

def dist_is_ready() -> bool:
    if not (DIST_DIR / "index.html").is_file():
        return False
    models_dir = DIST_DIR / "assets" / "models"
    return all((models_dir / name).is_file() for name in REQUIRED_MODELS)


def node_major(node_bin: Path) -> int:
    if not (node_bin.is_file() and os.access(node_bin, os.X_OK)):
        return 0
    try:
        out = subprocess.run([str(node_bin), "-v"], capture_output=True, text=True, timeout=10).stdout.strip()
        m = re.match(r"v(\d+)", out)
        return int(m.group(1)) if m else 0
    except Exception:
        return 0


def find_node_bin() -> Optional[Path]:
    candidates: List[Path] = []
    which_node = shutil.which("node")
    if which_node:
        candidates.append(Path(which_node))
    candidates.append(TOOLS_NODE_DIR / "bin" / "node")
    for cand in candidates:
        if node_major(cand) >= MIN_NODE_MAJOR:
            return cand.resolve().parent
    return None


def install_portable_node() -> Path:
    m = platform.machine().lower()
    if m in ("x86_64", "amd64"):
        node_arch = "x64"
    elif m in ("aarch64", "arm64"):
        node_arch = "arm64"
    else:
        raise RuntimeError(f"Unsupported CPU architecture: {m}")

    req = urllib.request.Request(
        "https://nodejs.org/dist/latest-v22.x/",
        headers={"User-Agent": "BumpingMan-Desktop/1.0"},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        html = resp.read().decode("utf-8", errors="replace")
    match = re.search(rf"node-v22\.\d+\.\d+-linux-{node_arch}\.tar\.xz", html)
    if not match:
        raise RuntimeError("Could not detect Node.js 22 Linux download.")
    tarball = match.group(0)
    url = f"https://nodejs.org/dist/latest-v22.x/{tarball}"

    with tempfile.TemporaryDirectory(prefix="bm-node-") as td:
        archive = Path(td) / tarball
        log_line(f"Downloading {url}")
        dl_req = urllib.request.Request(url, headers={"User-Agent": "BumpingMan-Desktop/1.0"})
        with urllib.request.urlopen(dl_req, timeout=30) as resp, archive.open("wb") as out:
            shutil.copyfileobj(resp, out)
        if TOOLS_NODE_DIR.exists():
            shutil.rmtree(TOOLS_NODE_DIR)
        TOOLS_NODE_DIR.mkdir(parents=True, exist_ok=True)
        with tarfile.open(archive, "r:xz") as tf:
            for member in tf.getmembers():
                parts = Path(member.name).parts[1:]
                if not parts:
                    continue
                member.name = str(Path(*parts))
                tf.extract(member, TOOLS_NODE_DIR)
    return TOOLS_NODE_DIR / "bin"


def ensure_dist_built(force_rebuild: bool = False) -> None:
    if not force_rebuild and dist_is_ready():
        return

    node_bin = find_node_bin()
    if not node_bin:
        log_line("Node.js 20+ not found — downloading portable Node.js 22 LTS...")
        node_bin = install_portable_node()

    env = os.environ.copy()
    env["PATH"] = f"{node_bin}:{env.get('PATH', '')}"

    def run_build_steps() -> None:
        if not (PROJECT_DIR / "node_modules" / ".bin" / "vite").exists():
            log_line("Running npm install...")
            proc = subprocess.run(
                ["npm", "install", "--no-audit", "--no-fund"],
                cwd=str(PROJECT_DIR),
                env=env,
                capture_output=True,
                text=True,
            )
            log_line(proc.stdout or "")
            log_line(proc.stderr or "")
            if proc.returncode != 0:
                raise RuntimeError("npm install failed. Check internet connection and log file.")
        log_line("Running npm run build...")
        proc = subprocess.run(
            ["npm", "run", "build"],
            cwd=str(PROJECT_DIR),
            env=env,
            capture_output=True,
            text=True,
        )
        log_line(proc.stdout or "")
        log_line(proc.stderr or "")
        if proc.returncode != 0:
            raise RuntimeError("npm run build failed. Check log file for details.")

    if has_display() and shutil.which("zenity"):
        err_holder: List[Optional[Exception]] = [None]

        def worker() -> None:
            try:
                run_build_steps()
            except Exception as exc:
                err_holder[0] = exc

        t = threading.Thread(target=worker, daemon=True)
        t.start()
        zp = subprocess.Popen(
            [
                "zenity", "--progress", "--pulsate", "--auto-close", "--no-cancel",
                f"--title={APP_TITLE} — Preparing Game",
                "--text=First-time setup: building game files for desktop play...",
                "--width=440",
            ],
            stdin=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
        )
        while t.is_alive():
            t.join(timeout=0.2)
        try:
            if zp.stdin:
                zp.stdin.write("100\n")
                zp.stdin.close()
            zp.wait(timeout=5)
        except Exception:
            try:
                zp.terminate()
            except Exception:
                pass
        if err_holder[0]:
            raise err_holder[0]
    else:
        print(f"Building {APP_NAME} for Linux desktop (first run)...")
        run_build_steps()

    if not dist_is_ready():
        raise RuntimeError("Build completed, but dist/index.html or 3D .glb models are missing.")


# ---------------------------------------------------------------------------
# Local offline HTTP server (127.0.0.1 ephemeral port)
# ---------------------------------------------------------------------------

class QuietGameHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:  # noqa: A002
        pass

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def start_local_server() -> Tuple[http.server.ThreadingHTTPServer, int]:
    handler = functools.partial(QuietGameHandler, directory=str(DIST_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


# ---------------------------------------------------------------------------
# Standalone window backends
# ---------------------------------------------------------------------------

def find_chromium() -> Optional[str]:
    for name in CHROMIUM_BINARIES:
        path = shutil.which(name)
        if path:
            return path
    return None


def find_webkit_version() -> Optional[str]:
    try:
        import gi
        for ver in ("4.1", "4.0"):
            try:
                gi.require_version("Gtk", "3.0")
                gi.require_version("WebKit2", ver)
                from gi.repository import Gtk, WebKit2  # noqa: F401
                return ver
            except Exception:
                continue
    except Exception:
        pass
    return None


def detect_backend() -> str:
    if find_chromium():
        return "chromium-app"
    if find_webkit_version():
        return "webkit2gtk"
    if shutil.which("firefox"):
        return "firefox"
    return "xdg-open"


def launch_chromium_app(binary: str, url: str) -> int:
    profile_dir = DESKTOP_DATA_DIR / "profile"
    profile_dir.mkdir(parents=True, exist_ok=True)
    cmd = [
        binary,
        f"--app={url}",
        f"--user-data-dir={profile_dir}",
        "--window-size=1280,760",
        "--class=BumpingMan",
        "--name=BumpingMan",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        "--disable-sync",
        "--autoplay-policy=no-user-gesture-required",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
    ]
    log_line(f"Launching standalone Chromium app window: {' '.join(cmd)}")
    proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return proc.wait()


def launch_webkit_window(webkit_ver: str, url: str) -> int:
    import gi
    gi.require_version("Gtk", "3.0")
    gi.require_version("WebKit2", webkit_ver)
    from gi.repository import Gdk, Gtk, WebKit2

    data_dir = DESKTOP_DATA_DIR / "webkit-data"
    cache_dir = DESKTOP_DATA_DIR / "webkit-cache"
    data_dir.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)

    dm = WebKit2.WebsiteDataManager.new(
        base_data_directory=str(data_dir),
        base_cache_directory=str(cache_dir),
    )
    context = WebKit2.WebContext.new_with_website_data_manager(dm)
    webview = WebKit2.WebView.new_with_context(context)

    settings = webview.get_settings()
    settings.set_enable_webgl(True)
    settings.set_enable_webaudio(True)
    settings.set_enable_javascript(True)
    settings.set_media_playback_requires_user_gesture(False)
    settings.set_enable_accelerated_2d_canvas(True)
    settings.set_enable_fullscreen(True)

    win = Gtk.Window(title=APP_TITLE)
    win.set_default_size(1280, 760)
    win.set_position(Gtk.WindowPosition.CENTER)
    if ICON_PATH.is_file():
        try:
            win.set_icon_from_file(str(ICON_PATH))
        except Exception:
            pass

    fs_state = {"full": False}

    def on_key(_widget, event):
        if event.keyval == Gdk.KEY_F11:
            if fs_state["full"]:
                win.unfullscreen()
                fs_state["full"] = False
            else:
                win.fullscreen()
                fs_state["full"] = True
            return True
        return False

    win.connect("key-press-event", on_key)
    win.connect("destroy", Gtk.main_quit)
    win.add(webview)
    webview.load_uri(url)
    win.show_all()
    Gtk.main()
    return 0


def launch_browser_fallback(url: str) -> int:
    ff = shutil.which("firefox")
    if ff:
        log_line(f"Launching Firefox window: {ff} --new-window {url}")
        subprocess.Popen([ff, "--new-window", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    elif shutil.which("xdg-open"):
        log_line(f"Opening default browser via xdg-open: {url}")
        subprocess.Popen(["xdg-open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        raise RuntimeError(f"No browser or WebKit window found. Open {url} manually.")
    show_running_dialog(url)
    return 0


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main(argv: List[str]) -> int:
    if "--help" in argv or "-h" in argv:
        print("Usage: play-bumping-man-linux.py [--check-only | --build-only | --rebuild]")
        return 0

    if "--check-only" in argv:
        node = find_node_bin()
        print(f"Project: {PROJECT_DIR}")
        print(f"Display available: {has_display()}")
        print(f"dist/ ready: {dist_is_ready()}")
        print(f"Node.js 20+: {node or 'not found'}")
        print(f"Best window backend: {detect_backend()}")
        print(f"Icon present: {ICON_PATH.is_file()}")
        return 0

    LOG_FILE.write_text(f"=== {APP_TITLE} Desktop Launcher Log ===\n", encoding="utf-8")

    try:
        ensure_dist_built(force_rebuild=("--rebuild" in argv))
    except Exception as exc:
        show_error("Could Not Prepare Game", str(exc))
        return 1

    if "--build-only" in argv:
        print(f"dist/ built and verified at {DIST_DIR}")
        return 0

    if not has_display():
        show_error("No Desktop Display", "Please run this from your Linux Mint desktop session.")
        return 1

    server, port = start_local_server()
    url = f"http://127.0.0.1:{port}/"
    log_line(f"Serving {DIST_DIR} at {url}")

    def _handle_sig(_sig, _frame):
        try:
            server.shutdown()
        except Exception:
            pass
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, _handle_sig)
    signal.signal(signal.SIGINT, _handle_sig)

    try:
        chromium = find_chromium()
        if chromium:
            return launch_chromium_app(chromium, url)
        webkit_ver = find_webkit_version()
        if webkit_ver:
            return launch_webkit_window(webkit_ver, url)
        return launch_browser_fallback(url)
    except Exception as exc:
        show_error("Could Not Launch Bumping Man", str(exc))
        return 1
    finally:
        try:
            server.shutdown()
            server.server_close()
        except Exception:
            pass


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
