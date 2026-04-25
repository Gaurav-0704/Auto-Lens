# Owner: Navatej Reddy Muddam
# Contributors: Gaurav Singh Thakur (OCR integration), Sai Pranay Gundu (JSON shape review)
"""HTTP routes for the AutoLens web demo.

Routes are grouped under: scan, examples, history, analytics, export.
The OCR and vehicle-lookup chains live in backend/providers/ so this
file stays focused on HTTP.
"""
from __future__ import annotations

import base64
import csv
import io
import json
import os
import sys
import tempfile
import time
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import List

# backend/ is a flat layout (not a package), so push its dir onto sys.path
# before importing. Keep this above the provider imports.
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

import cv2  # noqa: E402
from fastapi import FastAPI, File, Form, HTTPException, UploadFile  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import FileResponse, HTMLResponse, Response  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

from config import get_settings, summary  # noqa: E402
from models import PlateCandidate  # noqa: E402
from providers.plate_ocr import read_plate  # noqa: E402
from providers.vehicle_info import lookup_vehicle  # noqa: E402
from storage import load_scans, save_scans  # noqa: E402

from . import samples as samples_mod

WEBAPP = ROOT / "webapp"
SETTINGS = get_settings()


# Print config summary on import so the dev knows what's wired up.
print(summary(SETTINGS))
samples_mod.ensure_rendered()


app = FastAPI(title="AutoLens", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_credentials=True,
    allow_methods=["*"], allow_headers=["*"],
)
app.mount("/static", StaticFiles(directory=str(WEBAPP)), name="static")


# --- helpers ---

def b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def providers_status() -> dict:
    return {
        "plate_recognizer": bool(SETTINGS.plate_recognizer_token),
        "local_yolo":       Path(SETTINGS.yolo_model_path).exists(),
        "carsxe":           bool(SETTINGS.carsxe_key),
        "nhtsa_vpic":       True,
        "mock_fallback":    SETTINGS.use_mock_fallback,
    }


def draw_detections(raw: bytes, candidates: List[PlateCandidate]) -> str:
    """Draw the YOLO boxes on the input image. Returns a base64 PNG."""
    img = Image.open(io.BytesIO(raw)).convert("RGB").copy()
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("arial.ttf", 22)
    except OSError:
        font = ImageFont.load_default()

    for c in candidates:
        if not c.bbox:
            continue
        b = c.bbox
        # Traffic-light coloring by confidence
        color = (
            (16, 185, 129) if c.confidence >= 0.8
            else (245, 158, 11) if c.confidence >= 0.5
            else (239, 68, 68)
        )
        draw.rectangle([b.x1, b.y1, b.x2, b.y2], outline=color, width=4)
        label = f"{c.text}  {int(c.confidence * 100)}%"
        tw = len(label) * 11 + 14
        draw.rectangle([b.x1, max(0, b.y1 - 26), b.x1 + tw, b.y1], fill=color)
        draw.text((b.x1 + 7, max(0, b.y1 - 26)), label, fill="white", font=font)

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return b64(buf.getvalue())


# --- pages & meta ---

@app.get("/", response_class=HTMLResponse)
async def index():
    return (WEBAPP / "index.html").read_text(encoding="utf-8")


@app.get("/api/providers")
async def api_providers():
    return {
        "providers": providers_status(),
        "summary": summary(SETTINGS),
        "name": "AutoLens",
        "version": "2.0.0",
    }


# --- scan ---

@app.post("/api/scan")
async def api_scan(image: UploadFile = File(...), state: str = Form("CA")):
    raw = await image.read()
    if not raw:
        raise HTTPException(400, detail="empty image")

    t0 = time.time()
    candidates = await read_plate(b64(raw), SETTINGS)
    t_ocr = (time.time() - t0) * 1000

    if not candidates:
        return {
            "success": False,
            "message": "No plate detected. Try a closer, clearer shot.",
            "timing_ms": {"ocr": round(t_ocr, 1), "vehicle_lookup": 0},
        }

    best = max(candidates, key=lambda c: c.confidence)
    t1 = time.time()
    vehicle = await lookup_vehicle(best.text, state.upper(), SETTINGS)
    t_veh = (time.time() - t1) * 1000

    overlay = None
    try:
        overlay = draw_detections(raw, candidates)
    except Exception:
        pass

    return {
        "success": True,
        "plate": best.model_dump(),
        "vehicle": vehicle.model_dump() if vehicle else None,
        "candidates": [c.model_dump() for c in candidates],
        "timing_ms": {"ocr": round(t_ocr, 1), "vehicle_lookup": round(t_veh, 1)},
        "overlay_png_b64": overlay,
        "image_b64": b64(raw),
    }


