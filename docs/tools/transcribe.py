#!/usr/bin/env python3
"""
Host-side transcription script for the Future Skills Club meetings.

Why this exists: the Cowork sandbox could not reach any Whisper model host
(see docs/00_README.md §2). Run this on a machine that CAN reach HuggingFace
and the transcripts will be ready to merge under the <!-- TRANSCRIPT-INSERT -->
anchors in the Phase docs.

Usage:
    python docs/tools/transcribe.py \
        --model small \
        --language ar \
        --input-dir . \
        --output-dir docs/transcripts

Resumable: if a meeting's .done sidecar exists it is skipped.
"""
from __future__ import annotations
import argparse
import os
import sys
import time
from pathlib import Path

MEETING_FILES = ["07-04-2026.mp4", "28-04-2026.mp4", "04-05-2026.mp4"]


def fmt_ts(s: float) -> str:
    h = int(s // 3600)
    m = int((s % 3600) // 60)
    sec = s - h * 3600 - m * 60
    return f"{h:02d}:{m:02d}:{sec:06.3f}"


def srt_ts(s: float) -> str:
    h = int(s // 3600)
    m = int((s % 3600) // 60)
    ms = int(round((s - h * 3600 - m * 60) * 1000))
    return f"{h:02d}:{m:02d}:{ms // 1000:02d},{ms % 1000:03d}"


def transcribe_one(model, src: Path, out_dir: Path, language: str) -> None:
    base = src.stem  # e.g. "07-04-2026"
    txt_path = out_dir / f"{base}.txt"
    srt_path = out_dir / f"{base}.srt"
    done_path = out_dir / f"{base}.done"
    if done_path.exists():
        print(f"  [skip] {base} (already transcribed)")
        return

    t0 = time.time()
    print(f"  [run ] {base}: starting transcription…")
    segments, info = model.transcribe(
        str(src),
        language=language,
        vad_filter=True,
        beam_size=5,
        condition_on_previous_text=False,  # better for long meetings with topic drift
        word_timestamps=False,
    )

    with open(txt_path, "w", encoding="utf-8") as ftxt, \
         open(srt_path, "w", encoding="utf-8") as fsrt:
        n = 0
        for seg in segments:
            n += 1
            line = seg.text.strip()
            ftxt.write(f"[{fmt_ts(seg.start)} -> {fmt_ts(seg.end)}] {line}\n")
            fsrt.write(f"{n}\n{srt_ts(seg.start)} --> {srt_ts(seg.end)}\n{line}\n\n")

    done_path.write_text(
        f"language={info.language} "
        f"probability={info.language_probability:.3f} "
        f"duration={info.duration:.1f}s "
        f"segments={n} "
        f"elapsed={time.time() - t0:.1f}s\n"
    )
    print(f"  [done] {base}: {n} segments in {time.time() - t0:.1f}s")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="small",
                    choices=["tiny", "base", "small", "medium", "large-v3"])
    ap.add_argument("--language", default="ar")
    ap.add_argument("--input-dir", default=".")
    ap.add_argument("--output-dir", default="docs/transcripts")
    ap.add_argument("--device", default="cpu", choices=["cpu", "cuda"])
    ap.add_argument("--compute-type", default="int8",
                    help="cpu: int8 recommended; cuda: float16")
    args = ap.parse_args()

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("ERROR: faster-whisper not installed.\n  pip install faster-whisper",
              file=sys.stderr)
        return 1

    in_dir = Path(args.input_dir).resolve()
    out_dir = Path(args.output_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    missing = [f for f in MEETING_FILES if not (in_dir / f).exists()]
    if missing:
        print(f"ERROR: missing in {in_dir}: {missing}", file=sys.stderr)
        return 2

    print(f"Loading model={args.model} device={args.device} compute_type={args.compute_type}…")
    model = WhisperModel(args.model, device=args.device, compute_type=args.compute_type)

    for fn in MEETING_FILES:
        transcribe_one(model, in_dir / fn, out_dir, args.language)

    print("\nAll meetings processed. Files written to", out_dir)
    print("Next: paste the Phase-14 prompt from docs/08_claude_code_prompts.md into Claude Code.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
