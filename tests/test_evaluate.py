"""Unit tests for the scoring helpers in evaluate.py."""
import pytest

from evaluate import char_accuracy, clean


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("abc 1234", "ABC1234"),
        ("7-XYZ-123", "7XYZ123"),
        ("  ca•8kl ", "CA8KL"),
        ("", ""),
        (None, ""),
    ],
)
def test_clean_normalises_to_upper_alnum(raw, expected):
    assert clean(raw) == expected


def test_char_accuracy_exact_match():
    assert char_accuracy("ABC1234", "ABC1234") == 1.0


def test_char_accuracy_one_substitution():
    assert char_accuracy("ABC1Z34", "ABC1234") == pytest.approx(6 / 7)


def test_char_accuracy_short_prediction_is_padded():
    assert char_accuracy("ABC", "ABC1234") == pytest.approx(3 / 7)


def test_char_accuracy_long_prediction_is_trimmed():
    assert char_accuracy("ABC1234XYZ", "ABC1234") == 1.0


def test_char_accuracy_empty_ground_truth_scores_zero():
    assert char_accuracy("ABC", "") == 0.0


def test_char_accuracy_is_positional():
    # A single dropped character shifts every later slot. This documents a
    # known limitation of the metric: it is not edit-distance based.
    assert char_accuracy("BC1234", "ABC1234") == 0.0
