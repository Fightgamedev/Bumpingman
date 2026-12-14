#!/usr/bin/env bash
# Bumping Man — One-Click Linux Google Play Signed AAB Builder
# Double-click this script (or "Build Bumping Man AAB.desktop") to:
#   1. Check & install missing Java 21, Node.js 20+, and Android SDK 36 in user space
#   2. Create or reuse your private upload signing key in a folder you choose
#   3. Build, sign, and verify your Google Play release .aab locally
#
# Security:
#   - Passwords are NEVER saved to disk, written to logs, or passed as CLI arguments.
#   - Signing credentials are passed strictly via temporary in-memory env vars.
#   - Your keystore is created with owner-only permissions (chmod 600).

set -u

APP_NAME="Bumping Man"
APP_ID="com.bumpingman.arcade"
DEFAULT_ALIAS="upload"
DEFAULT_KEYSTORE_NAME="bumping-man-upload.jks"
MIN_NODE_MAJOR=20
REQUIRED_JAVA_MAJOR=21
ANDROID_COMPILE_SDK="36"
ANDROID_BUILD_TOOLS="36.0.0"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$SCRIPT_DIR"
TOOLS_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/bumping-man-tools"
JDK_DIR="$TOOLS_DIR/jdk-21"
SDK_DIR="$TOOLS_DIR/android-sdk"
NODE_DIR="$TOOLS_DIR/node"
LOG_FILE="/tmp/bumping-man-aab-build.log"
TMP_DIR=""

# Secrets (kept strictly in memory, cleared by cleanup trap)
KEYSTORE_PATH=""
KEYSTORE_PASSWORD=""
KEY_PASSWORD=""
KEY_ALIAS="$DEFAULT_ALIAS"
ANDROID_KEYSTORE_PATH=""
ANDROID_KEYSTORE_PASSWORD=""
ANDROID_KEY_ALIAS=""
ANDROID_KEY_PASSWORD=""
KEYTOOL_STORE_PASS=""
KEYTOOL_KEY_PASS=""

cleanup() {
  unset KEYSTORE_PASSWORD KEY_PASSWORD KEY_PASS_CONFIRM
  unset ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_PASSWORD
  unset KEYTOOL_STORE_PASS KEYTOOL_KEY_PASS
  if [ -n "${TMP_DIR:-}" ] && [ -d "$TMP_DIR" ]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT INT TERM

# ---------------------------------------------------------------------------
# Basic helpers
# ---------------------------------------------------------------------------

has_cmd() {
  command -v "$1" >/dev/null 2>&1
}

init_log() {
  : > "$LOG_FILE"
  chmod 600 "$LOG_FILE" 2>/dev/null || true
  {
    echo "=== $APP_NAME Google Play AAB Build Log ==="
    echo "Started: $(date)"
    echo "Project: $PROJECT_DIR"
    echo "Tools cache: $TOOLS_DIR"
    echo ""
  } >> "$LOG_FILE"
}

log_msg() {
  echo "[$(date +%H:%M:%S)] $*" >> "$LOG_FILE"
}

read_version_name() {
  local gradle_file="$PROJECT_DIR/android/app/build.gradle"
  local ver="1.0.0"
  if [ -f "$gradle_file" ]; then
    local parsed
    parsed="$(grep -E 'versionName[[:space:]]+"[^"]+"' "$gradle_file" | head -n 1 | sed -E 's/.*"([^"]+)".*/\1/' || true)"
    if [ -n "$parsed" ]; then
      ver="$parsed"
    fi
  fi
  echo "$ver"
}

# ---------------------------------------------------------------------------
# UI Adapter Layer: zenity -> kdialog -> terminal
# ---------------------------------------------------------------------------

UI_MODE="terminal"
HAS_GUI="false"
if [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; then
  HAS_GUI="true"
  if has_cmd zenity; then
    UI_MODE="zenity"
  elif has_cmd kdialog; then
    UI_MODE="kdialog"
  fi
fi

# If double-clicked with no GUI dialog tool AND no TTY, relaunch inside a terminal
ensure_interactive() {
  if [ "$UI_MODE" = "terminal" ] && [ ! -t 0 ] && [ "$HAS_GUI" = "true" ]; then
    local script_path="$SCRIPT_DIR/$(basename "${BASH_SOURCE[0]}")"
    local term_cmd=""
    for t in gnome-terminal konsole xfce4-terminal mate-terminal kitty alacritty x-terminal-emulator xterm; do
      if has_cmd "$t"; then
        term_cmd="$t"
        break
      fi
    done
    if [ -n "$term_cmd" ]; then
      case "$term_cmd" in
        gnome-terminal) exec gnome-terminal -- bash -c '"$1"; echo; read -r -p "Press Enter to close..." _' _ "$script_path" ;;
        konsole)        exec konsole -e bash -c '"$1"; echo; read -r -p "Press Enter to close..." _' _ "$script_path" ;;
        xfce4-terminal) exec xfce4-terminal -x bash -c '"$1"; echo; read -r -p "Press Enter to close..." _' _ "$script_path" ;;
        mate-terminal)  exec mate-terminal -x bash -c '"$1"; echo; read -r -p "Press Enter to close..." _' _ "$script_path" ;;
        kitty|alacritty) exec "$term_cmd" -e bash -c '"$1"; echo; read -r -p "Press Enter to close..." _' _ "$script_path" ;;
        *)              exec "$term_cmd" -e bash -c '"$1"; echo; read -r -p "Press Enter to close..." _' _ "$script_path" ;;
      esac
    fi
  fi
}

