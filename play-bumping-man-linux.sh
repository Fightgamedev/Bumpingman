#!/usr/bin/env bash
# Bumping Man — Double-Click Linux Mint Desktop Launcher
# Auto-repairs permissions and opens Bumping Man in its own desktop window.

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for f in \
  "play-bumping-man-linux.sh" \
  "play-bumping-man-linux.py" \
  "Play Bumping Man.desktop"; do
  if [ -f "$SCRIPT_DIR/$f" ] && [ ! -x "$SCRIPT_DIR/$f" ]; then
    chmod +x "$SCRIPT_DIR/$f" 2>/dev/null || true
  fi
done

if ! command -v python3 >/dev/null 2>&1; then
  MSG="Python 3 is required to run Bumping Man Desktop. Install it with: sudo apt install python3"
  if command -v zenity >/dev/null 2>&1 && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    zenity --error --title="Bumping Man" --text="$MSG" --width=440 2>/dev/null || true
  else
    echo "$MSG" >&2
  fi
  exit 1
fi

ERR_LOG="/tmp/bumping-man-desktop-launch.log"
: > "$ERR_LOG"
chmod 600 "$ERR_LOG" 2>/dev/null || true

if python3 "$SCRIPT_DIR/play-bumping-man-linux.py" "$@" 2>>"$ERR_LOG"; then
  exit 0
fi

RC=$?
if [ -s "$ERR_LOG" ]; then
  if command -v zenity >/dev/null 2>&1 && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    zenity --text-info --title="Bumping Man — Launch Error (exit $RC)" --filename="$ERR_LOG" --width=680 --height=420 2>/dev/null || true
  else
    echo "Bumping Man failed to launch (exit $RC):" >&2
    cat "$ERR_LOG" >&2
  fi
fi
exit "$RC"
