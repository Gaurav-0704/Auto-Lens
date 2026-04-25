# Owner: Navatej Reddy Muddam
"""Vehicle info lookup chain.

    1. CarsXE plate -> VIN              (CARSXE_KEY required)
    2. NHTSA vPIC decode by VIN         (free, US government)
    3. NHTSA recalls by year/make/model (free)
    4. Mock                             (demo data when nothing's wired)

Plate-to-VIN is the only paid step. Without CarsXE we fall back to mock
data and clearly mark it (VehicleInfo.source == "mock") so the UI can
show a "demo data" pill.
"""
from __future__ import annotations

import logging
from typing import List, Optional

from models import Recall, VehicleInfo

log = logging.getLogger("autolens.vehicle")


def _to_int(v) -> Optional[int]:
    try:
        return int(str(v).strip()) if v not in (None, "", "Not Applicable") else None
    except (TypeError, ValueError):
        return None


def _to_float(v) -> Optional[float]:
    try:
        return float(str(v).strip()) if v not in (None, "", "Not Applicable") else None
    except (TypeError, ValueError):
        return None


def _clean(v) -> Optional[str]:
    if v is None:
        return None
    s = str(v).strip()
    if s in ("", "Not Applicable", "N/A"):
        return None
    return s


# --- CarsXE: plate -> VIN ---

async def _plate_to_vin_carsxe(plate: str, state: str, key: str) -> Optional[str]:
    """https://api.carsxe.com/platedecoder?... returns JSON with a `vin` field."""
    import httpx

    params = {"key": key, "plate": plate, "state": state, "format": "json"}
    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get("https://api.carsxe.com/platedecoder", params=params)
        r.raise_for_status()
        data = r.json()
    return _clean(data.get("vin"))


# --- NHTSA vPIC: VIN -> specs ---

async def _decode_vin_nhtsa(vin: str) -> dict:
    """NHTSA Vehicle Product Information Catalog — free, no key, canonical."""
    import httpx

    async with httpx.AsyncClient(timeout=15.0) as client:
        r = await client.get(
            f"https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/{vin}",
            params={"format": "json"},
        )
        r.raise_for_status()
        payload = r.json()
    results = payload.get("Results") or []
    return results[0] if results else {}


async def _recalls_nhtsa(make: str, model: str, year: int) -> List[Recall]:
    """NHTSA recalls API — free, returns list of manufacturer recalls."""
    import httpx

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://api.nhtsa.gov/recalls/recallsByVehicle",
                params={"make": make, "model": model, "modelYear": year},
            )
            r.raise_for_status()
            payload = r.json()
    except Exception as e:  # noqa: BLE001
        log.warning("NHTSA recalls lookup failed: %s", e)
        return []

    out: List[Recall] = []
    for rec in payload.get("results", []) or []:
        out.append(
            Recall(
                campaign_number=_clean(rec.get("NHTSACampaignNumber")),
                component=_clean(rec.get("Component")),
                summary=_clean(rec.get("Summary")),
                consequence=_clean(rec.get("Consequence")),
                remedy=_clean(rec.get("Remedy")),
                report_date=_clean(rec.get("ReportReceivedDate")),
            )
        )
    return out


def _build_from_vpic(plate: str, state: Optional[str], vin: str, vpic: dict) -> VehicleInfo:
    year = _to_int(vpic.get("ModelYear"))
    make = _clean(vpic.get("Make"))
    model = _clean(vpic.get("Model"))
    return VehicleInfo(
        plate=plate,
        state=state,
        vin=vin,
        year=year,
        make=make,
        model=model,
        trim=_clean(vpic.get("Trim")),
        body_class=_clean(vpic.get("BodyClass")),
        vehicle_type=_clean(vpic.get("VehicleType")),
        engine=_clean(vpic.get("EngineModel")) or _clean(vpic.get("EngineConfiguration")),
        engine_cylinders=_to_int(vpic.get("EngineCylinders")),
        displacement_l=_to_float(vpic.get("DisplacementL")),
        transmission=_clean(vpic.get("TransmissionStyle")),
        drive_type=_clean(vpic.get("DriveType")),
        fuel_type=_clean(vpic.get("FuelTypePrimary")),
        color=None,  # vPIC doesn't have color; CarsXE does
        doors=_to_int(vpic.get("Doors")),
        gvwr=_clean(vpic.get("GVWR")),
        plant_country=_clean(vpic.get("PlantCountry")),
        plant_city=_clean(vpic.get("PlantCity")),
        source="nhtsa_vpic",
    )


