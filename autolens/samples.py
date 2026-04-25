# Owner: Gaurav Singh Thakur
# Contributors: Sai Pranay Gundu (gallery layout review)
"""Sample plate images + vehicle data for the Examples tab.

Images are rendered with PIL on first launch into webapp/samples/.
The vehicle payloads are hard-coded so the Examples tab works offline.
To add a sample, append to SAMPLES and delete webapp/samples/ to force
a re-render.
"""
from __future__ import annotations

import io
from pathlib import Path
from typing import Optional

ROOT = Path(__file__).resolve().parent.parent
SAMPLES_DIR = ROOT / "webapp" / "samples"


DISCLAIMER = (
    "Vehicle details sourced from public/commercial registries. Personal "
    "owner information is not available and is protected under the Driver's "
    "Privacy Protection Act (18 U.S.C. §2721)."
)


# One entry per example tile. `vehicle` is returned as-is by /api/scan-sample.
SAMPLES: list[dict] = [
    {
        "name": "ca_tesla",
        "state": "CA",
        "plate_text": "5ABC123",
        "label": "California \u00b7 Tesla Model 3",
        "theme": {"state_name": "CALIFORNIA", "state_color": "#B0261E"},
        "vehicle": {
            "plate": "5ABC123", "state": "CA",
            "vin": "5YJ3E1EA9LF712345",
            "year": 2020, "make": "Tesla", "model": "Model 3",
            "trim": "Long Range AWD",
            "body_class": "Sedan/Saloon", "vehicle_type": "PASSENGER CAR",
            "engine": "Dual Motor All-Wheel Drive", "engine_cylinders": 0,
            "displacement_l": None,
            "transmission": "Direct Drive (single speed)", "drive_type": "AWD",
            "fuel_type": "Electric", "color": "Pearl White Multi-Coat",
            "doors": 4, "gvwr": "Class 1C: 4,001 - 5,000 lb",
            "plant_country": "UNITED STATES (USA)", "plant_city": "Fremont",
            "recalls": [
                {
                    "campaign_number": "21V-557", "component": "SUSPENSION",
                    "summary": "Front suspension fore links may detach under certain conditions.",
                    "consequence": "Detachment can cause loss of steering control.",
                    "remedy": "Tesla inspects and replaces affected links at no charge.",
                    "report_date": "2021-07-16",
                },
            ],
            "registration_status": "Active",
            "title_brands": [],
            "source": "sample",
            "disclaimer": DISCLAIMER,
        },
    },
    {
        "name": "tx_ford_f150",
        "state": "TX",
        "plate_text": "TX F150",
        "label": "Texas \u00b7 Ford F-150 XLT",
        "theme": {"state_name": "TEXAS", "state_color": "#002868"},
        "vehicle": {
            "plate": "TXF150", "state": "TX",
            "vin": "1FTFW1E50MFB12345",
            "year": 2021, "make": "Ford", "model": "F-150", "trim": "XLT SuperCrew",
            "body_class": "Pickup", "vehicle_type": "TRUCK",
            "engine": "3.5L V6 EcoBoost Twin-Turbo", "engine_cylinders": 6,
            "displacement_l": 3.5,
            "transmission": "10-Speed Automatic", "drive_type": "4WD",
            "fuel_type": "Gasoline", "color": "Atlas Blue",
            "doors": 4, "gvwr": "Class 2E: 6,001 - 7,000 lb",
            "plant_country": "UNITED STATES (USA)", "plant_city": "Dearborn",
            "recalls": [],
            "registration_status": "Active",
            "title_brands": [],
            "source": "sample",
            "disclaimer": DISCLAIMER,
        },
    },
    {
        "name": "ny_camry",
        "state": "NY",
        "plate_text": "NY 7QK9",
        "label": "New York \u00b7 Toyota Camry SE",
        "theme": {"state_name": "NEW YORK", "state_color": "#002D62"},
        "vehicle": {
            "plate": "NY7QK9", "state": "NY",
            "vin": "4T1G11AK1MU123456",
            "year": 2021, "make": "Toyota", "model": "Camry", "trim": "SE",
            "body_class": "Sedan/Saloon", "vehicle_type": "PASSENGER CAR",
            "engine": "2.5L Dynamic Force I4", "engine_cylinders": 4,
            "displacement_l": 2.5,
            "transmission": "8-Speed Automatic", "drive_type": "FWD",
            "fuel_type": "Gasoline", "color": "Celestial Silver Metallic",
            "doors": 4, "gvwr": "Class 1C: 4,001 - 5,000 lb",
            "plant_country": "UNITED STATES (USA)", "plant_city": "Georgetown",
            "recalls": [],
            "registration_status": "Active",
            "title_brands": [],
            "source": "sample",
            "disclaimer": DISCLAIMER,
        },
    },
    {
        "name": "fl_civic",
        "state": "FL",
        "plate_text": "FLA-42X",
        "label": "Florida \u00b7 Honda Civic Sport",
        "theme": {"state_name": "FLORIDA", "state_color": "#008752"},
        "vehicle": {
            "plate": "FLA42X", "state": "FL",
            "vin": "2HGFC2F69LH123456",
            "year": 2020, "make": "Honda", "model": "Civic", "trim": "Sport",
            "body_class": "Sedan/Saloon", "vehicle_type": "PASSENGER CAR",
            "engine": "2.0L I4 DOHC i-VTEC", "engine_cylinders": 4,
            "displacement_l": 2.0,
            "transmission": "CVT", "drive_type": "FWD",
            "fuel_type": "Gasoline", "color": "Rallye Red",
            "doors": 4, "gvwr": "Class 1B: 3,001 - 4,000 lb",
            "plant_country": "UNITED STATES (USA)", "plant_city": "Greensburg",
            "recalls": [],
            "registration_status": "Active",
            "title_brands": [],
            "source": "sample",
            "disclaimer": DISCLAIMER,
        },
    },
    {
        "name": "wa_subaru",
        "state": "WA",
        "plate_text": "WA-SUB1",
        "label": "Washington \u00b7 Subaru Outback",
        "theme": {"state_name": "WASHINGTON", "state_color": "#366738"},
        "vehicle": {
            "plate": "WASUB1", "state": "WA",
            "vin": "4S4BTAAC9L3123456",
            "year": 2020, "make": "Subaru", "model": "Outback", "trim": "Premium",
            "body_class": "Wagon", "vehicle_type": "PASSENGER CAR",
            "engine": "2.5L Boxer H4", "engine_cylinders": 4,
            "displacement_l": 2.5,
            "transmission": "Lineartronic CVT", "drive_type": "AWD",
            "fuel_type": "Gasoline", "color": "Autumn Green Metallic",
            "doors": 4, "gvwr": "Class 1C: 4,001 - 5,000 lb",
            "plant_country": "UNITED STATES (USA)", "plant_city": "Lafayette",
            "recalls": [],
            "registration_status": "Active",
            "title_brands": [],
            "source": "sample",
            "disclaimer": DISCLAIMER,
        },
    },
    {
        "name": "nv_jeep",
        "state": "NV",
        "plate_text": "456-JKL",
        "label": "Nevada \u00b7 Jeep Wrangler Sport",
        "theme": {"state_name": "NEVADA", "state_color": "#1A5490"},
        "vehicle": {
            "plate": "456JKL", "state": "NV",
            "vin": "1C4HJXDG5JW123456",
            "year": 2018, "make": "Jeep", "model": "Wrangler",
            "trim": "Sport Unlimited",
            "body_class": "Sport Utility Vehicle (SUV)",
            "vehicle_type": "MULTIPURPOSE PASSENGER VEHICLE (MPV)",
            "engine": "3.6L Pentastar V6", "engine_cylinders": 6,
            "displacement_l": 3.6,
            "transmission": "6-Speed Manual", "drive_type": "4WD (Part-Time)",
            "fuel_type": "Gasoline", "color": "Gobi",
            "doors": 4, "gvwr": "Class 1E: 5,001 - 6,000 lb",
            "plant_country": "UNITED STATES (USA)", "plant_city": "Toledo",
            "recalls": [
                {
                    "campaign_number": "18V-530", "component": "POWER TRAIN: CLUTCH",
                    "summary": "Clutch pressure plate may overheat during off-road use.",
                    "consequence": "A fractured plate can cause fire and loss of drive.",
                    "remedy": "FCA replaces the clutch assembly at no charge.",
                    "report_date": "2018-08-03",
                },
            ],
            "registration_status": "Active",
            "title_brands": [],
            "source": "sample",
            "disclaimer": DISCLAIMER,
        },
    },
]


