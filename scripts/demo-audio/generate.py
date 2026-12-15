#!/usr/bin/env python3
"""Synthesize the demo visit audio and re-time the demo scenarios to match it.

For each scenario in apps/api/src/main/resources/demo/scenarios, every utterance
is spoken by the voice of its speaker, the segments are joined with short gaps,
and the result is written as mono MP3 to apps/api/src/main/resources/demo/audio/<id>.mp3.
The start and end of each utterance in the scenario JSON are rewritten from the
real segment lengths. Text, order, count and notes are left alone.

Usage: python scripts/demo-audio/generate.py --voices DIR
DIR holds the .onnx and .onnx.json files of the voices named below.
"""
import argparse
import json
from pathlib import Path

import lameenc
import numpy as np
from piper_tts import PiperVoice

ROOT = Path(__file__).resolve().parents[2]
RESOURCES = ROOT / "apps/api/src/main/resources/demo"

# Both voices are from rhasspy/piper-voices (en_US). Joe is CC0 and Kristin is
# public domain (LibriVox recordings), so the generated audio can be redistributed.
MALE = "en_US-joe-medium"
FEMALE = "en_US-kristin-medium"

# Voice per speaker, chosen to suit the patient in each scenario
# (Robert Hale in chest-pain and head-to-toe-assessment; women in the others).
VOICES = {
    "respiratory": {"DOCTOR": MALE, "PATIENT": FEMALE},
    "general-visit": {"DOCTOR": MALE, "PATIENT": FEMALE},
    "chest-pain": {"DOCTOR": FEMALE, "PATIENT": MALE},
    "head-to-toe-assessment": {"DOCTOR": FEMALE, "PATIENT": MALE},
}

LEAD_IN = 0.5
BITRATE_KBPS = 48
# Gaps between utterances cycle through these values (seconds): natural but reproducible.
GAPS = (0.4, 0.3, 0.5, 0.6, 0.35, 0.45)


def synthesize(voice, text):
    chunks = [c.audio_int16_array for c in voice.synthesize(text)]
    return np.concatenate(chunks)


def encode_mp3(samples, rate):
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(BITRATE_KBPS)
    encoder.set_in_sample_rate(rate)
    encoder.set_channels(1)
    encoder.set_quality(2)
    return bytes(encoder.encode(samples.tobytes()) + encoder.flush())


def build(scenario_id, voices_dir, loaded):
    path = RESOURCES / "scenarios" / f"{scenario_id}.json"
    scenario = json.loads(path.read_text(encoding="utf-8"))
    mapping = VOICES[scenario_id]
    voices = {}
    for speaker, name in mapping.items():
        if name not in loaded:
            loaded[name] = PiperVoice.load(voices_dir / f"{name}.onnx")
        voices[speaker] = loaded[name]
    rates = {v.config.sample_rate for v in voices.values()}
    if len(rates) != 1:
        raise SystemExit("Voices must share one sample rate")
    rate = rates.pop()

    parts = [np.zeros(round(LEAD_IN * rate), dtype=np.int16)]
    cursor = LEAD_IN
    print(f"\n{scenario_id}  ({mapping['DOCTOR']} doctor, {mapping['PATIENT']} patient)")
    print(" idx  speaker  start    end   text")
    for i, utterance in enumerate(scenario["utterances"]):
        audio = synthesize(voices[utterance["speaker"]], utterance["text"])
        length = len(audio) / rate
        utterance["start"] = round(cursor, 1)
        utterance["end"] = round(cursor + length, 1)
        print(f"{utterance['index']:4d}  {utterance['speaker'][:7]:7s} {utterance['start']:6.1f} {utterance['end']:6.1f}   {utterance['text'][:48]}")
        parts.append(audio)
        cursor += length
        if i < len(scenario["utterances"]) - 1:
            gap = GAPS[i % len(GAPS)]
            parts.append(np.zeros(round(gap * rate), dtype=np.int16))
            cursor += gap

    mp3 = encode_mp3(np.concatenate(parts), rate)
    out = RESOURCES / "audio" / f"{scenario_id}.mp3"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(mp3)
    path.write_text(json.dumps(scenario, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {out.relative_to(ROOT)}: {len(mp3) / 1024:.0f} KiB, {cursor:.1f} s")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--voices", type=Path, required=True, help="folder with the Piper voice models")
    args = parser.parse_args()
    loaded = {}
    for scenario_id in VOICES:
        build(scenario_id, args.voices, loaded)


if __name__ == "__main__":
    main()
