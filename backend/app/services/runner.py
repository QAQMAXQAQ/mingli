from __future__ import annotations

import asyncio
import base64
import hashlib
import io
import json
import math
import os
import secrets
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from app.config import BACKEND_DIR
from app.registry import SKILLS_DIR


async def run_subprocess(
    cmd: list[str],
    cwd: Path | None = None,
    stdin_text: str | None = None,
    timeout: float = 20.0,
) -> tuple[int, str, str]:
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdin=asyncio.subprocess.PIPE if stdin_text is not None else None,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        cwd=str(cwd or BACKEND_DIR),
    )
    input_bytes = stdin_text.encode("utf-8") if stdin_text is not None else None
    stdout, stderr = await asyncio.wait_for(proc.communicate(input_bytes), timeout=timeout)
    return (
        proc.returncode or 0,
        stdout.decode("utf-8", errors="replace"),
        stderr.decode("utf-8", errors="replace"),
    )


async def run_python_skill(
    script_rel: str,
    args: list[str],
    timeout: float = 20.0,
) -> tuple[int, str, str]:
    script_path = SKILLS_DIR / script_rel
    return await run_subprocess([sys.executable, str(script_path), *args], cwd=script_path.parent, timeout=timeout)


async def run_node_skill(
    script_rel: str,
    args: list[str],
    cwd: Path | None = None,
    timeout: float = 20.0,
) -> tuple[int, str, str]:
    script_path = SKILLS_DIR / script_rel
    return await run_subprocess(["node", str(script_path), *args], cwd=cwd or script_path.parent, timeout=timeout)


async def run_node_eval(js_code: str, cwd: Path | None = None, timeout: float = 15.0) -> tuple[int, str, str]:
    return await run_subprocess(["node", "-e", js_code], cwd=cwd or BACKEND_DIR, timeout=timeout)