def _pick_font(size: int):
    """Return a TrueType font at `size` if we can find one, else PIL's default."""
    from PIL import ImageFont

    candidates = [
        "arial.ttf", "Arial.ttf",
        "DejaVuSans-Bold.ttf", "DejaVuSans.ttf",
        "LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def _text_width(draw, text: str, font) -> tuple[int, int]:
    """Pillow dropped textsize() in 10.0. Use textbbox where available."""
    try:
        left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
        return right - left, bottom - top
    except AttributeError:
        # Very old Pillow fallback
        return len(text) * 14, 20


def render_plate(sample: dict) -> bytes:
    """Render one sample as a 600x300 PNG roughly the proportions of a US plate."""
    from PIL import Image, ImageDraw

    W, H = 600, 300
    img = Image.new("RGB", (W, H), (18, 20, 28))
    draw = ImageDraw.Draw(img)

    # Cheap "bumper" gradient behind the plate
    for i in range(H):
        shade = 18 + int(i / H * 18)
        draw.line([(0, i), (W, i)], fill=(shade, shade + 2, shade + 6))

    # Plate body
    draw.rounded_rectangle(
        [30, 50, W - 30, H - 30],
        radius=18,
        fill=(254, 252, 232),
        outline=(15, 23, 42),
        width=5,
    )

    # State banner
    state_font = _pick_font(28)
    state_name = sample["theme"]["state_name"]
    state_color = sample["theme"]["state_color"]
    tw, _ = _text_width(draw, state_name, state_font)
    draw.text(((W - tw) / 2, 60), state_name, fill=state_color, font=state_font)

    # Plate number
    plate_font = _pick_font(96)
    plate_text = sample["plate_text"]
    tw, th = _text_width(draw, plate_text, plate_font)
    draw.text(
        ((W - tw) / 2, (H - th) / 2 + 10),
        plate_text,
        fill=(17, 24, 39),
        font=plate_font,
    )

    # Footer slogan
    slogan_font = _pick_font(16)
    slogan = "AutoLens \u00b7 demo plate"
    tw, _ = _text_width(draw, slogan, slogan_font)
    draw.text(((W - tw) / 2, H - 48), slogan, fill=(107, 114, 128), font=slogan_font)

    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def ensure_rendered() -> None:
    """Write missing sample PNGs to disk. Safe to call every launch."""
    SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
    for s in SAMPLES:
        path = SAMPLES_DIR / f"{s['name']}.png"
        if not path.exists() or path.stat().st_size < 1000:
            path.write_bytes(render_plate(s))
            print(f"[autolens] generated {path.name}")


def by_name(name: str) -> Optional[dict]:
    return next((s for s in SAMPLES if s["name"] == name), None)


def listing() -> list[dict]:
    """Gallery metadata (no vehicle payload — saves bandwidth)."""
    return [
        {
            "name": s["name"],
            "state": s["state"],
            "plate_text": s["plate_text"],
            "label": s["label"],
            "theme": s["theme"],
            "image_url": f"/api/samples/{s['name']}.png",
        }
        for s in SAMPLES
    ]
