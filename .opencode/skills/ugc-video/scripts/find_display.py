#!/usr/bin/env python3
"""Find the on-screen box of a red seven-segment display in a clip.

Used to superimpose a working countdown onto a physical prop (the desk timer
in a sixty second advice sprint) where the model rendered the digits as
nonsense. The digits are the only strongly red thing in the lower half of the
frame, so the box can be measured rather than guessed.

Usage:
    python3 find_display.py <video.mp4> [--top 0.45] [--every 1.0]
                            [--frames 12] [--json out.json]
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image


def red_mask(img, top_frac):
    """Boolean mask of the strongly red pixels below the given height fraction."""
    w, h = img.size
    px = img.convert("RGB").load()
    mask = set()
    for y in range(int(h * top_frac), h):
        for x in range(w):
            r, g, b = px[x, y]
            if r > 110 and r - g > 60 and r - b > 60:
                mask.add((x, y))
    return mask


def components(mask, gap=6):
    """Group the mask into connected components, bridging small gaps."""
    seen = set()
    out = []
    for start in mask:
        if start in seen:
            continue
        stack = [start]
        seen.add(start)
        group = []
        while stack:
            x, y = stack.pop()
            group.append((x, y))
            for dx in range(-gap, gap + 1):
                for dy in (-gap, gap):
                    p = (x + dx, y + dy)
                    if p in mask and p not in seen:
                        seen.add(p)
                        stack.append(p)
        out.append(group)
    return out


def digit_box(img, top_frac, min_height=30, min_pixels=60):
    """Box of the red digit row, ignoring the thin band on top of the prop.

    Each seven-segment glyph is its own connected component and each glyph is
    taller than it is wide, so the row has to be reassembled from the glyphs
    rather than judged as one blob. The prop's red trim band is much thinner
    than a glyph, so a height floor separates the two.
    """
    mask = red_mask(img, top_frac)
    if not mask:
        return None
    glyphs = []
    for group in components(mask):
        if len(group) < min_pixels:
            continue
        xs = [p[0] for p in group]
        ys = [p[1] for p in group]
        h = max(ys) - min(ys)
        w = max(xs) - min(xs)
        if h < min_height or w < 8:
            continue
        glyphs.append((min(xs), min(ys), max(xs), max(ys)))
    if not glyphs:
        return None
    return (
        min(g[0] for g in glyphs),
        min(g[1] for g in glyphs),
        max(g[2] for g in glyphs),
        max(g[3] for g in glyphs),
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--top", type=float, default=0.45)
    ap.add_argument("--every", type=float, default=1.0)
    ap.add_argument("--frames", type=int, default=12)
    ap.add_argument("--json")
    args = ap.parse_args()

    dur = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", args.video],
        capture_output=True, text=True, check=True).stdout.strip())

    boxes = []
    for i in range(args.frames):
        t = dur * (i + 0.5) / args.frames
        out = subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", args.video,
             "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
            capture_output=True, check=True).stdout
        import io
        box = digit_box(Image.open(io.BytesIO(out)), args.top)
        if box:
            boxes.append((round(t, 2), box))

    if not boxes:
        print("no red display found", file=sys.stderr)
        return 1

    xs0 = sorted(b[1][0] for b in boxes)
    ys0 = sorted(b[1][1] for b in boxes)
    xs1 = sorted(b[1][2] for b in boxes)
    ys1 = sorted(b[1][3] for b in boxes)
    mid = len(boxes) // 2
    median = (xs0[mid], ys0[mid], xs1[mid], ys1[mid])

    result = {
        "video": args.video,
        "duration": round(dur, 3),
        "size": Image.open(io.BytesIO(subprocess.run(
            ["ffmpeg", "-v", "error", "-ss", f"{dur*0.5:.3f}", "-i", args.video,
             "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"],
            capture_output=True, check=True).stdout)).size,
        "medianBox": list(median),
        "samples": [{"t": t, "box": list(b)} for t, b in boxes],
    }
    if args.json:
        Path(args.json).write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
