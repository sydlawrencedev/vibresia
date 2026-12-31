#!/usr/bin/env python3
"""
Assemble a vertical 1080x1920 UGC video with optional real HUD cutaway,
pixel-perfect PIL caption overlays, optional listicle badges, and loudness-normalised audio.

Usage:
  python3 assemble-ugc.py <edit-plan.json>
"""
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

W, H = 1080, 1920

EMOJI_FONT_PATH = "/System/Library/Fonts/Apple Color Emoji.ttc"
_EMOJI_FONT_96 = None


def _get_emoji_font():
    global _EMOJI_FONT_96
    if _EMOJI_FONT_96 is None and os.path.exists(EMOJI_FONT_PATH):
        try:
            _EMOJI_FONT_96 = ImageFont.truetype(EMOJI_FONT_PATH, size=96)
        except Exception:
            _EMOJI_FONT_96 = False
    return _EMOJI_FONT_96 if _EMOJI_FONT_96 else None


def _is_emoji_char(ch: str) -> bool:
    cp = ord(ch)
    return (
        0x1F300 <= cp <= 0x1FAFF
        or 0x2600 <= cp <= 0x27BF
        or 0x2300 <= cp <= 0x23FF
        or cp in (0x200D, 0xFE0F, 0x20E3)
    )


def split_emoji_runs(text: str):
    """Split text into [(segment, is_emoji)] preserving ZWJ / variation-selector sequences."""
    runs = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if _is_emoji_char(ch) and ch not in ("\u200d", "\ufe0f"):
            j = i + 1
            while j < n and (
                text[j] in ("\ufe0f", "\u200d", "\u20e3")
                or (0x1F3FB <= ord(text[j]) <= 0x1F3FF)
                or (text[j - 1] == "\u200d" and _is_emoji_char(text[j]))
            ):
                j += 1
            runs.append((text[i:j], True))
            i = j
        else:
            j = i + 1
            while j < n and not (_is_emoji_char(text[j]) and text[j] not in ("\u200d", "\ufe0f")):
                j += 1
            runs.append((text[i:j], False))
            i = j
    return runs


def has_emoji(text: str) -> bool:
    return any(is_em for _, is_em in split_emoji_runs(text))


def _render_emoji_tile(emoji_str: str, target_px: int):
    efont = _get_emoji_font()
    if not efont:
        return None
    scratch = Image.new("RGBA", (180, 180), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scratch)
    sd.text((20, 20), emoji_str, font=efont, embedded_color=True)
    bbox = scratch.getbbox()
    if not bbox:
        return None
    cropped = scratch.crop(bbox)
    cw, ch = cropped.size
    scale = target_px / max(cw, ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    return cropped.resize((nw, nh), Image.LANCZOS)


def measure_rich_text(draw: ImageDraw.ImageDraw, text: str, font, emoji_px: int) -> int:
    if not has_emoji(text) or not _get_emoji_font():
        return int(draw.textlength(text, font=font))
    total = 0
    for seg, is_em in split_emoji_runs(text):
        if is_em:
            total += emoji_px + 4
        else:
            total += int(draw.textlength(seg, font=font))
    return total


def draw_rich_text(
    img: Image.Image,
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    font,
    fill,
    emoji_px: int,
    stroke_width: int = 0,
    stroke_fill=None,
    shadow_offset: int = 0,
):
    ascent, _ = font.getmetrics()
    cur_x = int(x)
    for seg, is_em in split_emoji_runs(text):
        if is_em and _get_emoji_font():
            tile = _render_emoji_tile(seg, emoji_px)
            if tile:
                ey = int(y + max(0, ascent - tile.size[1]) + 2)
                img.alpha_composite(tile, (cur_x + 2, ey))
                cur_x += emoji_px + 4
        else:
            if shadow_offset:
                draw.text(
                    (cur_x, y + shadow_offset),
                    seg,
                    font=font,
                    fill=(0, 0, 0, 150),
                    stroke_width=stroke_width + 1 if stroke_width else 0,
                    stroke_fill=(0, 0, 0, 150) if stroke_width else None,
                )
            draw.text(
                (cur_x, y),
                seg,
                font=font,
                fill=fill,
                stroke_width=stroke_width,
                stroke_fill=stroke_fill if stroke_width else None,
            )
            cur_x += int(draw.textlength(seg, font=font))


def load_font(size: int, bold: bool = True):
    candidates = (
        [
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/System/Library/Fonts/SFNS.ttf",
        ]
        if bold
        else [
            "/System/Library/Fonts/HelveticaNeue.ttc",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
        ]
    )
    for fp in candidates:
        if os.path.exists(fp):
            try:
                # HelveticaNeue.ttc index 1 is Bold, 0 is Regular
                idx = 1 if (fp.endswith("HelveticaNeue.ttc") and bold) else 0
                return ImageFont.truetype(fp, size=size, index=idx)
            except Exception:
                try:
                    return ImageFont.truetype(fp, size=size)
                except Exception:
                    continue
    return ImageFont.load_default()


def _measure_line(draw: ImageDraw.ImageDraw, text: str, font, emoji_px: int = 0) -> int:
    return measure_rich_text(draw, text, font, emoji_px) if emoji_px else int(draw.textlength(text, font=font))


def _greedy_wrap_words(draw: ImageDraw.ImageDraw, words: list[str], font, max_width: int, emoji_px: int = 0) -> list[list[str]]:
    lines: list[list[str]] = []
    cur: list[str] = []
    for w in words:
        trial = " ".join(cur + [w])
        if _measure_line(draw, trial, font, emoji_px) <= max_width or not cur:
            cur.append(w)
        else:
            lines.append(cur)
            cur = [w]
    if cur:
        lines.append(cur)
    return lines


def _wrap_paragraph_no_widows(draw: ImageDraw.ImageDraw, words: list[str], font, max_width: int, emoji_px: int = 0) -> list[str]:
    if not words:
        return []
    greedy = _greedy_wrap_words(draw, words, font, max_width, emoji_px)
    n_lines = len(greedy)
    if n_lines <= 1 or len(words) <= 2:
        return [" ".join(line) for line in greedy]

    # Precompute valid line widths for every contiguous slice words[i:j].
    n = len(words)
    widths: dict[tuple[int, int], int] = {}
    for i in range(n):
        for j in range(i + 1, n + 1):
            w_px = _measure_line(draw, " ".join(words[i:j]), font, emoji_px)
            if w_px <= max_width or j == i + 1:
                widths[(i, j)] = w_px
            else:
                break

    total_px = _measure_line(draw, " ".join(words), font, emoji_px)
    target_px = total_px / n_lines
    can_avoid_widow = (n - 2, n) in widths

    def solve(target_lines: int, forbid_widow: bool):
        # dp[k][i] = (cost, split_index) to cover words[i:n] in exactly k lines.
        inf = float("inf")
        dp: list[list[tuple[float, int]]] = [[(inf, -1)] * (n + 1) for _ in range(target_lines + 1)]
        dp[0][n] = (0.0, n)
        for k in range(1, target_lines + 1):
            for i in range(n):
                best = (inf, -1)
                for j in range(i + 1, n + 1):
                    if (i, j) not in widths:
                        break
                    if k == 1 and j != n:
                        continue
                    if k == 1 and forbid_widow and (j - i) < 2:
                        continue
                    rem_cost, _ = dp[k - 1][j]
                    if rem_cost == inf:
                        continue
                    lw = widths[(i, j)]
                    # Balance line widths closely around the average; slight bonus for
                    # wider bottom lines (pyramid shape) over top-heavy orphans.
                    diff = lw - target_px
                    cost = diff * diff + rem_cost
                    if k == 1 and (j - i) == 1:
                        cost += 1e9
                    if cost < best[0]:
                        best = (cost, j)
                dp[k][i] = best
        if dp[target_lines][0][0] == inf:
            return None
        out: list[str] = []
        idx = 0
        for k in range(target_lines, 0, -1):
            nxt = dp[k][idx][1]
            out.append(" ".join(words[idx:nxt]))
            idx = nxt
        return out

    # Prefer minimum line count with zero widows; if the penultimate words are too wide
    # to share with the final word in n_lines, allow n_lines + 1 rather than a widow.
    result = solve(n_lines, forbid_widow=can_avoid_widow)
    if result is None and can_avoid_widow:
        result = solve(n_lines + 1, forbid_widow=True)
    if result is None:
        result = solve(n_lines, forbid_widow=False)
    return result or [" ".join(line) for line in greedy]


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font, max_width: int, emoji_px: int = 0):
    """Wrap text into balanced lines with zero single-word widows on the final line."""
    lines: list[str] = []
    for para in str(text).splitlines() or [str(text)]:
        words = para.split()
        if words:
            lines.extend(_wrap_paragraph_no_widows(draw, words, font, max_width, emoji_px))
    return lines


