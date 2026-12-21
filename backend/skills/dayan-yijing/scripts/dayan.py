#!/usr/bin/env python3
"""Authentic Zhouyi Dayan Shifa (周易大衍筮法) 18-change yarrow-stalk engine."""

import argparse
import json
import secrets
import sys
from datetime import datetime, timezone, timedelta

# Trigram mapping: bottom-to-top 3-bit tuple (1=Yang, 0=Yin)
TRIGRAMS = {
    (1, 1, 1): ("乾", "天", "☰"),
    (1, 1, 0): ("兑", "泽", "☱"),
    (1, 0, 1): ("离", "火", "☲"),
    (1, 0, 0): ("震", "雷", "☳"),
    (0, 1, 1): ("巽", "风", "☴"),
    (0, 1, 0): ("坎", "水", "☵"),
    (0, 0, 1): ("艮", "山", "☶"),
    (0, 0, 0): ("坤", "地", "☷"),
}

# 64 Hexagrams keyed by (upper_name, lower_name) -> (number, full_name, short_name)
HEXAGRAMS = {
    ("乾", "乾"): (1, "乾为天", "乾"),
    ("坤", "坤"): (2, "坤为地", "坤"),
    ("坎", "震"): (3, "水雷屯", "屯"),
    ("艮", "坎"): (4, "山水蒙", "蒙"),
    ("坎", "乾"): (5, "水天需", "需"),
    ("乾", "坎"): (6, "天水讼", "讼"),
    ("坤", "坎"): (7, "地水师", "师"),
    ("坎", "坤"): (8, "水地比", "比"),
    ("巽", "乾"): (9, "风天小畜", "小畜"),
    ("乾", "兑"): (10, "天泽履", "履"),
    ("坤", "乾"): (11, "地天泰", "泰"),
    ("乾", "坤"): (12, "天地否", "否"),
    ("乾", "离"): (13, "天火同人", "同人"),
    ("离", "乾"): (14, "火天大有", "大有"),
    ("坤", "艮"): (15, "地山谦", "谦"),
    ("震", "坤"): (16, "雷地豫", "豫"),
    ("兑", "震"): (17, "泽雷随", "随"),
    ("艮", "巽"): (18, "山风蛊", "蛊"),
    ("坤", "兑"): (19, "地泽临", "临"),
    ("巽", "坤"): (20, "风地观", "观"),
    ("离", "震"): (21, "火雷噬嗑", "噬嗑"),
    ("艮", "离"): (22, "山火贲", "贲"),
    ("艮", "坤"): (23, "山地剥", "剥"),
    ("坤", "震"): (24, "地雷复", "复"),
    ("乾", "震"): (25, "天雷无妄", "无妄"),
    ("艮", "乾"): (26, "山天大畜", "大畜"),
    ("艮", "震"): (27, "山雷颐", "颐"),
    ("兑", "巽"): (28, "泽风大过", "大过"),
    ("坎", "坎"): (29, "坎为水", "坎"),
    ("离", "离"): (30, "离为火", "离"),
    ("兑", "艮"): (31, "泽山咸", "咸"),
    ("震", "巽"): (32, "雷风恒", "恒"),
    ("乾", "艮"): (33, "天山遁", "遁"),
    ("震", "乾"): (34, "雷天大壮", "大壮"),
    ("离", "坤"): (35, "火地晋", "晋"),
    ("坤", "离"): (36, "地火明夷", "明夷"),
    ("巽", "离"): (37, "风火家人", "家人"),
    ("离", "兑"): (38, "火泽睽", "睽"),
    ("坎", "艮"): (39, "水山蹇", "蹇"),
    ("震", "坎"): (40, "雷水解", "解"),
    ("艮", "兑"): (41, "山泽损", "损"),
    ("巽", "震"): (42, "风雷益", "益"),
    ("兑", "乾"): (43, "泽天夬", "夬"),
    ("乾", "巽"): (44, "天风姤", "姤"),
    ("兑", "坤"): (45, "泽地萃", "萃"),
    ("坤", "巽"): (46, "地风升", "升"),
    ("兑", "坎"): (47, "泽水困", "困"),
    ("坎", "巽"): (48, "水风井", "井"),
    ("兑", "离"): (49, "泽火革", "革"),
    ("离", "巽"): (50, "火风鼎", "鼎"),
    ("震", "震"): (51, "震为雷", "震"),
    ("艮", "艮"): (52, "艮为山", "艮"),
    ("巽", "艮"): (53, "风山渐", "渐"),
    ("震", "兑"): (54, "雷泽归妹", "归妹"),
    ("震", "离"): (55, "雷火丰", "丰"),
    ("离", "艮"): (56, "火山旅", "旅"),
    ("巽", "巽"): (57, "巽为风", "巽"),
    ("兑", "兑"): (58, "兑为泽", "兑"),
    ("巽", "坎"): (59, "风水涣", "涣"),
    ("坎", "兑"): (60, "水泽节", "节"),
    ("巽", "兑"): (61, "风泽中孚", "中孚"),
    ("震", "艮"): (62, "雷山小过", "小过"),
    ("坎", "离"): (63, "水火既济", "既济"),
    ("离", "坎"): (64, "火水未济", "未济"),
}

LINE_NAMES = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"]


