# Owner: Gaurav Singh Thakur
"""Evaluation harness for the detection + OCR pipeline.

    python evaluate.py --test-dir <dir> --ground-truth gt.csv

The CSV needs two columns: filename, plate_text. For each image we run
YOLO to localize the plate, EasyOCR on the crop, then compare to the
ground truth.

Outputs evaluation_report.md with detection rate, OCR exact-match rate,
character-level accuracy, mean latency, and the top character confusions.

This is the lightweight version; for a paper-grade mAP@.50:.95 number
you'd want `yolo val mode=val` from the ultralytics CLI.
"""
from __future__ import annotations

import argparse
import csv
import re
import sys
import time
from collections import Counter
from pathlib import Path
from statistics import mean
from typing import Dict, List, Optional, Tuple


def clean(text: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", text or "").upper()


def char_accuracy(pred: str, gt: str) -> float:
    """Character-level accuracy using a simple alignment."""
    if not gt:
        return 0.0
    # Pad/trim pred to match gt length for a coarse char-wise compare
    p = (pred + "?" * max(0, len(gt) - len(pred)))[: len(gt)]
    correct = sum(1 for a, b in zip(p, gt) if a == b)
    return correct / len(gt)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--test-dir", required=True, help="directory of test images")
    parser.add_argument("--ground-truth", required=True, help="CSV: filename,plate_text")
    parser.add_argument("--model", default="best.onnx", help="YOLO weights (onnx or pt)")
    parser.add_argument("--conf", type=float, default=0.25)
    parser.add_argument("--out", default="evaluation_report.md", help="output report path")
    args = parser.parse_args()

    test_dir = Path(args.test_dir)
    if not test_dir.is_dir():
        print(f"error: {test_dir} is not a directory", file=sys.stderr)
        return 1

    # Lazy imports so --help works without deps.
    try:
        import cv2
        from ultralytics import YOLO
        import easyocr
    except ImportError as e:
        print(f"missing dependency: {e}. Run `pip install -r backend/requirements.txt`.", file=sys.stderr)
        return 1

    print(f"Loading YOLO from {args.model} ...")
    yolo = YOLO(args.model)
    print("Loading EasyOCR (CPU) ...")
    reader = easyocr.Reader(["en"], gpu=False)

    # Parse ground truth
    gt: Dict[str, str] = {}
    with open(args.ground_truth, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            gt[row["filename"].strip()] = clean(row["plate_text"])

    detection_hits = 0
    ocr_exact = 0
    char_accs: List[float] = []
    latencies_ms: List[float] = []
    confusions: Counter = Counter()
    evaluated = 0

    rows: List[Tuple[str, str, str, bool, float, float]] = []  # file, gt, pred, detected, char_acc, ms

    for img_path in sorted(test_dir.iterdir()):
        if img_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".bmp"}:
            continue
        gt_plate = gt.get(img_path.name)
        if not gt_plate:
            continue

        img = cv2.imread(str(img_path))
        if img is None:
            # Unreadable files are skipped, not scored as misses.
            print(f"  skip {img_path.name}: could not read image", file=sys.stderr)
            continue
        evaluated += 1

        t0 = time.time()
        results = yolo(img, verbose=False, conf=args.conf, imgsz=640)
        pred_text = ""
        detected = False

        if results and results[0].boxes is not None and len(results[0].boxes) > 0:
            detected = True
            detection_hits += 1
            boxes = results[0].boxes.xyxy.cpu().numpy().astype(int)
            # Pick the highest-confidence box
            confs = results[0].boxes.conf.cpu().numpy()
            best_idx = int(confs.argmax())
            x1, y1, x2, y2 = boxes[best_idx]
            crop = img[y1:y2, x1:x2]
            if crop.size:
                if crop.shape[1] < 120:
                    crop = cv2.resize(crop, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
                texts = reader.readtext(crop, detail=0, paragraph=True)
                pred_text = clean(" ".join(texts))

        ms = (time.time() - t0) * 1000
        latencies_ms.append(ms)

        if pred_text == gt_plate and gt_plate:
            ocr_exact += 1
        ca = char_accuracy(pred_text, gt_plate)
        char_accs.append(ca)

        # Character substitution confusion (same-length slots)
        for a, b in zip((pred_text + "?" * len(gt_plate))[: len(gt_plate)], gt_plate):
            if a != b:
                confusions[f"{b}->{a}"] += 1

        rows.append((img_path.name, gt_plate, pred_text, detected, ca, ms))
        print(
            f"  {img_path.name:<30} gt={gt_plate:<10} pred={pred_text:<10} "
            f"det={'Y' if detected else 'N'} char={ca*100:5.1f}%  {ms:5.0f}ms"
        )

    if evaluated == 0:
        print("no labeled test images found")
        return 1

    det_rate = detection_hits / evaluated
    exact_rate = ocr_exact / evaluated
    mean_char = mean(char_accs) if char_accs else 0.0
    mean_ms = mean(latencies_ms) if latencies_ms else 0.0
    top_conf = confusions.most_common(10)

    # --- Write report --------------------------------------------------
    lines = [
        "# AutoLens evaluation report",
        "",
        f"- Test images     : {evaluated}",
        f"- Detection rate  : {det_rate*100:.1f}%   ({detection_hits}/{evaluated})",
        f"- OCR exact match : {exact_rate*100:.1f}%   ({ocr_exact}/{evaluated})",
        f"- Char accuracy   : {mean_char*100:.1f}%   (mean)",
        f"- Mean latency    : {mean_ms:.0f} ms / image  (CPU)",
        "",
        "## Top character confusions (ground-truth → predicted)",
        "",
    ]
    if top_conf:
        for k, v in top_conf:
            lines.append(f"- `{k}` — {v}")
    else:
        lines.append("- (none)")

    lines += [
        "",
        "## Per-image results",
        "",
        "| File | GT | Pred | Detected | Char acc | Latency (ms) |",
        "|------|-----|------|----------|----------|--------------|",
    ]
    for fn, g, p, d, c, m in rows:
        lines.append(f"| {fn} | `{g}` | `{p or '—'}` | {'✓' if d else '✗'} | {c*100:.1f}% | {m:.0f} |")

    Path(args.out).write_text("\n".join(lines), encoding="utf-8")
    print(f"\nReport written to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