ui_info() {
  local title="$1"
  local msg="$2"
  case "$UI_MODE" in
    zenity)  zenity --info --title="$title" --text="$msg" --width=480 2>/dev/null ;;
    kdialog) kdialog --title "$title" --msgbox "$(printf '%b' "$msg")" ;;
    *)
      echo ""
      echo "=== $title ==="
      printf '%b\n' "$msg"
      echo ""
      ;;
  esac
}

ui_confirm() {
  local title="$1"
  local msg="$2"
  case "$UI_MODE" in
    zenity)
      zenity --question --title="$title" --text="$msg" --width=480 2>/dev/null
      return $?
      ;;
    kdialog)
      kdialog --title "$title" --yesno "$(printf '%b' "$msg")"
      return $?
      ;;
    *)
      echo ""
      echo "=== $title ==="
      printf '%b\n' "$msg"
      local reply=""
      read -r -p "Continue? [Y/n]: " reply
      case "$reply" in
        [nN]|[nN][oO]) return 1 ;;
        *) return 0 ;;
      esac
      ;;
  esac
}

ui_error() {
  local title="$1"
  local msg="$2"
  log_msg "ERROR: $title — $(printf '%b' "$msg" | tr '\n' ' ')"
  case "$UI_MODE" in
    zenity)
      if [ -s "$LOG_FILE" ]; then
        if zenity --question --title="$title" --ok-label="Open Build Log" --cancel-label="Close" --width=520 \
          --text="$msg\n\nSanitized log saved to:\n$LOG_FILE" 2>/dev/null; then
          zenity --text-info --title="Build Log — $APP_NAME" --filename="$LOG_FILE" --width=760 --height=520 2>/dev/null || true
        fi
      else
        zenity --error --title="$title" --text="$msg" --width=480 2>/dev/null
      fi
      ;;
    kdialog)
      kdialog --title "$title" --error "$(printf '%b\n\nLog: %s' "$msg" "$LOG_FILE")"
      ;;
    *)
      echo "" >&2
      echo "ERROR: $title" >&2
      printf '%b\n' "$msg" >&2
      echo "Log saved to: $LOG_FILE" >&2
      echo "" >&2
      ;;
  esac
}

ui_pick_dir() {
  local title="$1"
  local default_dir="$2"
  local chosen=""
  case "$UI_MODE" in
    zenity)
      chosen="$(zenity --file-selection --directory --title="$title" --filename="${default_dir%/}/" 2>/dev/null)" || return 1
      ;;
    kdialog)
      chosen="$(kdialog --title "$title" --getexistingdirectory "$default_dir")" || return 1
      ;;
    *)
      echo "" >&2
      echo "=== $title ===" >&2
      read -r -p "Folder path [$default_dir]: " chosen
      [ -z "$chosen" ] && chosen="$default_dir"
      ;;
  esac
  printf '%s' "$chosen"
}

ui_entry() {
  local title="$1"
  local prompt="$2"
  local default_val="$3"
  local val=""
  case "$UI_MODE" in
    zenity)
      val="$(zenity --entry --title="$title" --text="$prompt" --entry-text="$default_val" --width=460 2>/dev/null)" || return 1
      ;;
    kdialog)
      val="$(kdialog --title "$title" --inputbox "$prompt" "$default_val")" || return 1
      ;;
    *)
      echo "" >&2
      read -r -p "$prompt [$default_val]: " val
      [ -z "$val" ] && val="$default_val"
      ;;
  esac
  printf '%s' "$val"
}

ui_password() {
  local title="$1"
  local prompt="$2"
  local val=""
  case "$UI_MODE" in
    zenity)
      # Note: zenity 3.x --password does not support --text; put short hint in --title.
      local clean_prompt
      clean_prompt="$(printf '%b' "$prompt" | tr '\n' ' ' | sed 's/  */ /g')"
      val="$(zenity --password --title="$title — $clean_prompt" 2>/dev/null)" || return 1
      ;;
    kdialog)
      val="$(kdialog --title "$title" --password "$(printf '%b' "$prompt")")" || return 1
      ;;
    *)
      echo "" >&2
      printf '%b: ' "$prompt" >&2
      read -r -s val
      echo "" >&2
      ;;
  esac
  printf '%s' "$val"
}

