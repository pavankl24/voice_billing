"""The recording script reads cleanly: every line has a number and Kannada words to train on."""

import importlib.util
from pathlib import Path

ASR = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("script_clips", ASR / "script_clips.py")
script_clips = importlib.util.module_from_spec(spec)
spec.loader.exec_module(script_clips)


def test_round_1_has_150_numbered_lines_with_kannada_words():
    lines = script_clips.script_lines(script_clips.SCRIPT)
    assert len(lines) == 150
    assert list(lines)[:3] == ["001", "002", "003"]
    for num, text in lines.items():
        assert text, num
        assert "(" not in text, num  # the Latin hint is not part of the training text
        assert any("\u0c80" <= ch <= "\u0cff" for ch in text), f"{num}: no Kannada letters"


def test_first_line_is_the_words_to_say():
    assert script_clips.script_lines()["001"] == "ಒಂದು ಕೆಜಿ ಸಕ್ಕರೆ ಕೊಡಿ"


def test_file_names():
    assert script_clips.FILE_RE.match("001").groups() == ("001", None)
    assert script_clips.FILE_RE.match("083-noisy").groups() == ("083", "-noisy")
    assert script_clips.FILE_RE.match("01") is None


def test_all_rounds_together_number_001_to_300_without_gaps():
    lines = script_clips.script_lines()
    assert list(lines) == [f"{n:03d}" for n in range(1, 301)]
    assert all(lines.values())
