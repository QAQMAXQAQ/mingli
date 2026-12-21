from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import random
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

ASSETS_DIR = Path(__file__).resolve().parents[2] / "assets" / "tarot_deck"

SPREAD_POSITIONS: dict[str, list[str]] = {
    "single": ["核心指引"],
    "three": ["过去 / 根源", "现在 / 现状", "未来 / 趋势"],
    "diamond": ["现状核心", "外部阻碍", "潜意识动因", "行动建议", "阶段结果"],
}

MAJOR_ARCANA = [
    ("0", "The Fool", "愚者", "新起点、自由、冒险、纯真"),
    ("I", "The Magician", "魔术师", "显化、资源整合、行动力、意志"),
    ("II", "The High Priestess", "女祭司", "直觉、潜意识、静观、隐秘知识"),
    ("III", "The Empress", "皇后", "丰盛、滋养、创造力、感官享受"),
    ("IV", "The Emperor", "皇帝", "秩序、权威、结构、稳固掌控"),
    ("V", "The Hierophant", "教皇", "传统、指导、契约、体系学习"),
    ("VI", "The Lovers", "恋人", "选择、共鸣、关系契合、价值观"),
    ("VII", "The Chariot", "战车", "推进、自律、克服阻力、胜利"),
    ("VIII", "Strength", "力量", "柔克刚、耐心、内在勇气、驯服"),
    ("IX", "The Hermit", "隐士", "内省、独处、审慎探索、寻光"),
    ("X", "Wheel of Fortune", "命运之轮", "周期转折、机缘、变量、顺势"),
    ("XI", "Justice", "正义", "因果、平衡、客观裁决、契约兑现"),
    ("XII", "The Hanged Man", "倒吊人", "换位思考、暂缓、主动舍弃、沉淀"),
    ("XIII", "Death", "死神", "彻底结束、蜕变、清空旧模式、新生"),
    ("XIV", "Temperance", "节制", "调和、渐进、克制、中庸之道"),
    ("XV", "The Devil", "恶魔", "执念、诱惑、束缚、物质与欲望"),
    ("XVI", "The Tower", "高塔", "突发剧变、打破幻象、结构重建"),
    ("XVII", "The Star", "星星", "希望、疗愈、长远愿景、灵感"),
    ("XVIII", "The Moon", "月亮", "迷雾、不安、潜意识投射、待明朗"),
    ("XIX", "The Sun", "太阳", "明朗、活力、成功、坦诚喜悦"),
    ("XX", "Judgement", "审判", "觉醒、复盘、关键召唤、阶段清算"),
    ("XXI", "The World", "世界", "圆满、收官、整合、迈入新周期"),
]

SUITS = [
    ("wands", "Wands", "权杖", "火", (186, 92, 56)),
    ("cups", "Cups", "圣杯", "水", (64, 126, 178)),
    ("swords", "Swords", "宝剑", "风", (120, 134, 152)),
    ("pentacles", "Pentacles", "星币", "土", (168, 138, 68)),
]

RANKS = [
    ("01", "Ace", "王牌", "初始动能与种子"),
    ("02", "Two", "二", "二元权衡与规划"),
    ("03", "Three", "三", "初步扩展与协作"),
    ("04", "Four", "四", "稳固结构与暂歇"),
    ("05", "Five", "五", "摩擦冲突与考验"),
    ("06", "Six", "六", "流动调和与推进"),
    ("07", "Seven", "七", "评估防卫与策略"),
    ("08", "Eight", "八", "加速变化与专注"),
    ("09", "Nine", "九", "临近成熟的累积"),
    ("10", "Ten", "十", "周期顶点与负荷"),
    ("11", "Page", "侍从", "讯息、学习与试探"),
    ("12", "Knight", "骑士", "行动、奔赴与风格"),
    ("13", "Queen", "王后", "内在成熟与涵养"),
    ("14", "King", "国王", "外在掌控与决断"),
]


def build_deck() -> list[dict[str, Any]]:
    deck: list[dict[str, Any]] = []
    for idx, (numeral, en, zh, kw) in enumerate(MAJOR_ARCANA):
        deck.append(
            {
                "id": f"major_{idx:02d}",
                "arcana": "major",
                "numeral": numeral,
                "name_en": en,
                "name_zh": zh,
                "suit": "major",
                "suit_zh": "大阿卡纳",
                "element": "灵",
                "keywords": kw,
                "accent_rgb": [196, 160, 88],
            }
        )
    for suit_key, suit_en, suit_zh, elem, rgb in SUITS:
        for rank_num, rank_en, rank_zh, rank_kw in RANKS:
            deck.append(
                {
                    "id": f"{suit_key}_{rank_num}",
                    "arcana": "minor",
                    "numeral": rank_num,
                    "name_en": f"{rank_en} of {suit_en}",
                    "name_zh": f"{suit_zh}{rank_zh}",
                    "suit": suit_key,
                    "suit_zh": suit_zh,
                    "element": elem,
                    "keywords": f"{suit_zh}（{elem}元素）·{rank_kw}",
                    "accent_rgb": list(rgb),
                }
            )
    return deck


FULL_DECK: list[dict[str, Any]] = build_deck()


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


