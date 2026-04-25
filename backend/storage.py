# Owner: Navatej Reddy Muddam
"""JSON-backed scan history. Atomic writes via tmp + rename."""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import List


_lock = threading.Lock()


def load_scans(path: str) -> List[dict]:
    p = Path(path)
    if not p.exists():
        return []
    try:
        with p.open("r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def save_scans(path: str, scans: List[dict]) -> None:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    with _lock:
        with tmp.open("w", encoding="utf-8") as f:
            json.dump(scans, f, indent=2, default=str)
        os.replace(tmp, p)