# Runs a function/command while displaying progress without losing the real exit code.
ui_run_step() {
  local title="$1"
  local label="$2"
  shift 2

  local status_file
  status_file="$(mktemp /tmp/bumping-man-status.XXXXXX)"
  log_msg "STEP: $label"

  if [ "$UI_MODE" = "zenity" ]; then
    (
      echo "# $label"
      if "$@" >> "$LOG_FILE" 2>&1; then
        echo "0" > "$status_file"
      else
        echo "$?" > "$status_file"
      fi
      echo "100"
    ) | zenity --progress --pulsate --auto-close --no-cancel --title="$title" --text="$label" --width=460 2>/dev/null || true
  elif [ "$UI_MODE" = "kdialog" ]; then
    local dbus_ref=""
    dbus_ref="$(kdialog --title "$title" --progressbar "$label" 0 2>/dev/null || true)"
    if "$@" >> "$LOG_FILE" 2>&1; then
      echo "0" > "$status_file"
    else
      echo "$?" > "$status_file"
    fi
    if [ -n "$dbus_ref" ]; then
      if has_cmd qdbus6; then
        qdbus6 $dbus_ref close >/dev/null 2>&1 || true
      elif has_cmd qdbus; then
        qdbus $dbus_ref close >/dev/null 2>&1 || true
      fi
    fi
  else
    echo ">>> $label ..."
    if "$@" >> "$LOG_FILE" 2>&1; then
      echo "0" > "$status_file"
      echo "    OK"
    else
      echo "$?" > "$status_file"
      echo "    FAILED"
    fi
  fi

  local rc="1"
  if [ -s "$status_file" ]; then
    rc="$(cat "$status_file")"
  fi
  rm -f "$status_file"
  return "$rc"
}

open_folder() {
  local dir="$1"
  if [ "$HAS_GUI" = "true" ] && has_cmd xdg-open; then
    nohup xdg-open "$dir" >/dev/null 2>&1 &
  fi
}

# ---------------------------------------------------------------------------
# Download / Extract helpers (no external hard dependencies)
# ---------------------------------------------------------------------------

download_file() {
  local url="$1"
  local dest="$2"
  log_msg "Downloading $url"
  if has_cmd curl; then
    curl -fSL --retry 3 --connect-timeout 20 -o "$dest" "$url"
  elif has_cmd wget; then
    wget -q --tries=3 --timeout=20 -O "$dest" "$url"
  else
    echo "Neither curl nor wget is installed. Please install curl or wget and try again." >&2
    return 1
  fi
}

fetch_text() {
  local url="$1"
  if has_cmd curl; then
    curl -fsSL --connect-timeout 15 "$url" 2>/dev/null || true
  elif has_cmd wget; then
    wget -qO- --timeout=15 "$url" 2>/dev/null || true
  else
    true
  fi
}

extract_zip() {
  local zip_file="$1"
  local dest_dir="$2"
  mkdir -p "$dest_dir"
  if has_cmd unzip; then
    unzip -q -o "$zip_file" -d "$dest_dir"
  elif has_cmd python3; then
    python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$zip_file" "$dest_dir"
  else
    echo "Neither unzip nor python3 is installed. Please install unzip and try again." >&2
    return 1
  fi
}

list_zip() {
  local zip_file="$1"
  if has_cmd unzip; then
    unzip -l "$zip_file"
  elif has_cmd python3; then
    python3 -c 'import sys, zipfile; [print(n) for n in zipfile.ZipFile(sys.argv[1]).namelist()]' "$zip_file"
  else
    echo "Neither unzip nor python3 is available to inspect the AAB." >&2
    return 1
  fi
}

detect_arch() {
  local m
  m="$(uname -m)"
  case "$m" in
    x86_64|amd64) echo "x64" ;;
    aarch64|arm64) echo "aarch64" ;;
    *) echo "unsupported:$m" ;;
  esac
}

# ---------------------------------------------------------------------------
# Prerequisite Checks & Portable User-Space Provisioning
# ---------------------------------------------------------------------------

get_java_major() {
  local java_bin="$1"
  if [ ! -x "$java_bin" ]; then
    echo "0"
    return
  fi
  local out
  out="$("$java_bin" -version 2>&1 | head -n 1 || true)"
  local ver
  ver="$(echo "$out" | sed -nE 's/.*version "([0-9]+)(\.[0-9]+)?.*/\1/p')"
  echo "${ver:-0}"
}

get_node_major() {
  local node_bin="$1"
  if [ ! -x "$node_bin" ]; then
    echo "0"
    return
  fi
  local ver
  ver="$("$node_bin" -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || true)"
  echo "${ver:-0}"
}

find_valid_java() {
  local candidate=""
  for candidate in \
    "${JAVA_HOME:-}/bin/java" \
    "$(command -v java 2>/dev/null || true)" \
    "$JDK_DIR/bin/java"; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      local major
      major="$(get_java_major "$candidate")"
      if [ "$major" -eq "$REQUIRED_JAVA_MAJOR" ] 2>/dev/null; then
        echo "$(cd "$(dirname "$candidate")/.." && pwd)"
        return 0
      fi
    fi
  done
  return 1
}

find_valid_node_bin() {
  local candidate=""
  for candidate in \
    "$(command -v node 2>/dev/null || true)" \
    "$NODE_DIR/bin/node"; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      local major
      major="$(get_node_major "$candidate")"
      if [ "$major" -ge "$MIN_NODE_MAJOR" ] 2>/dev/null; then
        dirname "$candidate"
        return 0
      fi
    fi
  done
  return 1
}

