#!/usr/bin/env python3
# Owner: Navatej Reddy Muddam
"""AutoLens mobile-app launcher.

Boots the FastAPI backend, Metro bundler, and `npm run android` in one
process group, prefixes their output, and shuts everything down on
Ctrl+C.

    python run.py                 backend + metro + android
    python run.py --setup         install pip + npm deps, then exit
    python run.py --backend-only  just the API
    python run.py --no-android    skip `npm run android`
    python run.py --help

If backend/venv311 exists it's used for the backend; otherwise the
current interpreter. Metro gets a 6-second head start before the
android build kicks off (override with --metro-delay).
"""
from __future__ import annotations

import argparse
import os
import shutil
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
APP_DIR = ROOT / "PlateScanApp"

IS_WINDOWS = os.name == "nt"

# ANSI colors; Windows 10+ supports these in modern terminals.
RESET = "\033[0m"
DIM = "\033[90m"
COLORS = {
    "backend": "\033[36m",  # cyan
    "metro":   "\033[35m",  # magenta
    "android": "\033[33m",  # yellow
    "setup":   "\033[32m",  # green
}


def info(msg: str) -> None:
    print(f"{DIM}[launcher]{RESET} {msg}", flush=True)


def warn(msg: str) -> None:
    print(f"{DIM}[launcher]{RESET} \033[31m{msg}{RESET}", flush=True)


def find_cmd(name: str) -> str | None:
    """Find an executable on PATH (including .cmd/.exe on Windows)."""
    path = shutil.which(name)
    if path:
        return path
    if IS_WINDOWS:
        for ext in (".cmd", ".exe", ".bat"):
            p = shutil.which(name + ext)
            if p:
                return p
    return None


def backend_python() -> str:
    """Prefer the project's venv311 Python if it exists."""
    if IS_WINDOWS:
        candidate = BACKEND_DIR / "venv311" / "Scripts" / "python.exe"
    else:
        candidate = BACKEND_DIR / "venv311" / "bin" / "python"
    if candidate.exists():
        return str(candidate)
    # Fall back to whatever we were invoked with.
    return sys.executable


def popen(cmd: list[str], cwd: Path) -> subprocess.Popen:
    """Spawn a child process in its own group so we can kill the whole tree."""
    kwargs: dict = {
        "cwd": str(cwd),
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
    }
    if IS_WINDOWS:
        kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP  # type: ignore[attr-defined]
    else:
        kwargs["start_new_session"] = True
    return subprocess.Popen(cmd, **kwargs)


def stream_output(proc: subprocess.Popen, label: str) -> threading.Thread:
    color = COLORS.get(label, "")
    prefix = f"{color}[{label}]{RESET} "

    def pump() -> None:
        assert proc.stdout is not None
        for raw in iter(proc.stdout.readline, b""):
            line = raw.decode("utf-8", errors="replace").rstrip("\r\n")
            print(prefix + line, flush=True)

    t = threading.Thread(target=pump, name=f"pump-{label}", daemon=True)
    t.start()
    return t


def terminate_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    try:
        if IS_WINDOWS:
            # taskkill the whole tree; CTRL_BREAK alone often leaves node alive.
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=False,
            )
        else:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            except ProcessLookupError:
                pass
    except Exception as e:  # noqa: BLE001
        warn(f"failed to terminate pid={proc.pid}: {e}")


def spawn(cmd: list[str], cwd: Path, label: str) -> subprocess.Popen:
    info(f"starting {label}: {' '.join(cmd)} (cwd={cwd.relative_to(ROOT)})")
    proc = popen(cmd, cwd)
    stream_output(proc, label)
    return proc


# --- setup ---

def run_setup() -> int:
    """Install backend pip deps and app npm deps."""
    python = backend_python()
    npm = find_cmd("npm")

    info(f"using backend python: {python}")
    pip_cmd = [python, "-m", "pip", "install", "-r", str(BACKEND_DIR / "requirements.txt")]
    info("installing backend requirements...")
    rc = subprocess.call(pip_cmd)
    if rc != 0:
        warn("pip install failed")
        return rc

    if not npm:
        warn("npm not found on PATH; skipping app install")
        return 0

    info("installing PlateScanApp npm deps...")
    rc = subprocess.call([npm, "install"], cwd=str(APP_DIR))
    if rc != 0:
        warn("npm install failed")
        return rc

    info("setup complete")
    return 0


# --- preflight ---

def preflight(backend_only: bool) -> None:
    model = ROOT / "best.onnx"
    if not model.exists():
        warn(f"best.onnx not found at {model} — backend will crash on import. "
             "Train or download a model first (see README).")

    if not backend_only:
        if not (APP_DIR / "node_modules").exists():
            warn("PlateScanApp/node_modules missing — run `python run.py --setup` first "
                 "(or `cd PlateScanApp && npm install`).")


# --- main ---

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run the AutoLens backend + mobile app in one command.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    parser.add_argument("--setup", action="store_true",
                        help="install backend pip deps and app npm deps, then exit")
    parser.add_argument("--backend-only", action="store_true",
                        help="run only the FastAPI backend")
    parser.add_argument("--no-android", action="store_true",
                        help="run backend + Metro but skip `npm run android`")
    parser.add_argument("--metro-delay", type=float, default=6.0,
                        help="seconds to wait after starting Metro before running android "
                             "(default: 6)")
    args = parser.parse_args()

    if args.setup:
        return run_setup()

    preflight(backend_only=args.backend_only)

    python = backend_python()
    npm = find_cmd("npm")
    if not args.backend_only and not npm:
        warn("npm not found on PATH. Install Node.js or pass --backend-only.")
        return 1

    procs: list[tuple[str, subprocess.Popen]] = []
    try:
        procs.append(("backend", spawn([python, "main.py"], BACKEND_DIR, "backend")))

        if not args.backend_only:
            procs.append(("metro", spawn([npm, "start"], APP_DIR, "metro")))

            if not args.no_android:
                info(f"waiting {args.metro_delay:.1f}s for Metro to warm up...")
                time.sleep(args.metro_delay)
                procs.append(("android", spawn([npm, "run", "android"], APP_DIR, "android")))

        info("all processes up. Ctrl+C to stop.")

        # Wait for any long-running process to exit unexpectedly.
        # The `android` process is expected to exit once the build+install finishes;
        # treat it specially so the whole stack doesn't tear down with it.
        while True:
            time.sleep(0.5)
            alive = {label: p for label, p in procs if p.poll() is None}
            dead_unexpectedly = [
                (label, p) for label, p in procs
                if p.poll() is not None and label != "android"
            ]
            if dead_unexpectedly:
                for label, p in dead_unexpectedly:
                    warn(f"{label} exited with code {p.returncode}; stopping stack.")
                break
            # If only the android builder was left and it finished, don't exit —
            # keep backend + metro alive for the running emulator.
            if not alive:
                info("all processes exited.")
                break
    except KeyboardInterrupt:
        print()
        info("Ctrl+C received, shutting everything down...")
    finally:
        for label, p in procs:
            terminate_tree(p)
        # Give them a moment to die.
        deadline = time.time() + 5
        for label, p in procs:
            remaining = max(0.0, deadline - time.time())
            try:
                p.wait(timeout=remaining)
            except subprocess.TimeoutExpired:
                warn(f"force-killing {label} (pid={p.pid})")
                try:
                    p.kill()
                except Exception:  # noqa: BLE001
                    pass
        info("done.")

    return 0


if __name__ == "__main__":
    sys.exit(main())
