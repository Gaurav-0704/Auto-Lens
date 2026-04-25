"""
PlateScanner Backend API
FastAPI server for number plate detection using YOLOv8 + EasyOCR
"""

import base64
import io
import os
import json
import uuid
from datetime import datetime
from typing import List, Optional

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import easyocr
from pydantic import BaseModel
from ultralytics import YOLO

# Initialize EasyOCR reader (English)
print("Loading EasyOCR model...")
ocr_reader = easyocr.Reader(['en'], gpu=False)
print("EasyOCR loaded successfully!")

# Storage file for scanned plates
SCANS_FILE = os.path.join(os.path.dirname(__file__), "scans.json")

def load_scans():
    """Load saved scans from file"""
    if os.path.exists(SCANS_FILE):
        with open(SCANS_FILE, 'r') as f:
            return json.load(f)
    return []

def save_scans(scans):
    """Save scans to file"""
    with open(SCANS_FILE, 'w') as f:
        json.dump(scans, f, indent=2)

# Initialize FastAPI app
app = FastAPI(
    title="PlateScanner API",
    description="AI-powered number plate detection and OCR",
    version="1.0.0"
)

# CORS middleware for React Native
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Load models on startup - Use ONNX for cross-platform compatibility
MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "best.onnx")
print(f"Loading YOLO ONNX model from: {MODEL_PATH}")

model = YOLO(MODEL_PATH)
print(f"Model loaded successfully!")

print("OCR ready with EasyOCR")

# Pydantic models
class DetectionRequest(BaseModel):
    image: str  # Base64 encoded image