def render_minimal_caption(text: str, out_path: Path, y_center: int = 1170):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(44, bold=True)
    max_text_w = 820
    lines = wrap_text(draw, text, font, max_text_w)

    line_metrics = []
    total_h = 0
    line_gap = 12
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font)
        lw = bbox[2] - bbox[0]
        lh = bbox[3] - bbox[1]
        line_metrics.append((line, lw, lh, bbox[0], bbox[1]))
        total_h += lh
    total_h += line_gap * (len(lines) - 1)

    max_lw = max(m[1] for m in line_metrics)
    pad_x, pad_y = 32, 20
    box_w = max_lw + pad_x * 2
    box_h = total_h + pad_y * 2
    x0 = (W - box_w) // 2
    y0 = y_center - box_h // 2

    # Soft shadow behind pill
    draw.rounded_rectangle(
        [x0, y0 + 4, x0 + box_w, y0 + box_h + 4],
        radius=22,
        fill=(0, 0, 0, 75),
    )
    # Clean dark frosted pill
    draw.rounded_rectangle(
        [x0, y0, x0 + box_w, y0 + box_h],
        radius=22,
        fill=(14, 15, 20, 210),
        outline=(255, 255, 255, 38),
        width=2,
    )

    cur_y = y0 + pad_y
    for line, lw, lh, bx0, by0 in line_metrics:
        tx = (W - lw) // 2 - bx0
        ty = cur_y - by0
        draw.text((tx, ty), line, font=font, fill=(255, 255, 255, 255))
        cur_y += lh + line_gap

    img.save(out_path)


def render_punchy_caption(text: str, out_path: Path, y_center: int = 1160, highlight_words=None):
    highlight_set = {w.lower().strip(".,!?") for w in (highlight_words or [])}
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(54, bold=True)
    emoji_px = 54
    max_text_w = 820
    lines = wrap_text(draw, text, font, max_text_w, emoji_px=emoji_px)

    space_w = draw.textbbox((0, 0), " ", font=font)[2]
    ascent, descent = font.getmetrics()
    line_step = ascent + descent + 10
    total_h = line_step * len(lines)
    cur_y = y_center - total_h // 2

    for line in lines:
        words = line.split()
        word_widths = [measure_rich_text(draw, w, font, emoji_px) for w in words]
        total_lw = sum(word_widths) + space_w * max(0, len(words) - 1)
        cur_x = (W - total_lw) // 2
        for w, ww in zip(words, word_widths):
            is_hi = w.lower().strip(".,!?") in highlight_set
            fill = (255, 110, 165, 255) if is_hi else (255, 255, 255, 255)
            draw_rich_text(
                img,
                draw,
                cur_x,
                cur_y,
                w,
                font,
                fill,
                emoji_px=emoji_px,
                stroke_width=7,
                stroke_fill=(14, 15, 20, 245),
                shadow_offset=4,
            )
            cur_x += ww + space_w
        cur_y += line_step

    img.save(out_path)