@app.post("/api/lookup-plate")
async def api_lookup_plate(plate: str = Form(...), state: str = Form("CA")):
    """Skip OCR — user typed the plate in by hand. Vehicle lookup still runs
    through the same provider chain (CarsXE → NHTSA → mock)."""
    cleaned = "".join(c for c in plate.upper() if c.isalnum())
    if len(cleaned) < 2:
        raise HTTPException(400, detail="plate looks too short")

    t0 = time.time()
    candidate = PlateCandidate(
        text=cleaned,
        confidence=1.0,
        region=f"us-{state.lower()}",
        source="manual",
    )
    t_plate = (time.time() - t0) * 1000

    t1 = time.time()
    vehicle = await lookup_vehicle(cleaned, state.upper(), SETTINGS)
    t_veh = (time.time() - t1) * 1000

    return {
        "success": True,
        "plate": candidate.model_dump(),
        "vehicle": vehicle.model_dump() if vehicle else None,
        "candidates": [candidate.model_dump()],
        "timing_ms": {"ocr": round(t_plate, 1), "vehicle_lookup": round(t_veh, 1)},
        "overlay_png_b64": None,
        "image_b64": None,
    }


@app.post("/api/batch")
async def api_batch(images: List[UploadFile] = File(...), state: str = Form("CA")):
    out = []
    for f in images:
        raw = await f.read()
        if not raw:
            continue
        t0 = time.time()
        try:
            cands = await read_plate(b64(raw), SETTINGS)
        except Exception as e:
            out.append({
                "file": f.filename, "error": str(e),
                "plate": None, "vehicle": None,
                "timing_ms": round((time.time() - t0) * 1000, 1),
            })
            continue
        if not cands:
            out.append({
                "file": f.filename, "plate": None, "vehicle": None,
                "timing_ms": round((time.time() - t0) * 1000, 1),
            })
            continue
        best = max(cands, key=lambda c: c.confidence)
        vehicle = await lookup_vehicle(best.text, state.upper(), SETTINGS)
        out.append({
            "file": f.filename,
            "plate": best.model_dump(),
            "vehicle": vehicle.model_dump() if vehicle else None,
            "timing_ms": round((time.time() - t0) * 1000, 1),
        })
    return {"success": True, "count": len(out), "results": out}


@app.post("/api/video")
async def api_video(
    video: UploadFile = File(...),
    state: str = Form("CA"),
    sample_interval_s: float = Form(1.0),
    max_frames: int = Form(30),
):
    raw = await video.read()
    if not raw:
        raise HTTPException(400, detail="empty video")

    # cv2.VideoCapture needs a file path — spill to disk briefly.
    suffix = Path(video.filename or ".mp4").suffix or ".mp4"
    tmp = tempfile.NamedTemporaryFile(suffix=suffix, delete=False)
    tmp.write(raw); tmp.close()

    try:
        cap = cv2.VideoCapture(tmp.name)
        if not cap.isOpened():
            raise HTTPException(400, detail="Could not open video")

        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        step = max(1, int(fps * max(0.5, sample_interval_s)))

        detections = []
        seen: dict[str, dict] = {}  # dedupe by plate text, keep highest conf
        frame_idx = 0
        sampled = 0

        while frame_idx < total and sampled < max_frames:
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ok, frame = cap.read()
            if not ok:
                break

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            buf = io.BytesIO()
            Image.fromarray(rgb).save(buf, format="JPEG", quality=88)

            try:
                cands = await read_plate(b64(buf.getvalue()), SETTINGS)
            except Exception:
                cands = []

            if cands:
                best = max(cands, key=lambda c: c.confidence)
                vehicle = await lookup_vehicle(best.text, state.upper(), SETTINGS)
                entry = {
                    "time_s": round(frame_idx / fps, 1),
                    "frame": frame_idx,
                    "plate": best.model_dump(),
                    "vehicle": vehicle.model_dump() if vehicle else None,
                }
                detections.append(entry)
                prev = seen.get(best.text)
                if not prev or best.confidence > prev["plate"]["confidence"]:
                    seen[best.text] = entry

            frame_idx += step
            sampled += 1

        cap.release()
        return {
            "success": True,
            "sampled": sampled,
            "total_detections": len(detections),
            "unique_plates": len(seen),
            "all_detections": detections,
            "best_per_plate": list(seen.values()),
        }
    finally:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


# --- examples ---

@app.get("/api/samples")
async def api_samples():
    return {"samples": samples_mod.listing()}


@app.get("/api/samples/{name}.png")
async def api_sample_image(name: str):
    path = samples_mod.SAMPLES_DIR / f"{name}.png"
    if not path.exists():
        raise HTTPException(404, detail=f"sample {name} not found")
    return FileResponse(path, media_type="image/png")