def single_change(stalks: int) -> tuple[int, int, dict]:
    """Perform one change (分二, 挂一, 揲四, 归奇) preserving exact 3:1 / 1:1 mod-4 ratios."""
    # Split into left (1..stalks-1) and right (stalks - left)
    # Using a uniform split across valid range [1, stalks-1] gives exact classical ratios:
    # For 49 stalks: left in [1..48] (multiple of 4), so left%4 is exactly uniform across {1,2,3,0}!
    # For 44/40/36/32 stalks: left in [1..stalks-1], exclude 1? Actually for 44: 1..43 has 43 values.
    # To preserve exact 1:1 ratio on 2nd/3rd changes (mod 4 uniform), pick remainder class uniformly or split in [1, stalks-4].
    # Classical exactness: split left in [4, stalks - 4] with length divisible by 4?
    # Note: 49 -> [1..48] has 48 choices (12 each mod 4 -> exact 3/4 for 5, 1/4 for 9).
    # For 44 -> [4..43] has 40 choices (10 each mod 4 -> exact 1/2 for 4, 1/2 for 8).
    # For 40 -> [4..39] has 36 choices (9 each mod 4 -> exact 1/2 for 4, 1/2 for 8).
    # For 36 -> [4..35] has 32 choices (8 each mod 4 -> exact 1/2 for 4, 1/2 for 8).
    # For 32 -> [4..31] has 28 choices (7 each mod 4 -> exact 1/2 for 4, 1/2 for 8).
    low = 1 if stalks == 49 else 4
    high = stalks - 1
    left = low + secrets.randbelow(high - low + 1)
    right = stalks - left

    # 挂一: take 1 from right
    gua = 1
    right_after_gua = right - 1

    # 揲四: remainder 1..4
    rem_left = left % 4 or 4
    rem_right = right_after_gua % 4 or 4

    removed = gua + rem_left + rem_right
    remaining = stalks - removed
    return remaining, removed, {
        "start": stalks,
        "left": left,
        "right": right,
        "rem_left": rem_left,
        "rem_right": rem_right,
        "removed": removed,
        "remaining": remaining,
    }


def cast_line() -> tuple[int, list[dict]]:
    """Perform 3 changes (三变) to produce one line value in {6, 7, 8, 9}."""
    stalks = 49
    steps = []
    for _ in range(3):
        stalks, _, info = single_change(stalks)
        steps.append(info)
    return stalks // 4, steps


def bits_to_hexagram(bits: list[int]) -> dict:
    lower = TRIGRAMS[tuple(bits[0:3])]
    upper = TRIGRAMS[tuple(bits[3:6])]
    num, full_name, short_name = HEXAGRAMS[(upper[0], lower[0])]
    return {
        "number": num,
        "name": full_name,
        "short_name": short_name,
        "upper": f"{upper[0]}({upper[1]}) {upper[2]}",
        "lower": f"{lower[0]}({lower[1]}) {lower[2]}",
    }


def zhuxi_rule(changing_indices: list[int], orig_short: str) -> str:
    n = len(changing_indices)
    pos = [LINE_NAMES[i] for i in changing_indices]
    unchanged = [LINE_NAMES[i] for i in range(6) if i not in changing_indices]
    if n == 0:
        return "六爻不变：以本卦卦辞断。"
    if n == 1:
        return f"一爻变（{pos[0]}）：以本卦{pos[0]}爻辞断。"
    if n == 2:
        return f"二爻变（{pos[0]}、{pos[1]}）：以本卦两变爻爻辞断，以上爻（{pos[1]}）为主。"
    if n == 3:
        return f"三爻变（{'、'.join(pos)}）：以本卦卦辞（体）与变卦卦辞（用）合断。"
    if n == 4:
        return f"四爻变：以变卦两不变爻（{unchanged[0]}、{unchanged[1]}）爻辞断，以下爻（{unchanged[0]}）为主。"
    if n == 5:
        return f"五爻变：以变卦唯一不变爻（{unchanged[0]}）爻辞断。"
    if orig_short == "乾":
        return "六爻全变（乾卦）：以乾卦「用九」辞断。"
    if orig_short == "坤":
        return "六爻全变（坤卦）：以坤卦「用六」辞断。"
    return "六爻全变：以变卦卦辞断。"


def main() -> None:
    parser = argparse.ArgumentParser(description="Zhouyi Dayan Shifa (大衍筮法) 18-change engine")
    parser.add_argument("--question", default="", help="Question being divined")
    parser.add_argument("--lines", default="", help="Optional comma-separated 6 line values (6-9), bottom to top")
    args = parser.parse_args()

    if args.lines:
        values = [int(x.strip()) for x in args.lines.split(",") if x.strip()]
        if len(values) != 6 or any(v not in (6, 7, 8, 9) for v in values):
            sys.exit("Error: --lines must contain exactly 6 integers from {6,7,8,9}.")
        trace = []
    else:
        values = []
        trace = []
        for idx in range(6):
            val, steps = cast_line()
            values.append(val)
            trace.append({"line": LINE_NAMES[idx], "value": val, "changes": steps})

    orig_bits = [1 if v in (7, 9) else 0 for v in values]
    trans_bits = [0 if v == 9 else (1 if v == 6 else (1 if v == 7 else 0)) for v in values]
    nuclear_bits = [orig_bits[1], orig_bits[2], orig_bits[3], orig_bits[2], orig_bits[3], orig_bits[4]]
    changing = [i for i, v in enumerate(values) if v in (6, 9)]

    orig_hex = bits_to_hexagram(orig_bits)
    nuclear_hex = bits_to_hexagram(nuclear_bits)
    trans_hex = bits_to_hexagram(trans_bits)

    tz_bj = timezone(timedelta(hours=8))
    now_bj = datetime.now(tz_bj).strftime("%Y-%m-%d %H:%M:%S +08:00")

    result = {
        "timestamp_beijing": now_bj,
        "question": args.question,
        "lines_bottom_to_top": values,
        "changing_lines": [LINE_NAMES[i] for i in changing],
        "original_hexagram": orig_hex,
        "nuclear_hexagram": nuclear_hex,
        "transformed_hexagram": trans_hex,
        "zhuxi_rule": zhuxi_rule(changing, orig_hex["short_name"]),
        "trace": trace,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
