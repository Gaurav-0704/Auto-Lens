# Owner: Gaurav Singh Thakur
# Contributors: Navatej Reddy Muddam (provider-chain plumbing)
"""Plate OCR fallback chain.

Order of providers:
    1. Plate Recognizer API (cloud, needs PLATE_RECOGNIZER_TOKEN)
    2. Local YOLO + EasyOCR (needs best.onnx at YOLO_MODEL_PATH)
    3. EasyOCR only (no localization, OK on pre-cropped plates)
    4. Mock (deterministic fake plate so the demo never breaks)

First one with a result wins; failures fall through.
"""
from __future__ import annotations

import asyncio
import base64
import io
import logging
import re
import threading
from pathlib import Path
from typing import List, Optional

from PIL import Image

from models import BoundingBox, PlateCandidate

log = logging.getLogger("autolens.ocr")

# Lazy imports — easyocr + ultralytics are huge; don't pay the cost
# unless someone actually triggers the local pipeline.
_easyocr_reader = None
_yolo_model = None
# Inference runs in worker threads (see read_plate), so two requests can hit
# the lazy loaders at once. The lock stops them loading the model twice.
_model_lock = threading.Lock()


def _get_easyocr():
    global _easyocr_reader
    with _model_lock:
        if _easyocr_reader is None:
            import easyocr  # noqa: WPS433
            log.info("Loading EasyOCR (CPU)...")
            _easyocr_reader = easyocr.Reader(["en"], gpu=False)
    return _easyocr_reader


def _get_yolo(model_path: str):
    global _yolo_model
    with _model_lock:
        if _yolo_model is None:
            from ultralytics import YOLO  # noqa: WPS433
            log.info("Loading YOLO model from %s", model_path)
            _yolo_model = YOLO(model_path)
    return _yolo_model


def _decode_base64(image_b64: str) -> bytes:
    if "," in image_b64:
        image_b64 = image_b64.split(",", 1)[1]
    return base64.b64decode(image_b64)


def _clean_plate_text(text: str) -> str:
    """US plates are alphanumeric; strip everything else, upper-case."""
    return re.sub(r"[^A-Za-z0-9]", "", text or "").upper()


# --- providers ---

async def _plate_recognizer(image_b64: str, token: str, regions: str) -> List[PlateCandidate]:
    """POST to platerecognizer.com/v1/plate-reader/."""
    import httpx  # noqa: WPS433

    image_bytes = _decode_base64(image_b64)
    files = {"upload": ("image.jpg", image_bytes, "image/jpeg")}
    data = {}
    if regions:
        data["regions"] = regions
    headers = {"Authorization": f"Token {token}"}

    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.post(
            "https://api.platerecognizer.com/v1/plate-reader/",
            headers=headers,
            files=files,
            data=data,
        )
        r.raise_for_status()
        payload = r.json()

    out: List[PlateCandidate] = []
    for res in payload.get("results", []):
        box = res.get("box") or {}
        out.append(
            PlateCandidate(
                text=_clean_plate_text(res.get("plate", "")),
                confidence=float(res.get("score", 0.0)),
                region=(res.get("region") or {}).get("code"),
                bbox=(
                    BoundingBox(
                        x1=int(box.get("xmin", 0)),
                        y1=int(box.get("ymin", 0)),
                        x2=int(box.get("xmax", 0)),
                        y2=int(box.get("ymax", 0)),
                    )
                    if box
                    else None
                ),
                source="plate_recognizer",
            )
        )
    return [c for c in out if c.text]


