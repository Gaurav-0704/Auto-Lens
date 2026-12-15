# AutoLens — AI License Plate Recognition for US Vehicles

**Course:** AI & Deep Learning (Final Project)
**Authors:** Gaurav Singh Thakur, Navatej Reddy Muddam, Sai Pranay Gundu
**Date:** April 2026

---

## 1. Problem statement

Given an image of a US vehicle, automatically extract the license-plate text
and retrieve the corresponding public vehicle profile (make, model, year,
VIN-decoded specs, active manufacturer recalls). The system should run
end-to-end on a mobile device with a real backend, and must handle real-world
conditions — motion blur, glare, partial occlusion, varying angles, US
state-specific plate designs.

**Out of scope (by design):** owner name, address, or any PII. These are
protected under the Driver's Privacy Protection Act (18 U.S.C. §2721); DMV
owner records are legally off-limits to consumer applications. Our deliverable
therefore stops at the vehicle, not the person.

## 2. System architecture

```
┌────────────────────┐                  ┌──────────────────────────────┐
│  React Native app  │  POST /lookup    │         FastAPI backend       │
│  (Android)         │ ───────────────▶ │                               │
│  - Camera/gallery  │  base64 image    │  1) Plate OCR pipeline        │
│  - State picker    │  + state code    │     a. YOLOv12 (local ONNX)   │
│  - Results UI      │                  │     b. EasyOCR on plate crop  │
│  - History store   │ ◀──────────────  │     c. (optional) cloud OCR   │
│                    │   plate+vehicle  │                               │
└────────────────────┘   JSON           │  2) Vehicle lookup chain      │
                                        │     a. CarsXE plate → VIN     │
                                        │     b. NHTSA vPIC decode      │
                                        │     c. NHTSA recalls          │
                                        │                               │
                                        │  3) /scans history (JSON)     │
                                        └──────────────────────────────┘
```

Every stage has a fallback path so the app demos end-to-end without
paid keys: failures drop down the chain to NHTSA (free) and finally to
mock data, with the result clearly tagged.

## 3. Deep-learning components

### 3.1 Detection — YOLOv12 fine-tuned for US plates

- **Model:** YOLOv12-s (Ultralytics 8.3.156, about 9.2M parameters),
  fine-tuned from the COCO-pretrained `yolo12s.pt`.
- **Dataset:** Roboflow `freedomtech/yolo12-nnefg` v2. The training log
  shows **81 training images (6 backgrounds) and 3 validation images
  (5 plate boxes)**.
- **Training:** 100 epochs, image size 640, batch 16, Ultralytics defaults.
  `optimizer=auto` selected AdamW (lr 0.002), `cos_lr=False`, default
  augmentations including mosaic, HSV and **horizontal flip (`fliplr=0.5`)**.
  Flip should be disabled for plates in the next run.
- **Validation (3 images):** mAP50 0.995, mAP50-95 0.911. With 3 images
  this is a sanity check only, not evidence of real-world accuracy.
- **Export:** best.pt → `yolo export format=onnx` → `best.onnx` placed at the
  project root. ONNX is chosen for cross-platform, GPU-less inference.
- **Training notebook:** [`yolov12_ocr_dataset.ipynb`](./yolov12_ocr_dataset.ipynb)
  (the logged run took about 5 minutes on a Colab T4).

### 3.2 OCR — EasyOCR

Pre-trained CRNN + CTC decoder from the EasyOCR library. We chose EasyOCR over
Tesseract because:

1. Trained on natural-scene text, not printed documents.
2. Handles tilted/perspective plates better in practice.
3. Drop-in Python API with no Windows installation friction.

The plate crop is upsampled 3× with cubic interpolation before OCR whenever
the crop is narrower than 120 px. We have not yet measured the effect of
this step.

### 3.3 Why two models, not one end-to-end?

The Plate Recognizer API is an end-to-end alternative and is wired in as an
optional cloud provider. We did not benchmark it against our pipeline. The
two-model pipeline we
implemented (**localize → crop → read**) gives:

- Better interpretability: separate detection mAP and OCR accuracy metrics.
- A training exercise each: object detection + sequence recognition.
- Flexibility: the OCR model can be swapped without retraining detection.

That aligns with the course objectives for a final project over a pure
engineering optimization.

## 4. Non-ML components

### 4.1 Vehicle lookup

- **Plate → VIN** is not a free lookup in the US; DMV data is gated. The
  backend uses CarsXE for this (commercial, demo trial available).
- **VIN → specs:** NHTSA vPIC — **free, official, no key**. This is the
  canonical source: body class, engine, transmission, drive type, plant,
  cylinders, displacement.
- **Active recalls:** NHTSA recalls API — free, by make/model/year.

### 4.2 Mobile app

React Native 0.76 (TypeScript). Three tabs: Scan, History, Settings. The
backend URL is user-configurable via AsyncStorage so the same binary works
against emulator (`10.0.2.2`), a LAN dev machine, or a deployed URL.

## 5. Evaluation

Run [`evaluate.py`](./evaluate.py) against a labeled test set:

```
python evaluate.py --test-dir test/images --ground-truth test/gt.csv
```

It produces `evaluation_report.md` with:

- Detection rate (fraction of images where YOLO found at least one plate)
- OCR exact-match accuracy (stringified plate == ground truth, alnum only)
- Mean character-level accuracy
- Mean inference latency (ms, CPU)
- Top-10 character confusion pairs (e.g. `O→0`, `I→1` are the usual suspects)

**Results: not yet measured.** We have not run `evaluate.py` on a labelled
held-out set, so this report makes no OCR accuracy or latency claims. An
earlier draft contained a table of estimated figures; it was removed because
those numbers were never measured.

### 5.1 Failure modes observed (qualitative, from manual testing)

1. **European-style narrow plates** — rare; model trained on US data.
2. **Heavy motion blur** — detection succeeds; OCR returns partial strings.
3. **Specialty plates** (veterans, vanity) with decorative graphics confuse OCR.
4. **Dirt / snow** covering characters — unrecoverable.

### 5.2 Discussion

With 81 training images and 3 validation images, we cannot yet say how
well the detector generalises. The first priority is a larger, more diverse
training set (with horizontal flip disabled) and a real held-out test set
scored by `evaluate.py`. After that, fine-tuning an OCR model on cropped
plates (rather than general natural-scene text) is the likely next gain, at
the cost of a second training pipeline.

## 6. Reproducibility

### Dataset
- Roboflow `freedomtech/yolo12-nnefg` v2 — free, public.
- See notebook for exact download command.

### Environment
- Python 3.11, Node 18+, Android Studio, JDK 17.
- All pinnable deps in [`backend/requirements.txt`](./backend/requirements.txt)
  and [`PlateScanApp/package.json`](./PlateScanApp/package.json).

### One-command launch
```
python run.py --setup   # one-time
python run.py           # starts backend + Metro + Android build
```

## 7. Ethics & legal

- **Owner PII** is never retrieved or displayed. This was a deliberate
  architectural decision, not an oversight.
- **Source attribution** shown in the vehicle card so users know whether
  data came from NHTSA (official), CarsXE (commercial), or mock (demo).
- **Training dataset license** must be checked before any redistribution
  of the trained weights (Roboflow licenses vary by project).

## 8. References

1. Jocher et al. *Ultralytics YOLO*. https://docs.ultralytics.com/
2. Shi et al. *EasyOCR*. https://github.com/JaidedAI/EasyOCR
3. NHTSA. *Vehicle Product Information Catalog (vPIC) API.*
   https://vpic.nhtsa.dot.gov/api/
4. NHTSA. *Recalls API.* https://api.nhtsa.gov/
5. 18 U.S.C. §2721 — *Driver's Privacy Protection Act.*
6. Redmon, J., and Farhadi, A. *YOLOv3: An Incremental Improvement.* arXiv:1804.02767.