find_valid_sdk() {
  local candidate=""
  for candidate in \
    "${ANDROID_HOME:-}" \
    "${ANDROID_SDK_ROOT:-}" \
    "$HOME/Android/Sdk" \
    "$SDK_DIR"; do
    if [ -n "$candidate" ] && \
       [ -d "$candidate/platforms/android-$ANDROID_COMPILE_SDK" ] && \
       [ -d "$candidate/build-tools/$ANDROID_BUILD_TOOLS" ]; then
      echo "$candidate"
      return 0
    fi
  done
  return 1
}

install_portable_jdk() {
  local arch
  arch="$(detect_arch)"
  case "$arch" in
    unsupported:*) echo "Unsupported CPU architecture: ${arch#unsupported:}" >&2; return 1 ;;
  esac

  mkdir -p "$TOOLS_DIR" "$TMP_DIR"
  local archive="$TMP_DIR/temurin-21.tar.gz"
  local url="https://api.adoptium.net/v3/binary/latest/21/ga/linux/${arch}/jdk/hotspot/normal/eclipse"
  download_file "$url" "$archive" || return 1

  rm -rf "$JDK_DIR"
  mkdir -p "$JDK_DIR"
  tar -xzf "$archive" -C "$JDK_DIR" --strip-components=1 || return 1
  rm -f "$archive"
}

install_portable_node() {
  local arch
  arch="$(detect_arch)"
  local node_arch="x64"
  case "$arch" in
    x64) node_arch="x64" ;;
    aarch64) node_arch="arm64" ;;
    *) echo "Unsupported CPU architecture: ${arch#unsupported:}" >&2; return 1 ;;
  esac

  mkdir -p "$TOOLS_DIR" "$TMP_DIR"
  local index_html
  index_html="$(fetch_text "https://nodejs.org/dist/latest-v22.x/")"
  local tarball
  tarball="$(echo "$index_html" | grep -oE "node-v22\.[0-9]+\.[0-9]+-linux-${node_arch}\.tar\.xz" | head -n 1 || true)"
  if [ -z "$tarball" ]; then
    echo "Could not detect the latest Node.js 22 Linux download." >&2
    return 1
  fi

  local archive="$TMP_DIR/$tarball"
  download_file "https://nodejs.org/dist/latest-v22.x/$tarball" "$archive" || return 1

  rm -rf "$NODE_DIR"
  mkdir -p "$NODE_DIR"
  tar -xJf "$archive" -C "$NODE_DIR" --strip-components=1 || return 1
  rm -f "$archive"
}