def _yolo_easyocr(image_b64: str, model_path: str) -> List[PlateCandidate]:
    """Local YOLO for localization + EasyOCR for text.

    Synchronous and CPU-bound: call it through ``asyncio.to_thread`` so it
    doesn't block the FastAPI event loop."""
    import cv2  # noqa: WPS433
    import numpy as np  # noqa: WPS433

    image_bytes = _decode_base64(image_b64)
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return []

    yolo = _get_yolo(model_path)
    reader = _get_easyocr()

    results = yolo(img, verbose=False, conf=0.25, imgsz=640)
    candidates: List[PlateCandidate] = []
    if not results:
        return candidates

    r0 = results[0]
    boxes = r0.boxes
    if boxes is None or len(boxes) == 0:
        return candidates

    xyxy = boxes.xyxy.cpu().numpy().astype(int)
    confs = boxes.conf.cpu().numpy()

    for (x1, y1, x2, y2), conf in zip(xyxy, confs):
        crop = img[y1:y2, x1:x2]
        if crop.size == 0:
            continue
        # Upsample tiny crops for OCR.
        h, w = crop.shape[:2]
        if w < 120:
            crop = cv2.resize(crop, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
        texts = reader.readtext(crop, detail=0, paragraph=True)
        text = _clean_plate_text(" ".join(texts))
        if text:
            candidates.append(
                PlateCandidate(
                    text=text,
                    confidence=float(conf),
                    bbox=BoundingBox(x1=int(x1), y1=int(y1), x2=int(x2), y2=int(y2)),
                    source="yolo_easyocr",
                )
            )
    return candidates


def _easyocr_only(image_b64: str) -> List[PlateCandidate]:
    """No localization — just read any text in the image. Works well when the
    user has already cropped the plate; otherwise picks up noise.

    Synchronous and CPU-bound: call it through ``asyncio.to_thread``."""
    image_bytes = _decode_base64(image_b64)
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    import numpy as np  # noqa: WPS433

    reader = _get_easyocr()
    detections = reader.readtext(np.array(img), detail=1, paragraph=False)
    candidates: List[PlateCandidate] = []
    for det in detections:
        # det: (bbox, text, conf)
        bbox_pts, text, conf = det
        cleaned = _clean_plate_text(text)
        if len(cleaned) < 4 or len(cleaned) > 8:
            continue  # US plates are 4-8 alphanumerics
        xs = [p[0] for p in bbox_pts]
        ys = [p[1] for p in bbox_pts]
        candidates.append(
            PlateCandidate(
                text=cleaned,
                confidence=float(conf),
                bbox=BoundingBox(
                    x1=int(min(xs)), y1=int(min(ys)),
                    x2=int(max(xs)), y2=int(max(ys)),
                ),
                source="easyocr_only",
            )
        )
    return candidates


def _mock(image_b64: Optional[str]) -> List[PlateCandidate]:
    """Deterministic fake plate based on image size. Lets the UI be exercised
    without any ML or network access."""
    import hashlib

    key = hashlib.sha1((image_b64 or "demo").encode("utf-8")).hexdigest()[:7].upper()
    # Make it look like a US plate: 3 letters + 4 digits.
    letters = "".join(c if c.isalpha() else "ABCDEFG"[int(c, 16) % 7] for c in key[:3])
    digits = "".join(c if c.isdigit() else "0123456"[int(c, 16) % 7] for c in key[3:7])
    plate_text = (letters + digits).upper()
    return [
        PlateCandidate(
            text=plate_text,
            confidence=0.42,
            region="us-ca",
            source="mock",
        )
    ]


# --- driver ---

async def read_plate(image_b64: str, settings) -> List[PlateCandidate]:
    """Try each provider in order. First one that returns wins.

    The local YOLO and EasyOCR steps run in a worker thread so a slow
    inference doesn't stall every other request on the server."""
    if settings.plate_recognizer_token:
        try:
            got = await _plate_recognizer(
                image_b64,
                settings.plate_recognizer_token,
                settings.plate_recognizer_regions,
            )
            if got:
                return got
        except Exception as e:  # noqa: BLE001
            log.warning("Plate Recognizer failed, falling through: %s", e)

    if Path(settings.yolo_model_path).exists():
        try:
            got = await asyncio.to_thread(
                _yolo_easyocr, image_b64, settings.yolo_model_path
            )
            if got:
                return got
        except Exception as e:  # noqa: BLE001
            log.warning("YOLO+EasyOCR failed, falling through: %s", e)

    try:
        got = await asyncio.to_thread(_easyocr_only, image_b64)
        if got:
            return got
    except Exception as e:  # noqa: BLE001
        log.warning("EasyOCR-only failed, falling through: %s", e)

    if settings.use_mock_fallback:
        return _mock(image_b64)
    return []
