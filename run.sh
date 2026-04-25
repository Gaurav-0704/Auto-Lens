#!/usr/bin/env bash
# AutoLens launcher (macOS / Linux). Wraps run.py.
# Owner: Navatej Reddy Muddam
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if command -v python3.11 >/dev/null 2>&1; then
    exec python3.11 "$DIR/run.py" "$@"
elif command -v python3 >/dev/null 2>&1; then
    exec python3 "$DIR/run.py" "$@"
else
    exec python "$DIR/run.py" "$@"
fi