class BoundingBox(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int

class PlateDetection(BaseModel):
    text: str
    confidence: float
    bbox: BoundingBox

class DetectionResponse(BaseModel):
    success: bool
    plates: List[PlateDetection]
    message: Optional[str] = None
    processing_time_ms: float

# Storage models
class SaveScanRequest(BaseModel):
    plate_text: str
    confidence: float
    image_thumbnail: Optional[str] = None  # Base64 thumbnail (optional)
    location: Optional[str] = None

class ScanRecord(BaseModel):
    id: str
    plate_text: str
    confidence: float
    timestamp: str
    location: Optional[str] = None
    image_thumbnail: Optional[str] = None

class ScansResponse(BaseModel):
    success: bool
    scans: List[ScanRecord]
    total: int


def decode_base64_image(base64_string: str) -> np.ndarray:
    """Decode base64 string to OpenCV image"""
    try:
        # Remove data URL prefix if present
        if "," in base64_string:
            base64_string = base64_string.split(",")[1]
        
        image_bytes = base64.b64decode(base64_string)
        nparr = np.frombuffer(image_bytes, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        
        if image is None:
            raise ValueError("Failed to decode image")
        
        return image
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")


def perform_ocr(image: np.ndarray) -> str:
    """Perform OCR on cropped plate image using EasyOCR"""
    try:
        # Resize for better OCR accuracy
        height, width = image.shape[:2]
        if width < 100:
            scale = 3
            image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        
        # Use EasyOCR
        results = ocr_reader.readtext(image, detail=0, paragraph=True)
        
        if results:
            # Join all detected text
            text = ' '.join(results)
            # Clean up: remove spaces and special chars, keep only alphanumeric
            text = ''.join(c for c in text if c.isalnum())
            return text.upper()
        return ""
    except Exception as e:
        print(f"OCR Error: {e}")
        return ""


@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "status": "online",
        "service": "PlateScanner API",
        "version": "1.0.0",
        "model": "YOLOv12 + PaddleOCR"
    }


@app.post("/detect", response_model=DetectionResponse)
async def detect_plates(request: DetectionRequest):
    """
    Detect number plates in an image
    
    - Accepts base64 encoded image
    - Returns detected plates with OCR text and confidence
    """
    start_time = datetime.now()
    
    try:
        # Decode image
        image = decode_base64_image(request.image)
        original_height, original_width = image.shape[:2]
        
        # Don't resize - let YOLO handle it with imgsz parameter
        print(f"Processing image: {original_width}x{original_height}")
        
        # Run YOLO detection - let it handle sizing
        results = model(image, verbose=True, conf=0.05, imgsz=640)
        
        plates_detected = []
        
        print(f"Results: {len(results) if results else 0}")
        
        if results and len(results) > 0:
            result = results[0]
            print(f"Boxes found: {len(result.boxes) if result.boxes is not None else 0}")
            
            if result.boxes is not None and len(result.boxes) > 0:
                boxes = result.boxes.xyxy.cpu().numpy().astype(int)
                confidences = result.boxes.conf.cpu().numpy()
                class_ids = result.boxes.cls.cpu().numpy().astype(int)
                
                print(f"Detected {len(boxes)} objects with confidence: {confidences}")
                
                for box, conf, cls_id in zip(boxes, confidences, class_ids):
                    x1, y1, x2, y2 = box
                    label = model.names[cls_id].lower()
                    
                    # Accept ALL detections (model is trained specifically for plates)
                    if True:  # Accept all detections
                        # Crop the plate region from original image (boxes are already scaled)
                        cropped_plate = image[y1:y2, x1:x2]
                        
                        if cropped_plate.size > 0:
                            # Perform OCR
                            plate_text = perform_ocr(cropped_plate)
                            
                            # Clean up plate text
                            plate_text = plate_text.strip().upper()
                            
                            # Boxes are already in original image coordinates
                            plates_detected.append(PlateDetection(
                                text=plate_text if plate_text else "Unable to read",
                                confidence=float(conf),
                                bbox=BoundingBox(
                                    x1=int(x1),
                                    y1=int(y1),
                                    x2=int(x2),
                                    y2=int(y2)
                                )
                            ))
        
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        
        return DetectionResponse(
            success=len(plates_detected) > 0,
            plates=plates_detected,
            message=f"Detected {len(plates_detected)} plate(s)" if plates_detected else "No plates detected",
            processing_time_ms=round(processing_time, 2)
        )
        
    except HTTPException:
        raise
    except Exception as e:
        processing_time = (datetime.now() - start_time).total_seconds() * 1000
        return DetectionResponse(
            success=False,
            plates=[],
            message=f"Detection error: {str(e)}",
            processing_time_ms=round(processing_time, 2)
        )


@app.post("/detect-batch")
async def detect_batch(images: List[str]):
    """Detect plates in multiple images"""
    results = []
    for image_base64 in images:
        result = await detect_plates(DetectionRequest(image=image_base64))
        results.append(result)
    return {"results": results}


# ============== STORAGE ENDPOINTS ==============

@app.post("/scans/save")
async def save_scan(request: SaveScanRequest):
    """Save a scanned plate to storage"""
    try:
        scans = load_scans()
        
        new_scan = {
            "id": str(uuid.uuid4()),
            "plate_text": request.plate_text.upper(),
            "confidence": request.confidence,
            "timestamp": datetime.now().isoformat(),
            "location": request.location,
            "image_thumbnail": request.image_thumbnail
        }
        
        scans.insert(0, new_scan)  # Add to beginning (most recent first)
        save_scans(scans)
        
        return {
            "success": True,
            "message": "Scan saved successfully",
            "scan": new_scan
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save scan: {str(e)}")


@app.get("/scans", response_model=ScansResponse)
async def get_scans(limit: int = 50, offset: int = 0):
    """Get all saved scans with pagination"""
    try:
        scans = load_scans()
        total = len(scans)
        
        # Apply pagination
        paginated = scans[offset:offset + limit]
        
        return ScansResponse(
            success=True,
            scans=paginated,
            total=total
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get scans: {str(e)}")


@app.get("/scans/{scan_id}")
async def get_scan(scan_id: str):
    """Get a specific scan by ID"""
    try:
        scans = load_scans()
        for scan in scans:
            if scan["id"] == scan_id:
                return {"success": True, "scan": scan}
        raise HTTPException(status_code=404, detail="Scan not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get scan: {str(e)}")


@app.delete("/scans/{scan_id}")
async def delete_scan(scan_id: str):
    """Delete a scan by ID"""
    try:
        scans = load_scans()
        original_count = len(scans)
        scans = [s for s in scans if s["id"] != scan_id]
        
        if len(scans) == original_count:
            raise HTTPException(status_code=404, detail="Scan not found")
        
        save_scans(scans)
        return {"success": True, "message": "Scan deleted"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete scan: {str(e)}")


@app.delete("/scans")
async def clear_all_scans():
    """Delete all saved scans"""
    try:
        save_scans([])
        return {"success": True, "message": "All scans cleared"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to clear scans: {str(e)}")


@app.get("/scans/search/{plate_text}")
async def search_scans(plate_text: str):
    """Search scans by plate text"""
    try:
        scans = load_scans()
        matches = [s for s in scans if plate_text.upper() in s["plate_text"].upper()]
        return {
            "success": True,
            "scans": matches,
            "total": len(matches)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