def calc_xiaoliuren(question: str = "", numbers: list[int] | None = None) -> dict[str, Any]:
    """Deterministic 小六壬 calculation (大安/留连/速喜/赤口/小吉/空亡)."""
    palaces = [
        {"name": "大安", "element": "木", "direction": "东方", "nature": "大吉", "summary": "身不动时，五行属木，主稳妥安泰、守成有利、失物近寻。"},
        {"name": "留连", "element": "水", "direction": "北方", "nature": "小凶/迟滞", "summary": "人未归时，主拖延反复、事有牵绊，宜耐心沟通切忌急躁。"},
        {"name": "速喜", "element": "火", "direction": "南方", "nature": "大吉", "summary": "人即至时，主喜讯速达、推进顺畅，利沟通签约与把握时机。"},
        {"name": "赤口", "element": "金", "direction": "西方", "nature": "凶/口舌", "summary": "官事凶时，主口舌是非、争执急耗，宜谨言慎行、核对合同细节。"},
        {"name": "小吉", "element": "木", "direction": "东方", "nature": "吉", "summary": "人来喜时，主和合顺遂、贵人相助，小步推进可得实利。"},
        {"name": "空亡", "element": "土", "direction": "中央", "nature": "凶/落空", "summary": "音信稀时，主预期落空或信息不全，宜先核实事实再做投入。"},
    ]
    now = datetime.now()
    if numbers and len(numbers) >= 3:
        n1, n2, n3 = abs(int(numbers[0])) or 1, abs(int(numbers[1])) or 1, abs(int(numbers[2])) or 1
        source = f"报数起课 ({n1}, {n2}, {n3})"
    else:
        # Use current month, day, and shichen (1..12)
        shichen = ((now.hour + 1) // 2) % 12 + 1
        n1, n2, n3 = now.month, now.day, shichen
        source = f"时间起课 ({now.strftime('%Y-%m-%d %H:%M')}, 月={n1}/日={n2}/时辰={n3})"

    idx1 = (n1 - 1) % 6
    idx2 = (idx1 + n2 - 1) % 6
    idx3 = (idx2 + n3 - 1) % 6

    return {
        "school": "xiaoliuren-divination",
        "source": source,
        "question": question,
        "numbers": [n1, n2, n3],
        "steps": [
            {"stage": "初传（月/首数）", **palaces[idx1]},
            {"stage": "中传（日/次数）", **palaces[idx2]},
            {"stage": "末传（时/终数·主断）", **palaces[idx3]},
        ],
        "final_palace": palaces[idx3],
    }


def calc_lianshan(question: str = "", numbers: list[int] | None = None) -> dict[str, Any]:
    """Deterministic 连山易 (艮首八卦) hexagram cast."""
    trigrams = [
        {"idx": 1, "name": "艮", "symbol": "☶", "nature": "山", "element": "土", "meaning": "止、蓄势、根基、界限"},
        {"idx": 2, "name": "兑", "symbol": "☱", "nature": "泽", "element": "金", "meaning": "悦、沟通、缺口、交换"},
        {"idx": 3, "name": "离", "symbol": "☲", "nature": "火", "element": "火", "meaning": "明、依附、显露、审视"},
        {"idx": 4, "name": "震", "symbol": "☳", "nature": "雷", "element": "木", "meaning": "动、启动、震荡、决断"},
        {"idx": 5, "name": "巽", "symbol": "☴", "nature": "风", "element": "木", "meaning": "入、渗透、顺势、权变"},
        {"idx": 6, "name": "坎", "symbol": "☵", "nature": "水", "element": "水", "meaning": "险、深潜、流动、考验"},
        {"idx": 7, "name": "坤", "symbol": "☷", "nature": "地", "element": "土", "meaning": "顺、承载、厚积、包容"},
        {"idx": 8, "name": "乾", "symbol": "☰", "nature": "天", "element": "金", "meaning": "健、主导、刚决、开创"},
    ]
    time_factor = datetime.now(timezone.utc).isoformat()
    if numbers and len(numbers) >= 2:
        n1, n2 = abs(int(numbers[0])), abs(int(numbers[1]))
        n3 = abs(int(numbers[2])) if len(numbers) >= 3 else (n1 + n2)
        seed = f"manual:{n1},{n2},{n3}"
    else:
        raw = secrets.token_hex(8)
        seed = hashlib.sha256(f"{time_factor}|{raw}|{question}".encode("utf-8")).hexdigest()[:16]
        val = int(seed, 16)
        n1 = (val % 8) + 1
        n2 = ((val >> 8) % 8) + 1
        n3 = ((val >> 16) % 6) + 1

    upper = trigrams[(n1 - 1) % 8]
    lower = trigrams[(n2 - 1) % 8]
    moving_line = ((n3 - 1) % 6) + 1

    return {
        "school": "lianshan-yi",
        "seed": seed,
        "time_factor": time_factor,
        "question": question,
        "upper_trigram": upper,
        "lower_trigram": lower,
        "moving_line": moving_line,
        "hexagram_label": f"{upper['name']}上{lower['name']}下（{upper['nature']}{lower['nature']}）· 动第 {moving_line} 爻",
    }


def _load_cjk_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        os.environ.get("FONT_PATH", ""),
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/simhei.ttf",
    ]
    for path in candidates:
        if path and os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def render_real_tarot_spread_base64(receipt: dict[str, Any]) -> str:
    """
    Render a tarot spread composite JPEG purely in memory using the real 78-card artwork
    from skills/tarot/assets/deck-v0.1/ (with clean grid layout for 1..10 cards).
    """
    cards = receipt.get("cards", [])
    count = len(cards)
    if count == 0:
        return ""

    cols = min(count, 3 if count <= 6 else 5)
    rows = math.ceil(count / cols)
    card_w, card_h = (220, 380) if count <= 5 else (180, 310)
    gap_x, gap_y = 28, 76
    pad_x = 40
    header_h = 84
    footer_pad = 72

    canvas_w = pad_x * 2 + cols * card_w + max(0, cols - 1) * gap_x
    canvas_h = header_h + rows * card_h + max(0, rows - 1) * gap_y + footer_pad

    canvas = Image.new("RGB", (canvas_w, canvas_h), (15, 17, 28))
    draw = ImageDraw.Draw(canvas)

    font_title = _load_cjk_font(24)
    font_sub = _load_cjk_font(15)
    font_label = _load_cjk_font(16)

    spread_name = receipt.get("spread_name") or receipt.get("spread", "").upper()
    seed = receipt.get("seed", "")
    draw.text((canvas_w // 2, 32), f"塔罗牌阵 · {spread_name}", fill=(234, 206, 142), font=font_title, anchor="mm")
    draw.text(
        (canvas_w // 2, 60),
        f"Seed: {seed} · time={receipt.get('time_factor', '')}",
        fill=(146, 154, 180),
        font=font_sub,
        anchor="mm",
    )

    for idx, card in enumerate(cards):
        r = idx // cols
        c = idx % cols
        # Center last row if incomplete
        items_in_row = cols if (r < rows - 1 or count % cols == 0) else (count % cols)
        row_w = items_in_row * card_w + max(0, items_in_row - 1) * gap_x
        row_start_x = (canvas_w - row_w) // 2

        x = row_start_x + c * (card_w + gap_x)
        y = header_h + r * (card_h + gap_y)

        img_info = card.get("image") or {}
        art_path_str = img_info.get("path", "")
        art_path = Path(art_path_str) if art_path_str else None
        if art_path and art_path.exists():
            card_img = Image.open(art_path).convert("RGB").resize((card_w, card_h), Image.Resampling.LANCZOS)
        else:
            card_img = Image.new("RGB", (card_w, card_h), (28, 32, 50))
            cd = ImageDraw.Draw(card_img)
            cd.rounded_rectangle([6, 6, card_w - 7, card_h - 7], radius=12, outline=(212, 178, 102), width=2)
            cd.text((card_w // 2, card_h // 2), card.get("card", ""), fill=(240, 236, 224), font=font_title, anchor="mm")

        rotation = int(img_info.get("rotation_degrees", 0))
        if rotation == 180 or card.get("orientation") == "逆位":
            card_img = card_img.rotate(180)

        # Gold border
        draw.rectangle([x - 2, y - 2, x + card_w + 1, y + card_h + 1], outline=(196, 166, 98), width=2)
        canvas.paste(card_img, (x, y))

        cx = x + card_w // 2
        pos = card.get("position", f"第{idx + 1}位")
        cname = card.get("card", "")
        orient = card.get("orientation", "正位")
        draw.text((cx, y + card_h + 22), f"{idx + 1}. {pos}", fill=(234, 206, 142), font=font_label, anchor="mm")
        draw.text((cx, y + card_h + 46), f"{cname}（{orient}）", fill=(224, 228, 240), font=font_sub, anchor="mm")

    out = io.BytesIO()
    canvas.save(out, format="JPEG", quality=88, optimize=True)
    return base64.b64encode(out.getvalue()).decode("ascii")
