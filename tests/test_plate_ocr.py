"""Tests for the plate-OCR provider chain in backend/providers/plate_ocr.py.

The heavy providers (YOLO, EasyOCR, Plate Recognizer) are replaced with
stubs, so these tests need no model weights, network or GPU."""
import asyncio
import threading
from types import SimpleNamespace

import pytest

from models import PlateCandidate
from providers import plate_ocr


def _settings(tmp_path, *, token="", model_exists=False, mock=True):
    model = tmp_path / "best.onnx"
    if model_exists:
        model.write_bytes(b"stub")
    return SimpleNamespace(
        plate_recognizer_token=token,
        plate_recognizer_regions="us",
        yolo_model_path=str(model),
        use_mock_fallback=mock,
    )


def _cand(text, source):
    return [PlateCandidate(text=text, confidence=0.9, source=source)]


def _run(coro):
    return asyncio.run(coro)


# --- _clean_plate_text -------------------------------------------------

@pytest.mark.parametrize(
    "raw, expected",
    [
        ("abc 1234", "ABC1234"),
        ("7-xyz-123", "7XYZ123"),
        ("CA • 8KL!", "CA8KL"),
        ("", ""),
        (None, ""),
    ],
)
def test_clean_plate_text(raw, expected):
    assert plate_ocr._clean_plate_text(raw) == expected


# --- fallback chain ----------------------------------------------------

@pytest.fixture
def calls(monkeypatch):
    """Stub every provider; each records that it ran and returns nothing."""
    seen = []

    async def cloud(*a):
        seen.append("cloud")
        return []

    def yolo(*a):
        seen.append("yolo")
        return []

    def ocr_only(*a):
        seen.append("ocr_only")
        return []

    monkeypatch.setattr(plate_ocr, "_plate_recognizer", cloud)
    monkeypatch.setattr(plate_ocr, "_yolo_easyocr", yolo)
    monkeypatch.setattr(plate_ocr, "_easyocr_only", ocr_only)
    return seen


def test_cloud_result_wins_when_token_set(tmp_path, calls, monkeypatch):
    async def cloud(*a):
        calls.append("cloud")
        return _cand("CLOUD1", "plate_recognizer")

    monkeypatch.setattr(plate_ocr, "_plate_recognizer", cloud)
    got = _run(plate_ocr.read_plate("aGk=", _settings(tmp_path, token="t", model_exists=True)))
    assert [c.text for c in got] == ["CLOUD1"]
    assert calls == ["cloud"]


def test_cloud_skipped_without_token(tmp_path, calls):
    _run(plate_ocr.read_plate("aGk=", _settings(tmp_path)))
    assert "cloud" not in calls


def test_yolo_skipped_when_model_file_missing(tmp_path, calls):
    _run(plate_ocr.read_plate("aGk=", _settings(tmp_path, model_exists=False)))
    assert calls == ["ocr_only"]


def test_yolo_result_used_when_model_present(tmp_path, calls, monkeypatch):
    def yolo(*a):
        calls.append("yolo")
        return _cand("YOLO1", "yolo_easyocr")

    monkeypatch.setattr(plate_ocr, "_yolo_easyocr", yolo)
    got = _run(plate_ocr.read_plate("aGk=", _settings(tmp_path, model_exists=True)))
    assert got[0].source == "yolo_easyocr"
    assert calls == ["yolo"]


def test_provider_exception_falls_through(tmp_path, calls, monkeypatch):
    async def cloud(*a):
        calls.append("cloud")
        raise RuntimeError("API down")

    def yolo(*a):
        calls.append("yolo")
        raise RuntimeError("bad weights")

    def ocr_only(*a):
        calls.append("ocr_only")
        return _cand("OCR1", "easyocr_only")

    monkeypatch.setattr(plate_ocr, "_plate_recognizer", cloud)
    monkeypatch.setattr(plate_ocr, "_yolo_easyocr", yolo)
    monkeypatch.setattr(plate_ocr, "_easyocr_only", ocr_only)
    got = _run(plate_ocr.read_plate("aGk=", _settings(tmp_path, token="t", model_exists=True)))
    assert calls == ["cloud", "yolo", "ocr_only"]
    assert got[0].text == "OCR1"


def test_mock_used_when_everything_empty(tmp_path, calls):
    got = _run(plate_ocr.read_plate("aGk=", _settings(tmp_path, token="t", model_exists=True)))
    assert calls == ["cloud", "yolo", "ocr_only"]
    assert len(got) == 1 and got[0].source == "mock"


def test_no_mock_returns_empty(tmp_path, calls):
    got = _run(plate_ocr.read_plate("aGk=", _settings(tmp_path, mock=False)))
    assert got == []


def test_mock_is_deterministic_and_plate_shaped():
    a = plate_ocr._mock("same-image")
    b = plate_ocr._mock("same-image")
    assert a[0].text == b[0].text
    text = a[0].text
    assert len(text) == 7 and text[:3].isalpha() and text[3:].isdigit()


def test_local_inference_runs_off_the_event_loop_thread(tmp_path, monkeypatch):
    """Blocking YOLO/EasyOCR work must not run on the event-loop thread."""
    seen = {}

    def yolo(*a):
        seen["thread"] = threading.get_ident()
        return _cand("YOLO1", "yolo_easyocr")

    monkeypatch.setattr(plate_ocr, "_yolo_easyocr", yolo)

    async def go():
        seen["loop_thread"] = threading.get_ident()
        return await plate_ocr.read_plate("aGk=", _settings(tmp_path, model_exists=True))

    _run(go())
    assert seen["thread"] != seen["loop_thread"]