install_android_sdk() {
  mkdir -p "$SDK_DIR/cmdline-tools" "$TMP_DIR"

  # Ensure cmdline-tools/latest exists
  if [ ! -x "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ]; then
    local page_html
    page_html="$(fetch_text "https://developer.android.com/studio")"
    local url
    url="$(echo "$page_html" | grep -oE 'https://dl\.google\.com/android/repository/commandlinetools-linux-[0-9]+_latest\.zip' | head -n 1 || true)"

    local archive="$TMP_DIR/cmdline-tools.zip"
    local downloaded="false"

    if [ -n "$url" ] && download_file "$url" "$archive"; then
      downloaded="true"
    else
      for fallback_ver in 15859902 13114758 11076708; do
        local fb_url="https://dl.google.com/android/repository/commandlinetools-linux-${fallback_ver}_latest.zip"
        if download_file "$fb_url" "$archive"; then
          downloaded="true"
          break
        fi
      done
    fi

    if [ "$downloaded" != "true" ]; then
      echo "Could not download Android Command-line Tools. Check your internet connection." >&2
      return 1
    fi

    rm -rf "$SDK_DIR/cmdline-tools/latest" "$SDK_DIR/cmdline-tools/cmdline-tools" "$TMP_DIR/clt-extract"
    extract_zip "$archive" "$TMP_DIR/clt-extract" || return 1
    mv "$TMP_DIR/clt-extract/cmdline-tools" "$SDK_DIR/cmdline-tools/latest" || return 1
    chmod +x "$SDK_DIR/cmdline-tools/latest/bin/"* 2>/dev/null || true
    rm -f "$archive"
  fi

  local sdkmanager="$SDK_DIR/cmdline-tools/latest/bin/sdkmanager"
  # Accept SDK licenses (user already confirmed before calling this function)
  yes | "$sdkmanager" --sdk_root="$SDK_DIR" --licenses >/dev/null 2>&1 || true
  "$sdkmanager" --sdk_root="$SDK_DIR" \
    "platform-tools" \
    "platforms;android-${ANDROID_COMPILE_SDK}" \
    "build-tools;${ANDROID_BUILD_TOOLS}" || return 1
}

check_disk_space_mb() {
  local target="$HOME"
  df -Pm "$target" 2>/dev/null | awk 'NR==2 {print $4}' || echo "99999"
}

check_and_setup_tools() {
  local need_java="true"
  local need_node="true"
  local need_sdk="true"

  local detected_java=""
  local detected_node_bin=""
  local detected_sdk=""

  if detected_java="$(find_valid_java)"; then
    need_java="false"
  fi
  if detected_node_bin="$(find_valid_node_bin)"; then
    need_node="false"
  fi
  if detected_sdk="$(find_valid_sdk)"; then
    need_sdk="false"
  fi

  if [ "$need_java" = "true" ] || [ "$need_node" = "true" ] || [ "$need_sdk" = "true" ]; then
    if ! has_cmd curl && ! has_cmd wget; then
      ui_error "Missing Download Tool" "Please install 'curl' or 'wget' first, then run this script again."
      exit 1
    fi

    local free_mb
    free_mb="$(check_disk_space_mb)"
    if [ "${free_mb:-0}" -lt 2500 ] 2>/dev/null; then
      if ! ui_confirm "Low Disk Space" "Only ${free_mb} MB of free space detected in your home folder.\nAround 3 GB is recommended for the Android tools and build cache.\n\nTry to continue anyway?"; then
        exit 0
      fi
    fi

    local missing_list=""
    [ "$need_node" = "true" ] && missing_list="${missing_list}\n• Node.js 22 (JavaScript build tool)"
    [ "$need_java" = "true" ] && missing_list="${missing_list}\n• Java 21 (Temurin JDK)"
    [ "$need_sdk"  = "true" ] && missing_list="${missing_list}\n• Android SDK ${ANDROID_COMPILE_SDK} Command-Line Tools"

    local setup_msg="On the first run, the wizard will download the missing tools into:\n$TOOLS_DIR\n${missing_list}\n\nNo giant Android Studio install or sudo password is needed."
    if [ "$need_sdk" = "true" ]; then
      setup_msg="${setup_msg}\n\nBy continuing, you agree to accept Google's standard Android SDK license terms."
    fi

    if ! ui_confirm "First-Time Tool Setup" "$setup_msg"; then
      exit 0
    fi

    if [ "$need_node" = "true" ]; then
      if ! ui_run_step "$APP_NAME — Setup" "Downloading Node.js 22 (first run only)..." install_portable_node; then
        ui_error "Node.js Setup Failed" "Could not download or unpack Node.js 22. Please check your internet connection and try again."
        exit 1
      fi
      detected_node_bin="$NODE_DIR/bin"
    fi

    if [ "$need_java" = "true" ]; then
      if ! ui_run_step "$APP_NAME — Setup" "Downloading Java 21 (first run only)..." install_portable_jdk; then
        ui_error "Java 21 Setup Failed" "Could not download or unpack Temurin JDK 21. Please check your internet connection and try again."
        exit 1
      fi
      detected_java="$JDK_DIR"
    fi

    export JAVA_HOME="$detected_java"
    export PATH="$detected_node_bin:$JAVA_HOME/bin:$PATH"

    if [ "$need_sdk" = "true" ]; then
      if ! ui_run_step "$APP_NAME — Setup" "Downloading Android SDK ${ANDROID_COMPILE_SDK} (this may take a few minutes)..." install_android_sdk; then
        ui_error "Android SDK Setup Failed" "Could not install Android SDK ${ANDROID_COMPILE_SDK}. Please check your internet connection and try again."
        exit 1
      fi
      detected_sdk="$SDK_DIR"
    fi
  fi

  export JAVA_HOME="$detected_java"
  export ANDROID_HOME="$detected_sdk"
  export ANDROID_SDK_ROOT="$detected_sdk"
  export PATH="$detected_node_bin:$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

  log_msg "JAVA_HOME=$JAVA_HOME"
  log_msg "NODE_BIN=$detected_node_bin"
  log_msg "ANDROID_HOME=$ANDROID_HOME"
}

# ---------------------------------------------------------------------------
# Keystore Management (outside repo, chmod 600, in-memory passwords only)
# ---------------------------------------------------------------------------

is_inside_project_or_git() {
  local dir="$1"
  local real_dir real_proj
  real_dir="$(readlink -f "$dir" 2>/dev/null || echo "$dir")"
  real_proj="$(readlink -f "$PROJECT_DIR" 2>/dev/null || echo "$PROJECT_DIR")"

  case "$real_dir" in
    "$real_proj"|"$real_proj"/*) return 0 ;;
  esac

  # Check if inside a git repo whose top-level matches this project
  if has_cmd git; then
    local git_top_dir git_top_proj
    git_top_dir="$(git -C "$real_dir" rev-parse --show-toplevel 2>/dev/null || true)"
    git_top_proj="$(git -C "$real_proj" rev-parse --show-toplevel 2>/dev/null || true)"
    if [ -n "$git_top_dir" ] && [ -n "$git_top_proj" ] && [ "$git_top_dir" = "$git_top_proj" ]; then
      return 0
    fi
  fi
  return 1
}

select_and_prepare_keystore() {
  local default_dir="$HOME/BumpingMan-Release-Key"
  local chosen_dir=""

  while true; do
    chosen_dir="$(ui_pick_dir "Choose a safe folder for your private signing key" "$HOME")" || exit 0
    if [ -z "$chosen_dir" ]; then
      exit 0
    fi

    # Resolve relative paths and create folder if user typed a new one in terminal mode
    if [ ! -d "$chosen_dir" ]; then
      if ! mkdir -p "$chosen_dir" 2>/dev/null; then
        ui_error "Cannot Use Folder" "Could not create or access:\n$chosen_dir\n\nPlease pick another folder."
        continue
      fi
    fi
    if [ ! -w "$chosen_dir" ]; then
      ui_error "Folder Is Read-Only" "You do not have write permission for:\n$chosen_dir\n\nPlease choose a folder you own."
      continue
    fi

    if is_inside_project_or_git "$chosen_dir"; then
      if ! ui_confirm "Unsafe Key Folder" "That folder is inside your game's project repository!\n\nStoring your private upload key inside the project risks accidentally sharing it on GitHub.\n\nChoose a safer folder outside the project? (Recommended)\n\nClick Yes to pick another folder, or No to use it anyway."; then
        break
      fi
      continue
    fi
    break
  done

  # Remember where to copy the finished .aab
  OUTPUT_DIR="$chosen_dir"
  KEYSTORE_PATH="$chosen_dir/$DEFAULT_KEYSTORE_NAME"

  if [ -f "$KEYSTORE_PATH" ]; then
    if ui_confirm "Existing Signing Key Found" "Found your existing upload key:\n$KEYSTORE_PATH\n\nReuse this key? (Required if you are updating an existing app on Google Play.)\n\nClick Yes to reuse it."; then
      local entered_alias
      entered_alias="$(ui_entry "Key Alias" "Enter the key alias (leave as 'upload' if you created it with this wizard):" "$DEFAULT_ALIAS")" || exit 0
      KEY_ALIAS="${entered_alias:-$DEFAULT_ALIAS}"

      while true; do
        KEYSTORE_PASSWORD="$(ui_password "Unlock Upload Key" "Enter the password for:\n$DEFAULT_KEYSTORE_NAME")" || exit 0
        if [ -z "$KEYSTORE_PASSWORD" ]; then
          ui_confirm "Empty Password" "Password cannot be empty. Try again?" || exit 0
          continue
        fi
        export KEYTOOL_STORE_PASS="$KEYSTORE_PASSWORD"
        if keytool -list -keystore "$KEYSTORE_PATH" -alias "$KEY_ALIAS" -storepass:env KEYTOOL_STORE_PASS >/dev/null 2>&1; then
          KEY_PASSWORD="$KEYSTORE_PASSWORD"
          unset KEYTOOL_STORE_PASS
          log_msg "Verified existing keystore at $KEYSTORE_PATH (alias: $KEY_ALIAS)"
          return 0
        fi
        unset KEYTOOL_STORE_PASS
        if ! ui_confirm "Wrong Password or Alias" "Could not unlock that key with the password/alias entered.\n\nWould you like to try again?"; then
          exit 0
        fi
      done
    else
      ui_info "Keeping Existing Key Safe" "To avoid overwriting your existing key, please re-run the wizard and pick a different empty folder if you truly want a brand-new key."
      exit 0
    fi
  fi

  # Create a brand-new private upload key
  local creator_name
  creator_name="$(ui_entry "Create Upload Key" "Enter your name or studio name (shown inside the app certificate):" "Bumping Man")" || exit 0
  [ -z "$creator_name" ] && creator_name="Bumping Man"
  # Strip characters that could break X.500 DN syntax
  creator_name="$(printf '%s' "$creator_name" | tr -d '",=\\+<>#;')"
  [ -z "$creator_name" ] && creator_name="Bumping Man"

  local entered_alias
  entered_alias="$(ui_entry "Key Alias" "Choose a short key alias (recommended: upload):" "$DEFAULT_ALIAS")" || exit 0
  KEY_ALIAS="$(printf '%s' "${entered_alias:-$DEFAULT_ALIAS}" | tr -d ' ')"
  [ -z "$KEY_ALIAS" ] && KEY_ALIAS="$DEFAULT_ALIAS"

  while true; do
    KEYSTORE_PASSWORD="$(ui_password "Create Key Password" "Choose a strong password (at least 6 characters).\nWrite it down somewhere safe — you need it for future updates!")" || exit 0
    if [ "${#KEYSTORE_PASSWORD}" -lt 6 ]; then
      ui_confirm "Password Too Short" "Android upload key passwords must be at least 6 characters long.\n\nTry again?" || exit 0
      continue
    fi
    local pass_confirm
    pass_confirm="$(ui_password "Confirm Key Password" "Re-enter the exact same password to confirm:")" || exit 0
    if [ "$KEYSTORE_PASSWORD" != "$pass_confirm" ]; then
      unset pass_confirm
      ui_confirm "Passwords Don't Match" "The two passwords did not match.\n\nTry again?" || exit 0
      continue
    fi
    unset pass_confirm
    KEY_PASSWORD="$KEYSTORE_PASSWORD"
    break
  done

  export KEYTOOL_STORE_PASS="$KEYSTORE_PASSWORD"
  export KEYTOOL_KEY_PASS="$KEY_PASSWORD"
  if ! keytool -genkeypair \
    -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storetype PKCS12 \
    -dname "CN=${creator_name}, O=${creator_name}, C=US" \
    -storepass:env KEYTOOL_STORE_PASS \
    -keypass:env KEYTOOL_KEY_PASS >> "$LOG_FILE" 2>&1; then
    unset KEYTOOL_STORE_PASS KEYTOOL_KEY_PASS
    rm -f "$KEYSTORE_PATH"
    ui_error "Could Not Create Signing Key" "keytool failed to generate your upload key. Please check the build log for details."
    exit 1
  fi
  unset KEYTOOL_STORE_PASS KEYTOOL_KEY_PASS
  chmod 600 "$KEYSTORE_PATH"
  log_msg "Created new upload keystore at $KEYSTORE_PATH (alias: $KEY_ALIAS)"

  ui_info "Upload Key Created" "Your private upload key was saved to:\n$KEYSTORE_PATH\n\nIMPORTANT:\nKeep a backup copy of this file AND your password somewhere safe (USB drive or password manager). Never share or upload this .jks file to GitHub or Google Play!"
}

# ---------------------------------------------------------------------------
# Build, Sign & Verify Pipeline
# ---------------------------------------------------------------------------

step_install_deps() {
  cd "$PROJECT_DIR"
  if [ ! -d "node_modules" ] || [ ! -x "node_modules/.bin/cap" ] || [ ! -x "node_modules/.bin/vite" ]; then
    npm install --no-audit --no-fund
  else
    echo "Project dependencies already installed."
  fi
}

step_web_build_and_sync() {
  cd "$PROJECT_DIR"
  npm run lint
  npm run build
  npx cap sync android
}

step_gradle_release_aab() {
  cd "$PROJECT_DIR/android"
  chmod +x ./gradlew
  export ANDROID_KEYSTORE_PATH="$KEYSTORE_PATH"
  export ANDROID_KEYSTORE_PASSWORD="$KEYSTORE_PASSWORD"
  export ANDROID_KEY_ALIAS="$KEY_ALIAS"
  export ANDROID_KEY_PASSWORD="$KEY_PASSWORD"
  export REQUIRE_RELEASE_SIGNING="true"
  ./gradlew bundleRelease --no-daemon
}

step_verify_and_export_aab() {
  local src_aab="$PROJECT_DIR/android/app/build/outputs/bundle/release/app-release.aab"
  if [ ! -f "$src_aab" ]; then
    echo "Expected AAB not found at $src_aab" >&2
    return 1
  fi

  local verify_out
  verify_out="$(jarsigner -verify "$src_aab" 2>&1)"
  echo "$verify_out"
  if ! echo "$verify_out" | grep -q "jar verified."; then
    echo "AAB signature verification failed!" >&2
    return 1
  fi

  local zip_contents
  zip_contents="$(list_zip "$src_aab")"
  echo "$zip_contents" | grep -q "base/assets/public/index.html" || { echo "Missing index.html in AAB!" >&2; return 1; }
  echo "$zip_contents" | grep -q "base/assets/public/assets/models/bumping_man.glb" || { echo "Missing bumping_man.glb in AAB!" >&2; return 1; }
  if echo "$zip_contents" | grep -q "aistudio"; then
    echo "Unexpected aistudio reference assets found inside AAB!" >&2
    return 1
  fi

  local version_name
  version_name="$(read_version_name)"
  FINAL_AAB_PATH="$OUTPUT_DIR/bumping-man-release-v${version_name}.aab"
  cp -f "$src_aab" "$FINAL_AAB_PATH"
  echo "Verified signed AAB copied to: $FINAL_AAB_PATH"
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

auto_repair_permissions() {
  for rel in "build-aab-linux.sh" "build-aab-gui.py" "Build Bumping Man AAB.desktop" "android/gradlew"; do
    local fp="$PROJECT_DIR/$rel"
    if [ -f "$fp" ] && [ ! -x "$fp" ]; then
      chmod +x "$fp" 2>/dev/null || true
    fi
  done
}

check_required_project_files() {
  local missing=()
  local req
  for req in \
    "package.json" \
    "vite.config.ts" \
    "tsconfig.json" \
    "capacitor.config.json" \
    "index.html" \
    "src/App.tsx" \
    "src/main.tsx" \
    "android/build.gradle" \
    "android/app/build.gradle" \
    "android/gradlew" \
    "android/gradle/wrapper/gradle-wrapper.jar" \
    "android/gradle/wrapper/gradle-wrapper.properties" \
    "public/assets/models/bumping_man.glb" \
    "public/assets/models/npc_headphone_guy.glb" \
    "public/assets/models/npc_ramen_customer.glb" \
    "public/assets/models/npc_salaryman.glb" \
    "public/assets/models/npc_tourist.glb"; do
    if [ ! -f "$PROJECT_DIR/$req" ]; then
      missing+=("$req")
    fi
  done

  if [ "${#missing[@]}" -gt 0 ]; then
    local list_text=""
    for req in "${missing[@]}"; do
      list_text="${list_text}\n• ${req}"
    done
    ui_error "Missing Project Files (${#missing[@]})" \
      "Some files needed to build $APP_NAME are missing from:\n$PROJECT_DIR\n${list_text}\n\nPlease re-download the full repository ZIP (or run build-aab-gui.py and click 'Check & Repair Files' to restore missing files automatically)."
    return 1
  fi
  return 0
}

launch_gui_if_available() {
  local gui_script="$PROJECT_DIR/build-aab-gui.py"
  if [ "$HAS_GUI" = "true" ] && has_cmd python3 && [ -f "$gui_script" ]; then
    if python3 "$gui_script" --can-gui >/dev/null 2>&1; then
      local gui_err_log="/tmp/bumping-man-gui-launch.log"
      : > "$gui_err_log"
      chmod 600 "$gui_err_log" 2>/dev/null || true
      if python3 "$gui_script" 2>>"$gui_err_log"; then
        exit 0
      fi
      local gui_rc=$?
      log_msg "GUI exited with code $gui_rc"
      if [ -s "$gui_err_log" ]; then
        cat "$gui_err_log" >> "$LOG_FILE"
        ui_error "GUI Window Error" "The GUI builder exited with an error (code $gui_rc).\nFalling back to the wizard mode — see the log for details."
      fi
    fi
  fi
}

main() {
  auto_repair_permissions

  local force_cli="false"
  case "${1:-}" in
    --help|-h)
      echo "Usage: ./build-aab-linux.sh [--gui | --cli | --check-only]"
      echo "Double-click this script (or 'Build Bumping Man AAB.desktop') to open the GUI builder with a live debug console."
      exit 0
      ;;
    --cli)
      force_cli="true"
      ;;
    --gui)
      if has_cmd python3 && [ -f "$PROJECT_DIR/build-aab-gui.py" ]; then
        exec python3 "$PROJECT_DIR/build-aab-gui.py"
      fi
      echo "Python 3 GUI (build-aab-gui.py) is not available." >&2
      exit 1
      ;;
    --check-only)
      echo "UI mode: $UI_MODE (GUI available: $HAS_GUI)"
      echo "Project: $PROJECT_DIR"
      echo "Version: $(read_version_name)"
      echo "Java 21: $(find_valid_java || echo 'not installed')"
      echo "Node 20+: $(find_valid_node_bin || echo 'not installed')"
      echo "Android SDK $ANDROID_COMPILE_SDK: $(find_valid_sdk || echo 'not installed')"
      if has_cmd python3 && [ -f "$PROJECT_DIR/build-aab-gui.py" ]; then
        python3 "$PROJECT_DIR/build-aab-gui.py" --check-only
      fi
      exit 0
      ;;
  esac

  init_log
  if [ "$force_cli" != "true" ]; then
    launch_gui_if_available
  fi

  ensure_interactive
  TMP_DIR="$(mktemp -d /tmp/bumping-man-tmp.XXXXXX)"

  if [ ! -f "$PROJECT_DIR/package.json" ] || [ ! -d "$PROJECT_DIR/android" ]; then
    ui_error "Wrong Folder" "Please run this script from inside your Bumping Man project folder (next to package.json and android/)."
    exit 1
  fi

  check_required_project_files || exit 1

  if ! ui_confirm "$APP_NAME — Google Play Builder" \
    "This wizard will create a signed Google Play .aab file for $APP_NAME ($APP_ID).\n\nSteps:\n1. Check/install Node.js, Java 21, and Android SDK $ANDROID_COMPILE_SDK (first run only)\n2. Pick a safe folder for your private upload key\n3. Build, sign, and verify your .aab file\n\nTip: Install 'python3-gi' (GTK 3) or 'python3-tk' to enable the full live Debug Console window.\n\nReady to start?"; then
    exit 0
  fi

  check_and_setup_tools
  select_and_prepare_keystore

  if ! ui_run_step "$APP_NAME — Building" "Step 1 of 4: Preparing project packages..." step_install_deps; then
    ui_error "Package Install Failed" "npm install failed. Check your internet connection and inspect the build log."
    exit 1
  fi

  if ! ui_run_step "$APP_NAME — Building" "Step 2 of 4: Checking TypeScript & building game assets..." step_web_build_and_sync; then
    ui_error "Web Build Failed" "TypeScript check, web build, or Capacitor sync failed. Open the build log for details."
    exit 1
  fi

  if ! ui_run_step "$APP_NAME — Building" "Step 3 of 4: Compiling & signing release .aab (takes a few minutes)..." step_gradle_release_aab; then
    unset ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_PASSWORD
    ui_error "Android Release Build Failed" "Gradle could not finish building or signing the .aab. Open the build log for details."
    exit 1
  fi

  # Clear signing env vars immediately after Gradle finishes
  unset ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_PASSWORD KEYSTORE_PASSWORD KEY_PASSWORD

  local version_name
  version_name="$(read_version_name)"
  FINAL_AAB_PATH="$OUTPUT_DIR/bumping-man-release-v${version_name}.aab"
  if ! ui_run_step "$APP_NAME — Verifying" "Step 4 of 4: Verifying .aab signature & game files..." step_verify_and_export_aab; then
    ui_error "Verification Failed" "The .aab was built, but signature or asset checks did not pass. Do not upload it yet—open the build log for details."
    exit 1
  fi

  local size_str=""
  size_str="$(du -h "$FINAL_AAB_PATH" 2>/dev/null | cut -f1 || echo "")"
  ui_info "Success! Your .aab Is Ready" \
    "Your signed, verified Google Play App Bundle is ready:\n$FINAL_AAB_PATH ${size_str:+($size_str)}\n\nNext steps to publish:\n1. Back up $DEFAULT_KEYSTORE_NAME AND your password somewhere safe.\n2. Open Google Play Console → your app → Testing or Production → Create new release.\n3. Upload ONLY the .aab file (never upload the .jks key file!)."

  open_folder "$OUTPUT_DIR"
}

main "$@"