def render_badge(label: str, out_path: Path, accent: bool = False, y_top: int = 240, font_size: int = 32):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(font_size, bold=True)
    bbox = draw.textbbox((0, 0), label, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    pad_x = max(26, int(round(font_size * 0.8)))
    pad_y = max(14, int(round(font_size * 0.42)))
    bw = tw + pad_x * 2
    bh = th + pad_y * 2
    x0 = (W - bw) // 2
    y0 = y_top
    rad = bh // 2

    bg = (224, 58, 122, 238) if accent else (14, 15, 20, 212)
    border = (255, 255, 255, 95) if accent else (255, 255, 255, 55)
    draw.rounded_rectangle([x0, y0 + 4, x0 + bw, y0 + bh + 4], radius=rad, fill=(0, 0, 0, 80))
    draw.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=rad, fill=bg, outline=border, width=2)
    draw.text((x0 + pad_x - bbox[0], y0 + pad_y - bbox[1]), label, font=font, fill=(255, 255, 255, 255))
    img.save(out_path)


def render_end_card(title: str, subtitle: str, out_path: Path):
    img = Image.new("RGBA", (W, H), (14, 15, 20, 215))
    draw = ImageDraw.Draw(img)
    badge_font = load_font(36, bold=True)
    title_font = load_font(62, bold=True)
    sub_font = load_font(36, bold=False)

    # Top pill
    b_text = "5 / 5"
    bb = draw.textbbox((0, 0), b_text, font=badge_font)
    bw, bh = bb[2] - bb[0] + 56, bb[3] - bb[1] + 26
    bx0, by0 = (W - bw) // 2, 760
    draw.rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=bh // 2, fill=(224, 58, 122, 240))
    draw.text((bx0 + 28 - bb[0], by0 + 13 - bb[1]), b_text, font=badge_font, fill=(255, 255, 255, 255))

    lines = wrap_text(draw, title, title_font, 860)
    cur_y = 890
    for line in lines:
        tb = draw.textbbox((0, 0), line, font=title_font)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        draw.text(((W - tw) // 2 - tb[0], cur_y - tb[1]), line, font=title_font, fill=(255, 255, 255, 255))
        cur_y += th + 18

    if subtitle:
        sub_lines = wrap_text(draw, subtitle, sub_font, 820)
        cur_y += 28
        for sline in sub_lines:
            sb = draw.textbbox((0, 0), sline, font=sub_font)
            sw, sh = sb[2] - sb[0], sb[3] - sb[1]
            draw.text(((W - sw) // 2 - sb[0], cur_y - sb[1]), sline, font=sub_font, fill=(210, 214, 224, 235))
            cur_y += sh + 12

    img.save(out_path)


def render_hook_banner(text: str, out_path: Path, style: str = "dark", font_size: int = 58, y_top: int = 230):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(font_size, bold=True)
    emoji_px = font_size
    max_text_w = 880
    lines = wrap_text(draw, text, font, max_text_w, emoji_px=emoji_px)

    ascent, descent = font.getmetrics()
    line_step = ascent + descent + 10
    total_h = line_step * len(lines) - 10
    line_widths = [measure_rich_text(draw, line, font, emoji_px) for line in lines]
    max_lw = max(line_widths)

    pad_x, pad_y = 42, 28
    box_w = max_lw + pad_x * 2
    box_h = total_h + pad_y * 2
    x0 = (W - box_w) // 2
    y0 = y_top

    if style == "light":
        # Classic native TikTok / Reels crisp white hook card with bold black text
        draw.rounded_rectangle([x0, y0 + 8, x0 + box_w, y0 + box_h + 8], radius=28, fill=(0, 0, 0, 95))
        draw.rounded_rectangle([x0, y0, x0 + box_w, y0 + box_h], radius=28, fill=(255, 255, 255, 245))
        text_fill = (16, 17, 22, 255)
    else:
        # Sleek dark frosted founder card with subtle brand accent top bar
        draw.rounded_rectangle([x0, y0 + 8, x0 + box_w, y0 + box_h + 8], radius=26, fill=(0, 0, 0, 105))
        draw.rounded_rectangle(
            [x0, y0, x0 + box_w, y0 + box_h],
            radius=26,
            fill=(14, 15, 20, 228),
            outline=(255, 255, 255, 48),
            width=2,
        )
        bar_w = min(140, box_w // 3)
        draw.rounded_rectangle(
            [(W - bar_w) // 2, y0 + 10, (W + bar_w) // 2, y0 + 16],
            radius=3,
            fill=(224, 58, 122, 255),
        )
        text_fill = (255, 255, 255, 255)

    cur_y = y0 + pad_y + (6 if style != "light" else 0)
    for line, lw in zip(lines, line_widths):
        tx = (W - lw) // 2
        draw_rich_text(img, draw, tx, cur_y, line, font, text_fill, emoji_px=emoji_px)
        cur_y += line_step

    img.save(out_path)


# The seven segments of a digit, named the way they are named on a display.
SEGMENTS = {
    "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc",
    "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
}


def _seg_digit(draw, ch, x, y, w, h, t, color):
    """Draw one seven-segment glyph inside the cell (x, y, w, h)."""
    segs = SEGMENTS.get(ch)
    if not segs:
        return
    mid = y + h / 2.0
    gap = t * 0.22

    def hseg(yy):
        draw.rectangle([x + gap, yy - t / 2, x + w - gap, yy + t / 2], fill=color)

    def vseg(xx, y0, y1):
        draw.rectangle([xx - t / 2, y0 + gap, xx + t / 2, y1 - gap], fill=color)

    if "a" in segs:
        hseg(y + t / 2)
    if "g" in segs:
        hseg(mid)
    if "d" in segs:
        hseg(y + h - t / 2)
    if "f" in segs:
        vseg(x + t / 2, y + t / 2, mid)
    if "b" in segs:
        vseg(x + w - t / 2, y + t / 2, mid)
    if "e" in segs:
        vseg(x + t / 2, mid, y + h - t / 2)
    if "c" in segs:
        vseg(x + w - t / 2, mid, y + h - t / 2)


def render_prop_countdown(label: str, out_path: Path, box, color=(255, 42, 58, 255), pad=(14, 20, 14, 20)):
    """Draw a working countdown over a physical prop's own display.

    A video model asked to show a timer produces digits that count to nothing.
    The prop stays in the shot and its display is repainted with a real
    seven-segment countdown, measured to the prop's own pixel box so the
    digits land on the display rather than near it.

    `box` is (x0, y0, x1, y1) in the 1080x1920 canvas.
    """
    x0, y0, x1, y1 = [int(v) for v in box]
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad_l, pad_t, pad_r, pad_b = pad
    # Mask the prop's own digits with a dark panel, the way a real display looks.
    draw.rounded_rectangle(
        [x0 - pad_l, y0 - pad_t, x1 + pad_r, y1 + pad_b],
        radius=10,
        fill=(6, 6, 8, 238),
    )

    width = x1 - x0
    height = y1 - y0
    t = max(4, int(height * 0.17))
    gap = t * 0.7
    colon_w = t * 1.6
    digits = [c for c in label if c.isdigit()]
    n_dig = max(1, len(digits))
    glyph_w = max(8, int((width - colon_w - gap * (n_dig + 1)) / n_dig))

    total = glyph_w * n_dig + colon_w + gap * (n_dig + 1)
    cursor = x0 + (width - total) / 2.0
    seen_colon = False
    for ch in label:
        if ch == ":":
            cy = y0 + height * 0.28
            r = t * 0.52
            draw.ellipse([cursor + colon_w / 2 - r, cy - r, cursor + colon_w / 2 + r, cy + r], fill=color)
            draw.ellipse(
                [cursor + colon_w / 2 - r, y0 + height * 0.70 - r,
                 cursor + colon_w / 2 + r, y0 + height * 0.70 + r],
                fill=color,
            )
            cursor += colon_w + gap
            seen_colon = True
            continue
        _seg_digit(draw, ch, cursor, y0, glyph_w, height, t, color)
        cursor += glyph_w + gap
        if not seen_colon and cursor > x0 + width * 0.45:
            cursor += colon_w

    img.save(out_path)


def render_countdown_frame(seconds_left: int, out_path: Path, y_top: int = 345, x_center: int = 540):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    mins = max(0, seconds_left) // 60
    secs = max(0, seconds_left) % 60
    label = f"{mins:02d}:{secs:02d}"
    font = load_font(44, bold=True)
    bbox = draw.textbbox((0, 0), "00:00", font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    dot_d = 16
    pad_x, pad_y = 26, 14
    bw = dot_d + 16 + tw + pad_x * 2
    bh = max(dot_d, th) + pad_y * 2
    x0 = x_center - bw // 2
    y0 = y_top
    rad = bh // 2

    urgent = seconds_left <= 10
    bg = (210, 32, 68, 240) if urgent else (14, 15, 20, 224)
    border = (255, 255, 255, 165) if urgent else (255, 90, 145, 160)
    dot_col = (255, 255, 255, 255) if urgent else (255, 68, 108, 255)

    draw.rounded_rectangle([x0, y0 + 5, x0 + bw, y0 + bh + 5], radius=rad, fill=(0, 0, 0, 95))
    draw.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=rad, fill=bg, outline=border, width=2)
    dx = x0 + pad_x
    dy = y0 + (bh - dot_d) // 2
    draw.ellipse([dx, dy, dx + dot_d, dy + dot_d], fill=dot_col)
    tx = dx + dot_d + 16
    tb = draw.textbbox((0, 0), label, font=font)
    ty = y0 + (bh - (tb[3] - tb[1])) // 2 - tb[1]
    draw.text((tx - tb[0], ty), label, font=font, fill=(255, 255, 255, 255))
    img.save(out_path)


def render_progressive_list_step(items, visible_count: int, out_path: Path, x_left: int = 40, y_top: int = 735, max_w: int = 470):
    """Render items[0:visible_count] stacked cleanly inside the TikTok-safe zone (above y=1280)."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    num_font = load_font(26, bold=True)
    text_font = load_font(27, bold=True)
    sub_font = load_font(19, bold=False)

    cur_y = y_top
    row_gap = 9
    for idx in range(visible_count):
        item = items[idx]
        is_latest = (idx == visible_count - 1)
        is_accent = bool(item.get("accent", False))
        label = item["text"]
        sub = item.get("sub", "")

        pad_x, pad_y = 14, 10
        circle_d = 38
        inner_text_x = x_left + pad_x + circle_d + 12
        tb = draw.textbbox((0, 0), label, font=text_font)
        tw = tb[2] - tb[0]
        th = tb[3] - tb[1]
        sub_h = 0
        sub_w = 0
        if sub:
            sb = draw.textbbox((0, 0), sub, font=sub_font)
            sub_w = sb[2] - sb[0]
            sub_h = (sb[3] - sb[1]) + 6

        content_h = max(circle_d, th + sub_h)
        row_h = content_h + pad_y * 2
        row_w = min(max_w, max(tw, sub_w) + pad_x * 2 + circle_d + 22)

        if is_accent:
            bg = (224, 58, 122, 238) if is_latest else (186, 46, 102, 224)
            border = (255, 255, 255, 160) if is_latest else (255, 255, 255, 70)
            circ_bg = (255, 255, 255, 245)
            circ_fg = (200, 42, 104, 255)
            sub_fg = (255, 230, 240, 245)
        else:
            bg = (16, 17, 23, 228) if is_latest else (16, 17, 23, 188)
            border = (255, 255, 255, 135) if is_latest else (255, 255, 255, 45)
            circ_bg = (255, 255, 255, 235) if is_latest else (255, 255, 255, 180)
            circ_fg = (16, 17, 23, 255)
            sub_fg = (200, 206, 218, 230)

        # Shadow + pill row
        draw.rounded_rectangle([x_left, cur_y + 4, x_left + row_w, cur_y + row_h + 4], radius=18, fill=(0, 0, 0, 85))
        draw.rounded_rectangle([x_left, cur_y, x_left + row_w, cur_y + row_h], radius=18, fill=bg, outline=border, width=2)

        # Number circle
        cx0 = x_left + pad_x
        cy0 = cur_y + (row_h - circle_d) // 2
        draw.ellipse([cx0, cy0, cx0 + circle_d, cy0 + circle_d], fill=circ_bg)
        num_str = str(idx + 1)
        nb = draw.textbbox((0, 0), num_str, font=num_font)
        nw, nh = nb[2] - nb[0], nb[3] - nb[1]
        draw.text((cx0 + (circle_d - nw) // 2 - nb[0], cy0 + (circle_d - nh) // 2 - nb[1]), num_str, font=num_font, fill=circ_fg)

        # Label + optional subtitle
        ty = cur_y + (row_h - (th + sub_h)) // 2
        draw.text((inner_text_x - tb[0], ty - tb[1]), label, font=text_font, fill=(255, 255, 255, 255))
        if sub:
            sb = draw.textbbox((0, 0), sub, font=sub_font)
            draw.text((inner_text_x - sb[0], ty + th + 6 - sb[1]), sub, font=sub_font, fill=sub_fg)

        cur_y += row_h + row_gap

    img.save(out_path)


def render_cta_card(headline: str, subline: str, button_text: str, kicker: str, out_path: Path):
    img = Image.new("RGBA", (W, H), (12, 13, 18, 228))
    draw = ImageDraw.Draw(img)
    kicker_font = load_font(32, bold=True)
    head_font = load_font(64, bold=True)
    sub_font = load_font(36, bold=False)
    btn_font = load_font(44, bold=True)

    cur_y = 670
    if kicker:
        kb = draw.textbbox((0, 0), kicker, font=kicker_font)
        kw, kh = kb[2] - kb[0], kb[3] - kb[1]
        kp_w, kp_h = kw + 48, kh + 22
        kx0 = (W - kp_w) // 2
        draw.rounded_rectangle(
            [kx0, cur_y, kx0 + kp_w, cur_y + kp_h],
            radius=kp_h // 2,
            fill=(30, 22, 32, 245),
            outline=(224, 58, 122, 220),
            width=2,
        )
        draw.text((kx0 + 24 - kb[0], cur_y + 11 - kb[1]), kicker, font=kicker_font, fill=(255, 130, 178, 255))
        cur_y += kp_h + 44

    lines = wrap_text(draw, headline, head_font, 880)
    h_asc, h_desc = head_font.getmetrics()
    h_step = h_asc + h_desc + 10
    for line in lines:
        lw = int(draw.textlength(line, font=head_font))
        draw.text(((W - lw) // 2, cur_y), line, font=head_font, fill=(255, 255, 255, 255))
        cur_y += h_step

    if subline:
        cur_y += 16
        sub_lines = wrap_text(draw, subline, sub_font, 840)
        s_asc, s_desc = sub_font.getmetrics()
        s_step = s_asc + s_desc + 8
        for sline in sub_lines:
            sw = int(draw.textlength(sline, font=sub_font))
            draw.text(((W - sw) // 2, cur_y), sline, font=sub_font, fill=(205, 210, 222, 235))
            cur_y += s_step

    if button_text:
        cur_y += 52
        bb = draw.textbbox((0, 0), button_text, font=btn_font)
        bw, bh = bb[2] - bb[0] + 84, bb[3] - bb[1] + 38
        bx0 = (W - bw) // 2
        draw.rounded_rectangle([bx0, cur_y + 8, bx0 + bw, cur_y + bh + 8], radius=bh // 2, fill=(0, 0, 0, 120))
        draw.rounded_rectangle([bx0, cur_y, bx0 + bw, cur_y + bh], radius=bh // 2, fill=(224, 58, 122, 255))
        draw.text((bx0 + 42 - bb[0], cur_y + 19 - bb[1]), button_text, font=btn_font, fill=(255, 255, 255, 255))

    img.save(out_path)


def main():
    if len(sys.argv) < 2:
        print("Usage: python3 assemble-ugc.py <edit-plan.json>", file=sys.stderr)
        sys.exit(2)

    plan_path = Path(sys.argv[1]).resolve()
    plan = json.loads(plan_path.read_text())
    segments = plan.get("segments")  # optional [{ video, start, end }, ...] stitched jump-cut clips
    src_video = str(Path(plan["sourceVideo"]).resolve()) if plan.get("sourceVideo") else None
    out_video = str(Path(plan["outputVideo"]).resolve())
    trim_start = float(plan.get("trimStart", 0.0))
    trim_end = float(plan.get("trimEnd", 0.0))
    loop_split = plan.get("loopSplit")  # float seconds inside sourceVideo: [loopSplit..trimEnd] then [trimStart..loopSplit]
    loop_bridge = plan.get("loopBridge")  # { video, start, split, end }: [bridge split..end] + [source trimStart..trimEnd] + [bridge start..split]
    if segments:
        clip_dur = sum(float(seg["end"]) - float(seg["start"]) for seg in segments)
    elif loop_bridge:
        clip_dur = (float(loop_bridge["end"]) - float(loop_bridge["start"])) + (trim_end - trim_start)
    else:
        clip_dur = trim_end - trim_start
    cta_card = plan.get("ctaCard")  # { duration, kicker, headline, subline, button }
    cta_dur = float(cta_card["duration"]) if cta_card else 0.0
    out_dur = clip_dur + cta_dur
    caption_style = plan.get("captionStyle", "minimal")
    highlight_words = plan.get("highlightWords", [])
    captions = plan.get("captions", [])
    cutaway = plan.get("cutaway")  # { asset, start, end }
    cutaways = plan.get("cutaways", [])  # [{ asset, start, end }]
    if cutaway:
        cutaways = [cutaway] + list(cutaways)
    badges = plan.get("badges", [])  # [{ start, end, text, accent }]
    hook_banner = plan.get("hookBanner")  # { start, end, text, style, fontSize, yTop }
    countdown = plan.get("countdown")  # { start, end, fromSeconds, yTop, xCenter }
    prog_list = plan.get("progressiveList")  # { xLeft, yTop, maxW, end, items: [{start, text, sub, accent}] }
    end_card = plan.get("endCard")  # { start, end, title, subtitle }

    with tempfile.TemporaryDirectory(prefix="ugc-assemble-") as tmp:
        tmp_dir = Path(tmp)
        inputs = []
        tpad_part = f",tpad=stop_mode=clone:stop_duration={cta_dur:.3f}" if cta_dur > 0 else ""
        norm_v = f"fps=24,scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1"
        filter_parts = []
        in_idx = 0

        if segments:
            concat_inputs = []
            for si, seg in enumerate(segments):
                seg_vid = str(Path(seg["video"]).resolve())
                s_start = float(seg["start"])
                s_end = float(seg["end"])
                inputs += ["-i", seg_vid]
                filter_parts += [
                    f"[{in_idx}:v]trim={s_start:.3f}:{s_end:.3f},setpts=PTS-STARTPTS,{norm_v}[sgv{si}]",
                    f"[{in_idx}:a]atrim={s_start:.3f}:{s_end:.3f},asetpts=PTS-STARTPTS[sga{si}]",
                ]
                concat_inputs.append(f"[sgv{si}][sga{si}]")
                in_idx += 1
            filter_parts += [
                f"{''.join(concat_inputs)}concat=n={len(segments)}:v=1:a=1[base_raw][a_raw]",
                f"[base_raw]setpts=PTS-STARTPTS{tpad_part}[base]",
            ]
            audio_src = "a_raw"
        else:
            inputs += ["-i", src_video]
            in_idx = 1
            if loop_bridge:
                bridge_video = str(Path(loop_bridge["video"]).resolve())
                b_start = float(loop_bridge["start"])
                b_split = float(loop_bridge["split"])
                b_end = float(loop_bridge["end"])
                # Use two separate decoder inputs for Segment 1 and Segment 3 to avoid
                # FFmpeg concat buffer deadlocks when reusing one decoder across concat legs.
                inputs += ["-i", bridge_video, "-i", bridge_video]
                b1_idx = in_idx
                b3_idx = in_idx + 1
                in_idx += 2
                # Segment 1 (0:00): second half of bridge [split..end]
                # Segment 2 (body): main video [trimStart..trimEnd]
                # Segment 3 (end):  first half of bridge [start..split] -> wraps seamlessly to Segment 1!
                filter_parts += [
                    f"[{b1_idx}:v]trim={b_split:.3f}:{b_end:.3f},setpts=PTS-STARTPTS,{norm_v}[bv1]",
                    f"[{b1_idx}:a]atrim={b_split:.3f}:{b_end:.3f},asetpts=PTS-STARTPTS[ba1]",
                    f"[0:v]trim={trim_start:.3f}:{trim_end:.3f},setpts=PTS-STARTPTS,{norm_v}[mv2]",
                    f"[0:a]atrim={trim_start:.3f}:{trim_end:.3f},asetpts=PTS-STARTPTS[ma2]",
                    f"[{b3_idx}:v]trim={b_start:.3f}:{b_split:.3f},setpts=PTS-STARTPTS,{norm_v}[bv3]",
                    f"[{b3_idx}:a]atrim={b_start:.3f}:{b_split:.3f},asetpts=PTS-STARTPTS[ba3]",
                    f"[bv1][ba1][mv2][ma2][bv3][ba3]concat=n=3:v=1:a=1[base_raw][a_raw]",
                    f"[base_raw]setpts=PTS-STARTPTS{tpad_part}[base]",
                ]
                audio_src = "a_raw"
            elif loop_split is not None:
                ls = float(loop_split)
                inputs += ["-i", src_video]
                s2_idx = in_idx
                in_idx += 1
                filter_parts += [
                    f"[0:v]trim={ls:.3f}:{trim_end:.3f},setpts=PTS-STARTPTS,{norm_v}[sv1]",
                    f"[0:a]atrim={ls:.3f}:{trim_end:.3f},asetpts=PTS-STARTPTS[sa1]",
                    f"[{s2_idx}:v]trim={trim_start:.3f}:{ls:.3f},setpts=PTS-STARTPTS,{norm_v}[sv2]",
                    f"[{s2_idx}:a]atrim={trim_start:.3f}:{ls:.3f},asetpts=PTS-STARTPTS[sa2]",
                    f"[sv1][sa1][sv2][sa2]concat=n=2:v=1:a=1[base_raw][a_raw]",
                    f"[base_raw]setpts=PTS-STARTPTS{tpad_part}[base]",
                ]
                audio_src = "a_raw"
            else:
                filter_parts.append(
                    f"[0:v]trim={trim_start:.3f}:{trim_end:.3f},setpts=PTS-STARTPTS,{norm_v}{tpad_part}[base]"
                )
                audio_src = None

        cur_v = "base"

        # Optional real HUD / proof cutaways (supports PNG stills and MP4 clips)
        for cwi, cw in enumerate(cutaways):
            cw_asset = str(Path(cw["asset"]).resolve())
            c_start = float(cw["start"])
            c_end = min(float(cw["end"]), clip_dur)
            c_dur = max(0.05, c_end - c_start)
            is_image = cw_asset.lower().endswith((".png", ".jpg", ".jpeg", ".webp"))
            if is_image:
                inputs += ["-loop", "1", "-i", cw_asset]
                filter_parts.append(
                    f"[{in_idx}:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1[cw{cwi}]"
                )
                next_v = f"v_cw{cwi}"
                filter_parts.append(
                    f"[{cur_v}][cw{cwi}]overlay=0:0:shortest=1:enable='between(t,{c_start:.3f},{c_end:.3f})'[{next_v}]"
                )
            else:
                inputs += ["-stream_loop", "-1", "-i", cw_asset]
                filter_parts.append(
                    f"[{in_idx}:v]trim=0:{c_dur:.3f},setpts=PTS-STARTPTS+{c_start:.3f}/TB,fps=24,"
                    f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},setsar=1[cw{cwi}]"
                )
                next_v = f"v_cw{cwi}"
                filter_parts.append(
                    f"[{cur_v}][cw{cwi}]overlay=0:0:enable='between(t,{c_start:.3f},{c_end:.3f})'[{next_v}]"
                )
            cur_v = next_v
            in_idx += 1

        # Optional big hook banner at the start
        if hook_banner:
            h_png = tmp_dir / "hook_banner.png"
            render_hook_banner(
                hook_banner["text"],
                h_png,
                style=hook_banner.get("style", "dark"),
                font_size=int(hook_banner.get("fontSize", 58)),
                y_top=int(hook_banner.get("yTop", 220)),
            )
            inputs += ["-loop", "1", "-i", str(h_png)]
            h_s = float(hook_banner["start"])
            h_e = min(float(hook_banner["end"]), clip_dur)
            next_v = "v_hook"
            filter_parts.append(
                f"[{cur_v}][{in_idx}:v]overlay=0:0:shortest=1:enable='between(t,{h_s:.3f},{h_e:.3f})'[{next_v}]"
            )
            cur_v = next_v
            in_idx += 1

        # Optional synced digital countdown badge (1fps PNG sequence overlaid via one input)
        if countdown:
            cd_start = float(countdown.get("start", 0.0))
            cd_end = min(float(countdown.get("end", clip_dur)), clip_dur)
            cd_from = int(countdown.get("fromSeconds", 60))
            cd_y = int(countdown.get("yTop", 345))
            cd_x = int(countdown.get("xCenter", 540))
            total_steps = max(2, int(math.ceil(cd_end - cd_start)) + 2)
            for idx_s in range(total_steps):
                sec_left = max(0, cd_from - idx_s)
                render_countdown_frame(sec_left, tmp_dir / f"cd_{idx_s:03d}.png", y_top=cd_y, x_center=cd_x)
            inputs += ["-framerate", "1", "-i", str(tmp_dir / "cd_%03d.png")]
            filter_parts.append(
                f"[{in_idx}:v]setpts=PTS-STARTPTS+{cd_start:.3f}/TB[cd_vid]"
            )
            next_v = "v_cd"
            filter_parts.append(
                f"[{cur_v}][cd_vid]overlay=0:0:eof_action=pass:enable='between(t,{cd_start:.3f},{cd_end:.3f})'[{next_v}]"
            )
            cur_v = next_v
            in_idx += 1

        # Optional working countdown painted onto a physical prop's own display.
        # A model asked to show a timer counts to nothing, so the prop stays in
        # the shot and its display is repainted with a real seven-segment
        # countdown, measured to the prop's own pixel box.
        prop_countdown = plan.get("propCountdown")
        if prop_countdown and prop_countdown.get("windows"):
            pc_from = int(prop_countdown.get("fromSeconds", 60))
            for wi, win in enumerate(prop_countdown["windows"]):
                w_start = float(win["start"])
                w_end = min(float(win["end"]), clip_dur)
                if w_end <= w_start:
                    continue
                steps = max(2, int(math.ceil(w_end - w_start)) + 2)
                base = int(math.floor(w_start))
                for k in range(steps):
                    sec_left = max(0, pc_from - (base + k))
                    render_prop_countdown(
                        f"{sec_left // 60:02d}:{sec_left % 60:02d}",
                        tmp_dir / f"pc_{wi:02d}_{k:03d}.png",
                        win["box"],
                    )
                inputs += ["-framerate", "1", "-i", str(tmp_dir / f"pc_{wi:02d}_%03d.png")]
                filter_parts.append(
                    f"[{in_idx}:v]setpts=PTS-STARTPTS+{w_start:.3f}/TB[pc_vid{wi}]"
                )
                next_v = f"v_pc{wi}"
                filter_parts.append(
                    f"[{cur_v}][pc_vid{wi}]overlay=0:0:eof_action=pass:"
                    f"enable='between(t,{w_start:.3f},{w_end:.3f})'[{next_v}]"
                )
                cur_v = next_v
                in_idx += 1

        # Optional top badges (e.g. listicle 1/5 .. 5/5)
        for bi, badge in enumerate(badges):
            b_png = tmp_dir / f"badge_{bi:02d}.png"
            render_badge(
                badge["text"],
                b_png,
                accent=bool(badge.get("accent", False)),
                y_top=int(badge.get("yTop", 220)),
                font_size=int(badge.get("fontSize", 32)),
            )
            inputs += ["-loop", "1", "-i", str(b_png)]
            b_start = float(badge["start"])
            b_end = min(float(badge["end"]), clip_dur)
            next_v = f"v_b{bi}"
            filter_parts.append(
                f"[{cur_v}][{in_idx}:v]overlay=0:0:shortest=1:enable='between(t,{b_start:.3f},{b_end:.3f})'[{next_v}]"
            )
            cur_v = next_v
            in_idx += 1

        # Optional progressive stacking list (items appear one after another and stay on screen)
        if prog_list and prog_list.get("items"):
            p_items = prog_list["items"]
            p_end_all = min(float(prog_list.get("end", clip_dur)), clip_dur)
            for pi in range(len(p_items)):
                p_png = tmp_dir / f"plist_{pi:02d}.png"
                render_progressive_list_step(
                    p_items,
                    pi + 1,
                    p_png,
                    x_left=int(prog_list.get("xLeft", 410)),
                    y_top=int(prog_list.get("yTop", 1120)),
                    max_w=int(prog_list.get("maxW", 620)),
                )
                inputs += ["-loop", "1", "-i", str(p_png)]
                p_s = float(p_items[pi]["start"])
                p_e = float(p_items[pi + 1]["start"]) if (pi + 1 < len(p_items)) else p_end_all
                p_e = min(p_e, clip_dur)
                next_v = f"v_pl{pi}"
                filter_parts.append(
                    f"[{cur_v}][{in_idx}:v]overlay=0:0:shortest=1:enable='between(t,{p_s:.3f},{p_e:.3f})'[{next_v}]"
                )
                cur_v = next_v
                in_idx += 1

        # Burned-in captions
        for ci, cap in enumerate(captions):
            c_png = tmp_dir / f"cap_{ci:02d}.png"
            if caption_style == "punchy":
                render_punchy_caption(cap["text"], c_png, y_center=int(plan.get("captionY", 1160)), highlight_words=highlight_words)
            else:
                render_minimal_caption(cap["text"], c_png, y_center=int(plan.get("captionY", 1170)))
            inputs += ["-loop", "1", "-i", str(c_png)]
            s = float(cap["start"])
            e = min(float(cap["end"]), clip_dur)
            next_v = f"v_c{ci}"
            filter_parts.append(
                f"[{cur_v}][{in_idx}:v]overlay=0:0:shortest=1:enable='between(t,{s:.3f},{e:.3f})'[{next_v}]"
            )
            cur_v = next_v
            in_idx += 1

        # Optional end card overlay inside clip
        if end_card:
            ec_png = tmp_dir / "end_card.png"
            render_end_card(end_card["title"], end_card.get("subtitle", ""), ec_png)
            inputs += ["-loop", "1", "-i", str(ec_png)]
            ec_s = float(end_card["start"])
            ec_e = min(float(end_card["end"]), clip_dur)
            next_v = "v_endcard"
            filter_parts.append(
                f"[{cur_v}][{in_idx}:v]overlay=0:0:shortest=1:enable='between(t,{ec_s:.3f},{ec_e:.3f})'[{next_v}]"
            )
            cur_v = next_v
            in_idx += 1

        # Optional appended CTA end card (holds darkened last frame + branded CTA)
        if cta_card and cta_dur > 0:
            cta_png = tmp_dir / "cta_card.png"
            render_cta_card(
                cta_card["headline"],
                cta_card.get("subline", ""),
                cta_card.get("button", ""),
                cta_card.get("kicker", ""),
                cta_png,
            )
            inputs += ["-loop", "1", "-i", str(cta_png)]
            next_v = "v_cta"
            filter_parts.append(
                f"[{cur_v}][{in_idx}:v]overlay=0:0:shortest=1:enable='between(t,{clip_dur:.3f},{out_dur:.3f})'[{next_v}]"
            )
            cur_v = next_v
            in_idx += 1

        if audio_src:
            # For split-clip seamless loops, omit end-fade so the audio breath wraps seamlessly to 0:00
            filter_parts.append(
                f"[{audio_src}]asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11[aout]"
            )
        else:
            audio_end = float(plan.get("audioTrimEnd", trim_end))
            # The end fade exists to kill a click, not to shorten a word. A take
            # whose last word lands on the cut needs a longer audio tail than
            # the fade length, or the fade eats the word.
            fade_dur = float(plan.get("audioFadeDuration", 0.15))
            audio_dur = audio_end - trim_start
            if audio_dur < out_dur:
                a_fade = max(0.0, audio_dur - fade_dur)
                fade_part = f"afade=t=out:st={a_fade:.3f}:d={fade_dur:.3f}," if fade_dur > 0 else ""
                filter_parts.append(
                    f"[0:a]atrim={trim_start:.3f}:{audio_end:.3f},asetpts=PTS-STARTPTS,"
                    f"loudnorm=I=-16:TP=-1.5:LRA=11,"
                    f"{fade_part}"
                    f"apad=whole_dur={out_dur:.3f}[aout]"
                )
            else:
                fade_start = max(0.0, out_dur - fade_dur)
                fade_part = f",afade=t=out:st={fade_start:.3f}:d={fade_dur:.3f}" if fade_dur > 0 else ""
                filter_parts.append(
                    f"[0:a]atrim={trim_start:.3f}:{trim_end:.3f},asetpts=PTS-STARTPTS,"
                    f"loudnorm=I=-16:TP=-1.5:LRA=11"
                    f"{fade_part}[aout]"
                )

        cmd = [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            *inputs,
            "-filter_complex",
            ";".join(filter_parts),
            "-map",
            f"[{cur_v}]",
            "-map",
            "[aout]",
            "-t",
            f"{out_dur:.3f}",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "18",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-movflags",
            "+faststart",
            out_video,
        ]
        print(f"Rendering {out_video} ({out_dur:.2f}s)...")
        subprocess.run(cmd, check=True)
        print(f"Done: {out_video}")


if __name__ == "__main__":
    main()
