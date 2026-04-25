# Owner: Navatej Reddy Muddam
"""AutoLens standalone backend.

The mobile app talks to this. The web demo uses autolens/app.py instead
(same routes plus static-file mounts). Keep them in sync when changing
contracts.

Routes:
    GET  /              health
    POST /lookup        image or plate -> plate + vehicle
    POST /scans/save    add to history
    GET  /scans         list history
    GET  /scans/{id}    one scan
    DEL  /scans/{id}    delete one
    DEL  /scans         clear all
    GET  /scans/search/{text}
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime
from typing import List

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings, summary
from models import (
    HealthResponse,
    LookupRequest,
    LookupResponse,
    SaveScanRequest,
    ScanRecord,
    ScansResponse,
)
from providers.plate_ocr import read_plate
from providers.vehicle_info import lookup_vehicle
from storage import load_scans, save_scans

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-7s %(name)s  %(message)s",
)
log = logging.getLogger("autolens")

settings = get_settings()
log.info("\n%s", summary(settings))

app = FastAPI(
    title="AutoLens API",
    description=(
        "US license plate OCR + vehicle details. Owner PII is excluded "
        "by design — see DPPA, 18 U.S.C. §2721."
    ),
    version="2.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- health ---

@app.get("/", response_model=HealthResponse)
async def health() -> HealthResponse:
    from pathlib import Path as _P
    providers = {
        "plate_recognizer": bool(settings.plate_recognizer_token),
        "local_yolo": _P(settings.yolo_model_path).exists(),
        "carsxe": bool(settings.carsxe_key),
        "nhtsa_vpic": True,  # always available, free
        "mock_fallback": settings.use_mock_fallback,
    }
    return HealthResponse(providers=providers)


# --- lookup ---

@app.post("/lookup", response_model=LookupResponse)
async def lookup(req: LookupRequest) -> LookupResponse:
    start = datetime.utcnow()

    if not req.image and not req.plate:
        raise HTTPException(status_code=400, detail="Provide either 'image' or 'plate'.")

    candidates = []
    if req.plate:
        from models import PlateCandidate
        candidates = [PlateCandidate(text=req.plate.upper(), confidence=1.0, source="user")]
    else:
        # Size guard
        if req.image and len(req.image) > settings.max_image_mb * 1024 * 1024 * 1.4:
            raise HTTPException(status_code=413, detail="Image too large")
        try:
            candidates = await read_plate(req.image, settings)
        except Exception as e:  # noqa: BLE001
            log.exception("Plate OCR pipeline failed")
            raise HTTPException(status_code=500, detail=f"OCR failed: {e}")

    if not candidates:
        dt = (datetime.utcnow() - start).total_seconds() * 1000
        return LookupResponse(
            success=False,
            candidates=[],
            message="No plates found in image.",
            processing_time_ms=round(dt, 2),
        )

    # Best candidate = highest confidence
    best = max(candidates, key=lambda c: c.confidence)

    # Vehicle lookup
    try:
        vehicle = await lookup_vehicle(best.text, req.state or best.region, settings)
    except Exception as e:  # noqa: BLE001
        log.exception("Vehicle lookup failed")
        vehicle = None

    dt = (datetime.utcnow() - start).total_seconds() * 1000
    return LookupResponse(
        success=True,
        plate=best,
        candidates=candidates,
        vehicle=vehicle,
        processing_time_ms=round(dt, 2),
    )


# --- history ---

@app.post("/scans/save")
async def save_scan(req: SaveScanRequest):
    scans = load_scans(settings.scans_file)
    record = {
        "id": str(uuid.uuid4()),
        "plate_text": req.plate_text.upper(),
        "confidence": req.confidence,
        "timestamp": datetime.utcnow().isoformat(),
        "state": req.state,
        "vehicle": req.vehicle.model_dump() if req.vehicle else None,
        "location": req.location,
        "image_thumbnail": req.image_thumbnail,
    }
    scans.insert(0, record)
    save_scans(settings.scans_file, scans)
    return {"success": True, "scan": record}


@app.get("/scans", response_model=ScansResponse)
async def get_scans(limit: int = 50, offset: int = 0):
    scans = load_scans(settings.scans_file)
    page = scans[offset : offset + limit]
    return ScansResponse(
        success=True,
        scans=[ScanRecord(**s) for s in page],
        total=len(scans),
    )


@app.get("/scans/search/{plate_text}")
async def search_scans(plate_text: str):
    scans = load_scans(settings.scans_file)
    needle = plate_text.upper()
    matches = [s for s in scans if needle in s.get("plate_text", "").upper()]
    return {
        "success": True,
        "scans": [ScanRecord(**m) for m in matches],
        "total": len(matches),
    }


@app.get("/scans/{scan_id}")
async def get_scan(scan_id: str):
    scans = load_scans(settings.scans_file)
    for s in scans:
        if s.get("id") == scan_id:
            return {"success": True, "scan": ScanRecord(**s)}
    raise HTTPException(status_code=404, detail="Scan not found")


@app.delete("/scans/{scan_id}")
async def delete_scan(scan_id: str):
    scans = load_scans(settings.scans_file)
    kept = [s for s in scans if s.get("id") != scan_id]
    if len(kept) == len(scans):
        raise HTTPException(status_code=404, detail="Scan not found")
    save_scans(settings.scans_file, kept)
    return {"success": True}


@app.delete("/scans")
async def clear_all_scans():
    save_scans(settings.scans_file, [])
    return {"success": True}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host=settings.host,
        port=settings.port,
        reload=False,
    )
