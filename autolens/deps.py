# Owner: Navatej Reddy Muddam
"""First-run pip installer so `python demo.py` works on a clean machine.

Drop this in favor of a regular requirements.txt + venv flow if you're
running this in production or CI.
"""
import subprocess
import sys

# (pip name, import name). import name is only needed when it differs.
REQUIRED = [
    ("fastapi", None),
    ("uvicorn[standard]", "uvicorn"),
    ("python-multipart", "multipart"),
    ("pillow", "PIL"),
    ("httpx", None),
    ("pydantic>=2", "pydantic"),
    ("pydantic-settings", "pydantic_settings"),
    ("opencv-python", "cv2"),
    ("numpy", None),
]


def _import_name(pkg: str) -> str:
    # 'uvicorn[standard]' -> 'uvicorn', 'pydantic>=2' -> 'pydantic'
    return pkg.split("[")[0].split(">=")[0].split("<")[0].strip()


def bootstrap() -> None:
    missing = []
    for pkg, import_as in REQUIRED:
        name = import_as or _import_name(pkg)
        try:
            __import__(name)
        except ImportError:
            missing.append(pkg)

    if not missing:
        return

    print(f"[autolens] first-run install: {', '.join(missing)}")
    subprocess.check_call(
        [sys.executable, "-m", "pip", "install", "--quiet", *missing]
    )
