#!/usr/bin/env python3
"""Turn a whisper transcript into timed 1-3 word kinetic captions.

Usage:
    python3 make_captions.py <transcript.json> [--offset 0.0] [--max-words 3]
                             [--min-words 1] [--gap 0.03] [--out captions.json]

The transcript comes from `transcribe.mjs`, whose chunks are phrases with a
start and an end. Phrases are split into short caption-sized groups and the
time is distributed across each group in proportion to its word count, so a
caption appears when the words are actually said.
"""
import argparse
import json
import re
import sys
from pathlib import Path


def split_groups(words, max_words, min_words):
    groups = []
    i = 0
    while i < len(words):
        take = max_words
        # Avoid leaving a lonely single word at the end.
        if len(words) - (i + take) == 1 and take > min_words:
            take -= 1
        groups.append(words[i:i + take])
        i += take
    return groups


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("transcript")
    ap.add_argument("--offset", type=float, default=0.0)
    ap.add_argument("--max-words", type=int, default=3)
    ap.add_argument("--min-words", type=int, default=1)
    ap.add_argument("--gap", type=float, default=0.03)
    ap.add_argument("--out")
    args = ap.parse_args()

    data = json.loads(Path(args.transcript).read_text())
    captions = []
    for chunk in data.get("chunks", []):
        text = (chunk.get("text") or "").strip()
        if not text:
            continue
        start = float(chunk.get("start", 0.0)) + args.offset
        end = float(chunk.get("end", 0.0)) + args.offset
        words = [w for w in re.split(r"\s+", text) if w]
        if not words:
            continue
        groups = split_groups(words, args.max_words, args.min_words)
        total = sum(len(g) for g in groups)
        cursor = start
        span = max(0.0, end - start)
        for g in groups:
            dur = span * (len(g) / total) if total else 0.0
            captions.append({
                "start": round(cursor, 2),
                "end": round(min(cursor + dur, end), 2),
                "text": " ".join(g),
            })
            cursor += dur

    if args.out:
        Path(args.out).write_text(json.dumps(captions, indent=2) + "\n")
    print(json.dumps(captions, indent=2))


    return 0


if __name__ == "__main__":
    sys.exit(main())