def draw_tarot(
    spread: str = "three",
    mode: str = "uniform",
    allow_reversed: bool = True,
) -> dict[str, Any]:
    """Equal-probability without-replacement tarot draw with auditable seed & time_factor."""
    if spread not in SPREAD_POSITIONS:
        raise ValueError(f"Unsupported spread '{spread}'. Choose from: {list(SPREAD_POSITIONS)}")

    positions = SPREAD_POSITIONS[spread]
    time_factor = datetime.now(timezone.utc).isoformat()
    entropy_hex = secrets.token_hex(16)
    seed_digest = hashlib.sha256(f"{time_factor}|{entropy_hex}|{spread}|{mode}".encode("utf-8")).hexdigest()
    seed_int = int(seed_digest[:16], 16)

    rng = random.Random(seed_int)
    indices = list(range(len(FULL_DECK)))
    rng.shuffle(indices)

    drawn_cards: list[dict[str, Any]] = []
    for pos_idx, pos_label in enumerate(positions):
        card = dict(FULL_DECK[indices[pos_idx]])
        is_reversed = bool(rng.getrandbits(1)) if allow_reversed else False
        drawn_cards.append(
            {
                "position_index": pos_idx + 1,
                "position_label": pos_label,
                "id": card["id"],
                "arcana": card["arcana"],
                "numeral": card["numeral"],
                "name_zh": card["name_zh"],
                "name_en": card["name_en"],
                "element": card["element"],
                "orientation": "reversed" if is_reversed else "upright",
                "orientation_zh": "逆位" if is_reversed else "正位",
                "keywords": card["keywords"],
                "accent_rgb": card["accent_rgb"],
            }
        )

    return {
        "spread": spread,
        "mode": mode,
        "seed": seed_digest[:16],
        "time_factor": time_factor,
        "cards": drawn_cards,
    }


def _render_single_card(card: dict[str, Any], width: int = 240, height: int = 400) -> Image.Image:
    # Check if real artwork exists in backend/assets/tarot_deck/
    for ext in (".jpg", ".jpeg", ".png", ".webp"):
        art_path = ASSETS_DIR / f"{card['id']}{ext}"
        if art_path.exists():
            img = Image.open(art_path).convert("RGB").resize((width, height), Image.Resampling.LANCZOS)
            if card["orientation"] == "reversed":
                img = img.rotate(180)
            return img

    # Procedural ornate placeholder card
    accent = tuple(card.get("accent_rgb", [196, 160, 88]))
    img = Image.new("RGB", (width, height), (24, 27, 44))
    draw = ImageDraw.Draw(img)

    # Double border frame
    draw.rounded_rectangle([8, 8, width - 9, height - 9], radius=14, outline=accent, width=3)
    draw.rounded_rectangle([16, 16, width - 17, height - 17], radius=10, outline=(90, 96, 128), width=1)

    # Center mystic emblem (diamond + concentric circles)
    cx, cy = width // 2, height // 2 - 15
    draw.ellipse([cx - 56, cy - 56, cx + 56, cy + 56], outline=accent, width=2)
    draw.ellipse([cx - 38, cy - 38, cx + 38, cy + 38], outline=(110, 118, 152), width=1)
    draw.polygon([(cx, cy - 50), (cx + 42, cy), (cx, cy + 50), (cx - 42, cy)], outline=accent, width=2)

    font_num = _load_cjk_font(22)
    font_zh = _load_cjk_font(26)
    font_en = _load_cjk_font(15)
    font_elem = _load_cjk_font(16)

    # Top numeral
    draw.text((cx, 38), str(card["numeral"]), fill=accent, font=font_num, anchor="mm")
    # Center element glyph
    draw.text((cx, cy), str(card["element"]), fill=(242, 236, 222), font=font_zh, anchor="mm")
    # Bottom titles
    draw.text((cx, height - 86), card["name_zh"], fill=(245, 240, 228), font=font_zh, anchor="mm")
    draw.text((cx, height - 52), card["name_en"], fill=(176, 182, 206), font=font_en, anchor="mm")
    draw.text((cx, height - 28), card["orientation_zh"], fill=accent, font=font_elem, anchor="mm")

    if card["orientation"] == "reversed":
        img = img.rotate(180)
    return img


def render_spread_base64(draw_result: dict[str, Any]) -> str:
    """Render the drawn tarot spread into an in-memory JPEG and return base64 string."""
    cards = draw_result["cards"]
    count = len(cards)
    card_w, card_h = 240, 400
    gap = 36
    pad_x = 48
    header_h = 84
    footer_h = 96

    canvas_w = pad_x * 2 + count * card_w + max(0, count - 1) * gap
    canvas_h = header_h + card_h + footer_h

    canvas = Image.new("RGB", (canvas_w, canvas_h), (14, 16, 28))
    draw = ImageDraw.Draw(canvas)

    font_title = _load_cjk_font(26)
    font_sub = _load_cjk_font(16)
    font_label = _load_cjk_font(18)

    spread_title = f"塔罗牌阵 · {draw_result['spread'].upper()}  (Seed: {draw_result['seed']})"
    draw.text((canvas_w // 2, 34), spread_title, fill=(232, 204, 140), font=font_title, anchor="mm")
    draw.text(
        (canvas_w // 2, 64),
        f"UTC {draw_result['time_factor'][:19]} · mode={draw_result['mode']}",
        fill=(146, 154, 182),
        font=font_sub,
        anchor="mm",
    )

    for i, card in enumerate(cards):
        x = pad_x + i * (card_w + gap)
        y = header_h
        card_img = _render_single_card(card, card_w, card_h)
        canvas.paste(card_img, (x, y))

        # Position label and orientation below each card
        cx = x + card_w // 2
        draw.text(
            (cx, y + card_h + 26),
            f"{card['position_index']}. {card['position_label']}",
            fill=(232, 204, 140),
            font=font_label,
            anchor="mm",
        )
        draw.text(
            (cx, y + card_h + 56),
            f"{card['name_zh']}（{card['orientation_zh']}）",
            fill=(226, 230, 242),
            font=font_sub,
            anchor="mm",
        )

    buf = io.BytesIO()
    canvas.save(buf, format="JPEG", quality=88, optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")
