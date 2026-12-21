import base64
import json

import numpy as np
import pytest

from lekka_asr import audio
from lekka_asr.clips import prepare, read_wav, split_for
from lekka_asr.engines import keep_segment, logprob_to_confidence, tidy
from lekka_asr.hints import BASE_WORDS, build_hotwords, parse_hints
from lekka_asr.metrics import edit_distance, error_rate, score


# --- audio -------------------------------------------------------------------

def test_decode_resamples_any_rate_to_16k(tone):
    wav = audio.decode(tone(seconds=2.0, rate=44100))
    assert abs(audio.duration(wav) - 2.0) < 0.05
    assert wav.dtype == np.float32


@pytest.mark.parametrize("data", [b"", b"not audio at all" * 10])
def test_decode_rejects_bad_input(data):
    with pytest.raises(audio.AudioError):
        audio.decode(data)


def test_clean_levels_quiet_audio_and_removes_hum():
    t = np.arange(16000) / 16000
    quiet_voice = 0.005 * np.sin(2 * np.pi * 300 * t)
    hum = 0.05 * np.sin(2 * np.pi * 30 * t)
    out = audio.clean((quiet_voice + hum).astype(np.float32))
    spec = np.abs(np.fft.rfft(out))
    assert spec[30] < spec[300] / 50  # hum gone, voice kept
    assert np.sqrt(np.mean(out**2)) > 0.05  # louder
    assert np.max(np.abs(out)) <= 0.99


def test_clean_does_not_blow_up_silence():
    out = audio.clean(np.zeros(16000, dtype=np.float32))
    assert np.max(np.abs(out)) == 0


# --- hints -------------------------------------------------------------------

def test_parse_hints_splits_trims_dedupes():
    assert parse_hints(" akki, sakkare\nತೊಗರಿ  ಬೇಳೆ ;AKKI| ") == ["akki", "sakkare", "ತೊಗರಿ ಬೇಳೆ"]
    assert parse_hints(None) == []
    assert len(parse_hints(",".join(f"item{i}" for i in range(500)))) == 200


def test_hotwords_put_shop_items_first_and_respect_budget():
    hw = build_hotwords(["ತೊಗರಿ ಬೇಳೆ", "sakkare"], "kn", count_tokens=lambda s: len(s.split()), budget=5)
    words = hw.split()
    assert words[:3] == ["ತೊಗರಿ", "ಬೇಳೆ", "sakkare"]
    assert len(words) == 5


def test_hotwords_fall_back_to_base_words():
    assert build_hotwords([], "hi").split()[0] == BASE_WORDS["hi"].split()[0]
    assert build_hotwords([], "xx").split()[0] == BASE_WORDS["kn"].split()[0]
    assert build_hotwords([], "auto") is None  # language unknown: no base words
    assert build_hotwords(["akki"], "auto") == "akki"


# --- engine output clean-up ---------------------------------------------------

@pytest.mark.parametrize(
    "raw,want",
    [
        ("  ಎರಡು ಕೆಜಿ   ಸಕ್ಕರೆ. ", "ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ"),
        ("Thank you.", ""),
        ("ಧನ್ಯವಾದಗಳು।", ""),
        ("thank you anna, ondu kg akki", "thank you anna, ondu kg akki"),
    ],
)
def test_tidy(raw, want):
    assert tidy(raw) == want


def test_segment_filter():
    assert keep_segment(-0.3, 0.1, 1.5)
    assert not keep_segment(-1.0, 0.9, 1.5)  # silence
    assert not keep_segment(-0.2, 0.0, 3.0)  # repetition loop
    assert not keep_segment(-2.0, 0.0, 1.0)  # garbage
    assert logprob_to_confidence(0.0) == 1.0
    assert 0 < logprob_to_confidence(-0.5) < 1


# --- metrics -----------------------------------------------------------------

def test_edit_distance_and_rates():
    assert edit_distance("eradu kg akki".split(), "eradu kg sakkare".split()) == 1
    assert error_rate([["a", "b"], ["c"]], [["a", "b"], []]) == pytest.approx(1 / 3)


def test_score_reads_words_the_way_the_bill_does():
    # through the app's own keyWords/readNumber/unitOf (needs node, as the app does)
    s = score(["eradu kg sakkare", "two kilo sugar", "ardha kg akki"], ["ಎರಡು ಕೆಜಿ ಸಕ್ಕರೆ", "2 kg sugar", "ಅರ್ಧ ಕಿಲೋ ಅಕ್ಕಿ"])
    assert (s["n"], s["wer"], s["exact"]) == (3, 0.0, 1.0)
    assert score(["eradu kg sakkare"], ["mooru kg sakkare"])["wer"] == pytest.approx(1 / 3, abs=1e-3)


# --- clips -------------------------------------------------------------------

def test_prepare_clips(tmp_path, tone):
    good = {"id": "abc123", "at": 1, "text": " eradu kg  sakkare ", "mime": "audio/wav", "audio_base64": base64.b64encode(tone(1.5)).decode()}
    rows = [
        json.dumps(good),
        json.dumps({**good, "id": "x/../../evil", "audio_base64": "!!notbase64"}),
        json.dumps({**good, "id": "short1", "audio_base64": base64.b64encode(tone(0.1)).decode()}),
        json.dumps({**good, "id": "notext", "text": ""}),
        "{broken",
    ]
    export = tmp_path / "lekka-voice.jsonl"
    export.write_text("\n".join(rows), encoding="utf-8")
    out = tmp_path / "data"

    r = prepare([export], out)
    assert (r.added, r.skipped) == (1, 4)
    manifest = [json.loads(x) for x in (out / "manifest.jsonl").read_text(encoding="utf-8").splitlines()]
    assert manifest == [{"id": "abc123", "audio": "clips/abc123.wav", "text": "eradu kg sakkare", "split": split_for("abc123"), "seconds": 1.5}]
    assert abs(audio.duration(read_wav(out / "clips/abc123.wav")) - 1.5) < 0.01
    assert not any(p.name.startswith("evil") for p in tmp_path.rglob("*"))

    again = prepare([export], out)  # second run adds nothing
    assert (again.added, again.duplicate) == (0, 1)


def test_split_is_stable_and_about_ten_percent():
    ids = [f"clip{i}" for i in range(2000)]
    test_share = sum(split_for(i) == "test" for i in ids) / len(ids)
    assert 0.07 < test_share < 0.13
    assert [split_for(i) for i in ids[:50]] == [split_for(i) for i in ids[:50]]


def test_decoding_loops_are_collapsed():
    from lekka_asr.engines import collapse_loops, tidy

    assert collapse_loops("ಹತ್ತು ಸಕೆಟ್ ಐಟ್ ಐಟ್ ಐಟ್ ಐಟ್ ಐಟ್") == "ಹತ್ತು ಸಕೆಟ್ ಐಟ್ ಐಟ್"
    assert collapse_loops("ಒಂದು ಕಾಫಿ ಒಂದು ಟೀ") == "ಒಂದು ಕಾಫಿ ಒಂದು ಟೀ"
    assert tidy("ಎರಡು ಎರಡು ಎರಡು ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ") == "ಎರಡು ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ"
