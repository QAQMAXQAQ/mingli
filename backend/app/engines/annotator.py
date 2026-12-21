from __future__ import annotations

import base64
import io
import os
from typing import Any

from PIL import Image, ImageDraw, ImageFont, ImageOps


def _load_cjk_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        os.environ.get("FONT_PATH", ""),
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/simhei.ttf",
        "C:/Windows/Fonts/simsun.ttc",
    ]
    for path in candidates:
        if path and os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def normalize_image_in_memory(image_bytes: bytes, max_side: int = 1280) -> tuple[bytes, int, int]:
    """Fix EXIF orientation, resize long side to <= max_side, return JPEG bytes purely in memory."""
    with Image.open(io.BytesIO(image_bytes)) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        w, h = img.size
        if max(w, h) > max_side:
            scale = max_side / float(max(w, h))
            img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
            w, h = img.size
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=85, optimize=True)
        return out.getvalue(), w, h


def _layout_column_y(
    items: list[dict[str, Any]],
    min_y: int,
    max_y: int,
    min_gap: int,
) -> list[int]:
    """Resolve non-overlapping vertical label positions in a single column."""
    if not items:
        return []
    ys = [max(min_y, min(max_y, int(item["py"]))) for item in items]

    # Forward pass: push down overlapping items
    for i in range(1, len(ys)):
        if ys[i] < ys[i - 1] + min_gap:
            ys[i] = ys[i - 1] + min_gap

    # Backward pass: pull up if exceeding max_y
    if ys[-1] > max_y:
        ys[-1] = max_y
        for i in range(len(ys) - 2, -1, -1):
            if ys[i] > ys[i + 1] - min_gap:
                ys[i] = max(min_y, ys[i + 1] - min_gap)

    return ys


def annotate_image_in_memory(
    image_bytes: bytes,
    annotations: list[dict[str, Any]],
) -> str:
    """
    Draw non-overlapping left/right column callout labels with leader lines and solid anchor dots
    on the original photo purely in memory (BytesIO), returning base64 JPEG.
    Never writes any user photo to disk.
    """
    with Image.open(io.BytesIO(image_bytes)) as src:
        base_img = ImageOps.exif_transpose(src).convert("RGB")
        img_w, img_h = base_img.size

    # Side margins for clean non-overlapping label columns
    side_margin = max(210, int(img_w * 0.28))
    top_pad = 24
    bottom_pad = 24
    canvas_w = img_w + side_margin * 2
    canvas_h = img_h + top_pad + bottom_pad

    canvas = Image.new("RGB", (canvas_w, canvas_h), (18, 20, 28))
    canvas.paste(base_img, (side_margin, top_pad))
    draw = ImageDraw.Draw(canvas)

    # Subtle border around the photo
    draw.rectangle(
        [side_margin - 1, top_pad - 1, side_margin + img_w, top_pad + img_h],
        outline=(74, 82, 108),
        width=2,
    )

    font_size = max(16, min(22, int(img_h * 0.024)))
    font = _load_cjk_font(font_size)
    box_h = font_size + 18
    min_gap = box_h + 12

    left_items: list[dict[str, Any]] = []
    right_items: list[dict[str, Any]] = []

    for idx, ann in enumerate(annotations):
        xy = ann.get("anchor_xy") or [500, 500]
        nx = max(0.0, min(1000.0, float(xy[0])))
        ny = max(0.0, min(1000.0, float(xy[1])))
        px = side_margin + int((nx / 1000.0) * img_w)
        py = top_pad + int((ny / 1000.0) * img_h)
        entry = {
            "index": idx + 1,
            "label": str(ann.get("label", f"特征{idx + 1}"))[:16],
            "px": px,
            "py": py,
        }
        if nx < 500.0:
            left_items.append(entry)
        else:
            right_items.append(entry)

    left_items.sort(key=lambda item: item["py"])
    right_items.sort(key=lambda item: item["py"])

    min_y = top_pad + box_h // 2 + 4
    max_y = top_pad + img_h - box_h // 2 - 4

    left_ys = _layout_column_y(left_items, min_y, max_y, min_gap)
    right_ys = _layout_column_y(right_items, min_y, max_y, min_gap)

    line_color = (242, 198, 98)
    dot_fill = (242, 198, 98)
    dot_ring = (24, 26, 36)
    pill_fill = (32, 37, 54)
    pill_outline = (242, 198, 98)
    text_color = (246, 244, 238)

    def _draw_callout(item: dict[str, Any], label_y: int, is_left: bool) -> None:
        text = f"{item['index']}. {item['label']}"
        bbox = draw.textbbox((0, 0), text, font=font)
        tw = bbox[2] - bbox[0]
        pill_w = min(side_margin - 24, tw + 24)

        if is_left:
            box_x2 = side_margin - 14
            box_x1 = max(10, box_x2 - pill_w)
            elbow_x = side_margin - 6
            start_x = box_x2
        else:
            box_x1 = side_margin + img_w + 14
            box_x2 = min(canvas_w - 10, box_x1 + pill_w)
            elbow_x = side_margin + img_w + 6
            start_x = box_x1

        box_y1 = label_y - box_h // 2
        box_y2 = label_y + box_h // 2

        # Leader line: label edge -> elbow -> anchor point
        draw.line([(start_x, label_y), (elbow_x, label_y), (item["px"], item["py"])], fill=line_color, width=2)

        # Anchor dot with dark outer ring for contrast on any skin tone
        r_outer = 7
        r_inner = 4
        draw.ellipse(
            [item["px"] - r_outer, item["py"] - r_outer, item["px"] + r_outer, item["py"] + r_outer],
            fill=dot_ring,
        )
        draw.ellipse(
            [item["px"] - r_inner, item["py"] - r_inner, item["px"] + r_inner, item["py"] + r_inner],
            fill=dot_fill,
        )

        # Label pill
        draw.rounded_rectangle([box_x1, box_y1, box_x2, box_y2], radius=8, fill=pill_fill, outline=pill_outline, width=2)
        draw.text(((box_x1 + box_x2) // 2, label_y), text, fill=text_color, font=font, anchor="mm")

    for item, ly in zip(left_items, left_ys):
        _draw_callout(item, ly, is_left=True)
    for item, ry in zip(right_items, right_ys):
        _draw_callout(item, ry, is_left=False)

    out = io.BytesIO()
    canvas.save(out, format="JPEG", quality=88, optimize=True)
    return base64.b64encode(out.getvalue()).decode("ascii")
