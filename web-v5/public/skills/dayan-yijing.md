---
name: dayan-yijing
description: 周易大衍筮法（蓍草十八变起卦）专业起卦与解卦技能。当用户要求使用大衍筮法、蓍草起卦、十八变起卦、周易原经占卜或按朱熹《易学启蒙》七条规则解卦时触发。基于四营成易、三变成爻、十八变成卦的真实非对称概率算法（老阴 1/16、少阳 5/16、少阴 7/16、老阳 3/16），输出本卦、互卦、变卦、动爻与对应卦辞爻辞解析。
---
# Dayan Yijing (周易大衍筮法)

Execute authentic 50-stalk yarrow-stalk divination (大衍筮法, 18 changes) from the *I Ching* (*Xici Shang*) and interpret the resulting hexagrams using Zhu Xi's seven rules from *Yixue Qimeng* (《易学启蒙》).

## When to Use

- The user asks for 大衍筮法, 蓍草起卦, 十八变起卦, or 古法周易占卜.
- The user wants an *I Ching* reading focused on original hexagram and line texts (卦辞与爻辞) rather than Najia Six-Line (六爻纳甲) or Plum Blossom (梅花易数).
- The user provides manual stalk counts or six line numbers (6, 7, 8, 9) and wants them assembled and interpreted.

## Core Workflow

1. Clarify the user's specific question and time context (if not already stated).
2. Run `scripts/dayan.py` to execute the deterministic 18-change yarrow-stalk simulation (or pass `--lines` if the user cast the stalks manually). Never fabricate random rolls in prose when the script is available.
3. Inspect the script output:
   - Six line values from bottom (初爻) to top (上爻): 6 (老阴), 7 (少阳), 8 (少阴), 9 (老阳).
   - 本卦 (Original Hexagram), 互卦 (Nuclear Hexagram), and 变卦 (Transformed Hexagram).
   - The active Zhu Xi *Yixue Qimeng* reading rule based on the number of changing lines (0 to 6).
4. Interpret the reading in four clear parts:
   - 排卦结果: Display the 6 line values (bottom to top), 本卦, 互卦, 变卦, and changing lines.
   - 断卦依据: Cite the applicable Zhu Xi rule and quote the exact *I Ching* 卦辞 or 爻辞 cleanly.
   - 象意与现实映射: Connect the hexagram symbolism, nuclear process (互卦), and transformation (变卦) directly to the user's real-world question without vague filler.
   - 结论与行动建议: Give a concrete, grounded takeaway plus a brief cultural/entertainment disclaimer.

## Zhu Xi Seven Rules (朱熹《易学启蒙》断卦法则)

- 0 changing lines: Read 本卦 卦辞.
- 1 changing line: Read 本卦's changing line 爻辞.
- 2 changing lines: Read both changing lines in 本卦, prioritizing the upper line (以上爻为主).
- 3 changing lines: Read 本卦 卦辞 (体/current state) and 变卦 卦辞 (用/trend).
- 4 changing lines: Read the two unchanged lines in 变卦, prioritizing the lower line (以下爻为主).
- 5 changing lines: Read the single unchanged line in 变卦.
- 6 changing lines: For Qian (乾) read 用九, for Kun (坤) read 用六; for all other 62 hexagrams read 变卦 卦辞.

## Gotchas

- Never substitute coin-toss probabilities (1/8, 3/8, 3/8, 1/8) for yarrow-stalk probabilities (1/16, 5/16, 7/16, 3/16). Always run `scripts/dayan.py` so the authentic four-step loop (分二、挂一、揲四、归奇) preserves the exact 1:5:7:3 ratio.
- Always build hexagrams from bottom (初爻, index 0) to top (上爻, index 5): lower trigram is lines 1-3, upper trigram is lines 4-6.
- Keep the interpretation grounded in *I Ching* 象数 and 义理; do not mix in Najia 六亲/六神 unless the user explicitly asks to cross-reference with 六爻.