# --- mock fallback ---

_MOCK_SAMPLES = [
    {
        "year": 2021, "make": "Toyota", "model": "Camry", "trim": "SE",
        "body_class": "Sedan/Saloon", "engine": "2.5L I4", "engine_cylinders": 4,
        "displacement_l": 2.5, "transmission": "Automatic", "drive_type": "FWD",
        "fuel_type": "Gasoline", "color": "Silver", "doors": 4,
        "plant_country": "UNITED STATES (USA)", "plant_city": "Georgetown",
    },
    {
        "year": 2019, "make": "Ford", "model": "F-150", "trim": "XLT",
        "body_class": "Pickup", "engine": "3.5L V6 EcoBoost", "engine_cylinders": 6,
        "displacement_l": 3.5, "transmission": "Automatic", "drive_type": "4WD",
        "fuel_type": "Gasoline", "color": "Blue", "doors": 4,
        "plant_country": "UNITED STATES (USA)", "plant_city": "Dearborn",
    },
    {
        "year": 2022, "make": "Tesla", "model": "Model 3", "trim": "Long Range",
        "body_class": "Sedan/Saloon", "engine": "Dual Motor AWD",
        "transmission": "Direct Drive", "drive_type": "AWD",
        "fuel_type": "Electric", "color": "Pearl White", "doors": 4,
        "plant_country": "UNITED STATES (USA)", "plant_city": "Fremont",
    },
    {
        "year": 2020, "make": "Honda", "model": "Civic", "trim": "Sport",
        "body_class": "Sedan/Saloon", "engine": "2.0L I4", "engine_cylinders": 4,
        "displacement_l": 2.0, "transmission": "CVT", "drive_type": "FWD",
        "fuel_type": "Gasoline", "color": "Red", "doors": 4,
        "plant_country": "UNITED STATES (USA)", "plant_city": "Greensburg",
    },
]


def _mock_vehicle(plate: str, state: Optional[str]) -> VehicleInfo:
    import hashlib

    idx = int(hashlib.md5(plate.encode("utf-8")).hexdigest(), 16) % len(_MOCK_SAMPLES)
    sample = _MOCK_SAMPLES[idx]
    fake_vin = "MOCK" + hashlib.sha1(plate.encode()).hexdigest().upper()[:13]
    return VehicleInfo(
        plate=plate,
        state=state or "CA",
        vin=fake_vin,
        **sample,
        recalls=[
            Recall(
                campaign_number="MOCK-2023-001",
                component="Demo Component",
                summary="Example recall entry so the UI renders a recall section in mock mode.",
                consequence="None — this record is synthetic.",
                remedy="Add a real API key to get live recall data.",
                report_date="2023-06-15",
            )
        ],
        registration_status="Active (mock)",
        source="mock",
    )


# --- driver ---

async def lookup_vehicle(plate: str, state: Optional[str], settings) -> VehicleInfo:
    """Resolve a plate to a VehicleInfo through the provider chain."""
    plate = plate.upper().replace(" ", "").replace("-", "")
    vin: Optional[str] = None

    # Step 1: plate -> VIN. Only CarsXE can do this for US plates.
    if settings.carsxe_key and state:
        try:
            vin = await _plate_to_vin_carsxe(plate, state, settings.carsxe_key)
        except Exception as e:  # noqa: BLE001
            log.warning("CarsXE plate->VIN failed: %s", e)

    # Step 2: VIN -> specs via NHTSA (free). Step 3: recalls.
    if vin:
        try:
            vpic = await _decode_vin_nhtsa(vin)
            info = _build_from_vpic(plate, state, vin, vpic)
            if info.make and info.model and info.year:
                info.recalls = await _recalls_nhtsa(info.make, info.model, info.year)
            return info
        except Exception as e:  # noqa: BLE001
            log.warning("vPIC decode failed: %s", e)

    # Nothing real worked. Either show mock data or admit defeat.
    if settings.use_mock_fallback:
        return _mock_vehicle(plate, state)
    return VehicleInfo(plate=plate, state=state, source="unavailable")
