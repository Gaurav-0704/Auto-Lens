# Owner: Navatej Reddy Muddam
"""Runtime configuration loaded from env vars / backend/.env."""
from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

try:
    from pydantic_settings import BaseSettings, SettingsConfigDict
    _HAVE_PYDANTIC_SETTINGS = True
except ImportError:
    # Allow the module to import even if pydantic-settings isn't installed yet
    # (run.py --setup installs it). Falls back to env-var only.
    from pydantic import BaseModel as BaseSettings  # type: ignore
    SettingsConfigDict = dict  # type: ignore
    _HAVE_PYDANTIC_SETTINGS = False


BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    # --- OCR providers ---------------------------------------------------- #
    # Plate Recognizer (platerecognizer.com) — free tier: 2500 lookups/month.
    plate_recognizer_token: str = ""
    plate_recognizer_regions: str = "us"  # comma-separated ISO codes

    # Optional local YOLO model (ONNX). Leave unset to skip local inference.
    yolo_model_path: str = str(PROJECT_ROOT / "best.onnx")

    # --- Vehicle lookup providers ---------------------------------------- #
    # CarsXE (carsxe.com) — paid, has a small free trial.
    carsxe_key: str = ""

    # --- Storage & serving ------------------------------------------------ #
    scans_file: str = str(BACKEND_DIR / "scans.json")
    host: str = "0.0.0.0"
    port: int = 8000

    # --- Behaviour -------------------------------------------------------- #
    # If True, every provider returns mock data when its real backend isn't
    # reachable or configured. Safe default so the app is demo-able with zero
    # setup.
    use_mock_fallback: bool = True

    # Max upload size in MB for /lookup.
    max_image_mb: int = 10

    if _HAVE_PYDANTIC_SETTINGS:
        model_config = SettingsConfigDict(
            env_file=str(BACKEND_DIR / ".env"),
            env_file_encoding="utf-8",
            case_sensitive=False,
            extra="ignore",
        )


_settings: Optional[Settings] = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings


def summary(settings: Optional[Settings] = None) -> str:
    s = settings or get_settings()
    lines = [
        "AutoLens backend configuration:",
        f"  Plate OCR         : {'PlateRecognizer' if s.plate_recognizer_token else '(no token)'}",
        f"  Local YOLO model  : {'present' if Path(s.yolo_model_path).exists() else 'missing'} ({s.yolo_model_path})",
        f"  Vehicle lookup    : {'CarsXE' if s.carsxe_key else 'NHTSA vPIC (free, decode-only)'}",
        f"  Mock fallback     : {'enabled' if s.use_mock_fallback else 'disabled'}",
        f"  Scans file        : {s.scans_file}",
        f"  Listening on      : {s.host}:{s.port}",
    ]
    return "\n".join(lines)
