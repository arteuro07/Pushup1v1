#!/usr/bin/env python3
"""Fabrique la bande son (voix off française + petits effets) et cale la durée des scènes dessus.

Usage : voice.py job.json sortie.wav [dossier_des_voix]   (job.json est mis à jour)
"""
import array
import json
import math
import random
import re
import sys
import tempfile
import wave
from pathlib import Path

RATE = 22050
FPS = 30
LEAD = 0.2  # silence avant la voix dans chaque scène (comme les sous-titres)
MODELS = {"siwis": "fr_FR-siwis-medium"}

# Mots du jeu écrits comme ils se prononcent, uniquement pour la voix
SAY = [(r"free\s*fire", "fri faïeur"), (r"\bsniper(s?)\b", r"snaïpeur\1"), (r"\bloot(er|e)?\b", r"loute"),
       (r"\bheadshot(s?)\b", r"èdechotte\1"), (r"\bgloo\s*wall\b", "glou wol"), (r"\bbooyah\b", "bouya"),
       (r"\brush(er|e)?\b", r"reuche"), (r"\bskill(s?)\b", r"skil\1"), (r"\bsquad\b", "skouade")]


def speakable(text):
    text = text.replace("*", "")
    for pattern, sound in SAY:
        text = re.sub(pattern, sound, text, flags=re.IGNORECASE)
    return " ".join(text.split())


def item_count(scene):
    key, limit = {"list": ("items", 5), "versus": ("rows", 4), "bars": ("rows", 6), "flow": ("steps", 5),
                  "zones": ("rings", 3), "tactic": ("captions", 3)}.get(scene["type"], (None, 0))
    return min(limit, len([l for l in str(scene.get(key, "")).split("\n") if l.strip()])) if key else 0


def read_wave(path):
    with wave.open(str(path), "rb") as handle:
        assert handle.getnchannels() == 1 and handle.getsampwidth() == 2, "format audio inattendu"
        rate = handle.getframerate()
        samples = array.array("h", handle.readframes(handle.getnframes()))
    if rate != RATE:  # remise à la bonne fréquence (interpolation simple)
        step = rate / RATE
        out = array.array("h")
        for i in range(int(len(samples) / step)):
            x = i * step
            a = int(x)
            b = min(a + 1, len(samples) - 1)
            out.append(int(samples[a] + (samples[b] - samples[a]) * (x - a)))
        samples = out
    return samples


def whoosh(seed):
    """Souffle court joué à chaque changement de scène."""
    rng, n, low, out = random.Random(seed), int(RATE * 0.32), 0.0, []
    for i in range(n):
        p = i / n
        low += (0.04 + 0.5 * math.sin(math.pi * p) ** 2) * (rng.uniform(-1, 1) - low)
        out.append(low * math.sin(math.pi * p) ** 2 * 0.30)
    return out


def ping():
    n = int(RATE * 0.45)
    return [(math.sin(2 * math.pi * 880 * i / RATE) + 0.5 * math.sin(2 * math.pi * 1320 * i / RATE))
            * math.exp(-9 * i / n) * min(1, i / 60) * 0.12 for i in range(n)]


def mix(track, samples, start, gain=32767):
    offset = int(start * RATE)
    for i, value in enumerate(samples):
        j = offset + i
        if 0 <= j < len(track):
            track[j] = max(-32767, min(32767, track[j] + int(value * gain)))


def main():
    job_path, out_path = Path(sys.argv[1]), Path(sys.argv[2])
    voices_dir = Path(sys.argv[3] if len(sys.argv) > 3 else "voices")
    job = json.loads(job_path.read_text(encoding="utf-8"))
    voice = None
    wanted = job.get("voice", "none")
    if wanted in MODELS and any(s.get("narration", "").strip() for s in job["scenes"]):
        from piper import PiperVoice
        voice = PiperVoice.load(voices_dir / f"{MODELS[wanted]}.onnx")

    spoken = []
    with tempfile.TemporaryDirectory() as tmp:
        for index, scene in enumerate(job["scenes"]):
            text = speakable(scene.get("narration", ""))
            samples = None
            if voice and text:
                path = Path(tmp) / f"{index}.wav"
                with wave.open(str(path), "wb") as handle:
                    voice.synthesize_wav(text, handle)
                samples = read_wave(path)
                scene["speech"] = round(len(samples) / RATE, 3)
                minimum = 1.8 + item_count(scene) * 1.1
                scene["duration"] = min(30, max(float(scene["duration"]), scene["speech"] + LEAD + 0.5, minimum))
            # durée arrondie à l'image près pour que le son reste synchronisé
            scene["duration"] = round(scene["duration"] * FPS) / FPS
            spoken.append(samples)

    total = sum(round(s["duration"] * FPS) for s in job["scenes"]) / FPS
    track = array.array("h", [0]) * int(total * RATE)
    clock = 0.0
    for index, (scene, samples) in enumerate(zip(job["scenes"], spoken)):
        if job.get("sfx", True):
            if index:
                mix(track, whoosh(index), clock - 0.08)
            if scene["type"] in ("hook", "outro"):
                mix(track, ping(), clock + 0.1)
        if samples is not None:
            mix(track, [v / 32768 for v in samples], clock + LEAD, gain=30000)
        clock += scene["duration"]

    with wave.open(str(out_path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(track.tobytes())
    job_path.write_text(json.dumps(job, ensure_ascii=False), encoding="utf-8")
    print(f"Bande son : {total:.2f} s, voix : {'oui' if voice else 'non'}")


if __name__ == "__main__":
    main()
