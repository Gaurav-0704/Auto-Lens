# Owner: Navatej Reddy Muddam
"""Pydantic request and response schemas. The mobile app mirrors these in
   src/types/index.ts (kept in sync by hand — annoying but easy to spot
   when it drifts)."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


# --- plate OCR ---

class BoundingBox(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int


class PlateCandidate(BaseModel):
    """One plate read from one image. There can be more than one per image."""
    text: str
    confidence: float = Field(ge=0.0, le=1.0)
    region: Optional[str] = None       # ISO state/country code if the provider gives one
    bbox: Optional[BoundingBox] = None
    source: str = "mock"               # which provider produced this


# --- vehicle info ---

class Recall(BaseModel):
    campaign_number: Optional[str] = None
    component: Optional[str] = None
    summary: Optional[str] = None
    consequence: Optional[str] = None
    remedy: Optional[str] = None
    report_date: Optional[str] = None


class VehicleInfo(BaseModel):
    plate: str
    state: Optional[str] = None
    vin: Optional[str] = None
    year: Optional[int] = None
    make: Optional[str] = None
    model: Optional[str] = None
    trim: Optional[str] = None
    body_class: Optional[str] = None
    vehicle_type: Optional[str] = None
    engine: Optional[str] = None
    engine_cylinders: Optional[int] = None
    displacement_l: Optional[float] = None
    transmission: Optional[str] = None
    drive_type: Optional[str] = None
    fuel_type: Optional[str] = None
    color: Optional[str] = None
    doors: Optional[int] = None
    gvwr: Optional[str] = None
    plant_country: Optional[str] = None
    plant_city: Optional[str] = None

    recalls: List[Recall] = []
    registration_status: Optional[str] = None
    title_brands: List[str] = []

    source: str = "mock"
    disclaimer: str = (
        "Vehicle details come from public or commercial registries. Owner "
        "information is not retrieved or shown — that data is protected "
        "under the Driver's Privacy Protection Act (18 U.S.C. §2721)."
    )


# --- /lookup endpoint ---

class LookupRequest(BaseModel):
    image: Optional[str] = None        # base64-encoded
    plate: Optional[str] = None        # if the client already has the text
    state: Optional[str] = None        # two-letter US state code


class LookupResponse(BaseModel):
    success: bool
    plate: Optional[PlateCandidate] = None
    candidates: List[PlateCandidate] = []
    vehicle: Optional[VehicleInfo] = None
    message: Optional[str] = None
    processing_time_ms: float = 0.0


# --- scan history ---

class SaveScanRequest(BaseModel):
    plate_text: str
    confidence: float
    state: Optional[str] = None
    vehicle: Optional[VehicleInfo] = None
    image_thumbnail: Optional[str] = None
    location: Optional[str] = None


class ScanRecord(BaseModel):
    id: str
    plate_text: str
    confidence: float
    timestamp: str
    state: Optional[str] = None
    vehicle: Optional[VehicleInfo] = None
    location: Optional[str] = None
    image_thumbnail: Optional[str] = None


class ScansResponse(BaseModel):
    success: bool
    scans: List[ScanRecord]
    total: int


class HealthResponse(BaseModel):
    status: str = "online"
    service: str = "AutoLens API"
    version: str = "2.0.0"
    providers: dict = {}