@app.post("/api/scan-sample")
async def api_scan_sample(name: str = Form(...)):
    sample = samples_mod.by_name(name)
    if not sample:
        raise HTTPException(404, detail="sample not found")

    img_path = samples_mod.SAMPLES_DIR / f"{name}.png"
    img_bytes = img_path.read_bytes() if img_path.exists() else b""

    plate = PlateCandidate(
        text=sample["plate_text"].replace(" ", "").replace("-", "").upper(),
        confidence=0.94,
        region=f"us-{sample['state'].lower()}",
        source="sample",
    )

    # Draw a bounding box so the Detection overlay tab has something to show.
    overlay = None
    if img_bytes:
        try:
            img = Image.open(io.BytesIO(img_bytes)).convert("RGB").copy()
            draw = ImageDraw.Draw(img)
            W, H = img.size
            box = (30, 50, W - 30, H - 30)
            draw.rectangle(box, outline=(16, 185, 129), width=5)
            label = f"{plate.text}  94%"
            try:
                font = ImageFont.truetype("arial.ttf", 22)
            except OSError:
                font = ImageFont.load_default()
            tw = len(label) * 11 + 14
            draw.rectangle([box[0], box[1] - 26, box[0] + tw, box[1]], fill=(16, 185, 129))
            draw.text((box[0] + 7, box[1] - 26), label, fill="white", font=font)
            buf = io.BytesIO()
            img.save(buf, format="PNG")
            overlay = b64(buf.getvalue())
        except Exception:
            pass

    return {
        "success": True,
        "plate": plate.model_dump(),
        "vehicle": sample["vehicle"],
        "candidates": [plate.model_dump()],
        "timing_ms": {"ocr": 48.0, "vehicle_lookup": 142.0},
        "overlay_png_b64": overlay,
        "image_b64": b64(img_bytes) if img_bytes else None,
    }


# --- scan history ---

@app.get("/api/scans")
async def api_scans():
    scans = load_scans(SETTINGS.scans_file)
    return {"success": True, "scans": scans, "total": len(scans)}


@app.post("/api/scans")
async def api_save_scan(payload: dict):
    scans = load_scans(SETTINGS.scans_file)
    record = {
        "id": str(uuid.uuid4()),
        "plate_text": (payload.get("plate_text") or "").upper(),
        "confidence": float(payload.get("confidence") or 0),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "state": payload.get("state"),
        "vehicle": payload.get("vehicle"),
        "image_thumbnail": (payload.get("image_thumbnail") or "")[:2000] or None,
    }
    scans.insert(0, record)
    save_scans(SETTINGS.scans_file, scans)
    return {"success": True, "scan": record}


@app.delete("/api/scans/{scan_id}")
async def api_delete_scan(scan_id: str):
    scans = load_scans(SETTINGS.scans_file)
    kept = [s for s in scans if s.get("id") != scan_id]
    if len(kept) == len(scans):
        raise HTTPException(404, detail="scan not found")
    save_scans(SETTINGS.scans_file, kept)
    return {"success": True}


@app.delete("/api/scans")
async def api_clear_scans():
    save_scans(SETTINGS.scans_file, [])
    return {"success": True}


# --- analytics ---

@app.get("/api/analytics")
async def api_analytics():
    scans = load_scans(SETTINGS.scans_file)
    if not scans:
        return {"success": True, "empty": True}

    confs = [float(s.get("confidence") or 0) for s in scans]

    state_counts = Counter(s.get("state") for s in scans if s.get("state"))

    make_counts = Counter()
    make_model_counts = Counter()
    for s in scans:
        v = s.get("vehicle") or {}
        if v.get("make"):
            make_counts[v["make"]] += 1
        if v.get("make") and v.get("model"):
            make_model_counts[f"{v['make']} {v['model']}"] += 1

    buckets = {"0-30": 0, "30-50": 0, "50-70": 0, "70-85": 0, "85-95": 0, "95-100": 0}
    for c in confs:
        pct = c * 100
        if pct < 30:   buckets["0-30"] += 1
        elif pct < 50: buckets["30-50"] += 1
        elif pct < 70: buckets["50-70"] += 1
        elif pct < 85: buckets["70-85"] += 1
        elif pct < 95: buckets["85-95"] += 1
        else:          buckets["95-100"] += 1

    by_day: dict[str, int] = defaultdict(int)
    for s in scans:
        ts = s.get("timestamp")
        if ts:
            by_day[ts[:10]] += 1

    return {
        "success": True,
        "empty": False,
        "total": len(scans),
        "unique_plates": len({s.get("plate_text") for s in scans}),
        "avg_confidence_pct": round(sum(confs) / len(confs) * 100, 1) if confs else 0,
        "by_state": dict(state_counts.most_common(15)),
        "top_makes": dict(make_counts.most_common(10)),
        "top_make_model": dict(make_model_counts.most_common(10)),
        "confidence_buckets": buckets,
        "timeline": [{"day": d, "count": n} for d, n in sorted(by_day.items())],
        "last_scan": scans[0].get("timestamp"),
    }


# --- export ---

@app.get("/api/export/csv")
async def api_export_csv():
    scans = load_scans(SETTINGS.scans_file)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["timestamp", "plate", "confidence_pct", "state",
                "year", "make", "model", "vin"])
    for s in scans:
        v = s.get("vehicle") or {}
        w.writerow([
            s.get("timestamp") or "",
            s.get("plate_text") or "",
            round(float(s.get("confidence") or 0) * 100, 1),
            s.get("state") or "",
            v.get("year") or "",
            v.get("make") or "",
            v.get("model") or "",
            v.get("vin") or "",
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="autolens_scans.csv"'},
    )


@app.get("/api/export/json")
async def api_export_json():
    scans = load_scans(SETTINGS.scans_file)
    return Response(
        content=json.dumps(scans, indent=2, default=str),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="autolens_scans.json"'},
    )
