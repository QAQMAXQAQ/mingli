import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { buildUnifiedPrompt, formatChartDataChinese } from "../../src/services/promptBuilder.ts";
import { resolveBuiltinAiSendPayload } from "../../src/services/llmClient.ts";
import {
  classifyHexagramMovingState,
  filterEligibleDirectionsForChart,
} from "../../src/services/promptDirectionRanker.ts";
import type { CrossSystemEvidenceCard } from "../../src/types.ts";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

test("V5-S6-C3-STATIC-01: Real Dayan Yijing static hexagram (泽水困) outputs static-only prompt, strips stale moving directions, and matches built-in AI send", async () => {
  const env = installOfflineTestEnv(PUBLIC_DIR);
  try {
    // 泽水困: 下坎(0,1,0 => 8,7,8), 上兑(1,1,0 => 7,7,8), 无动爻
    const cast = castDivinationOffline({
      skill_id: "dayan-yijing",
      question: "近期合作推进是否顺利？",
      manual_input: "8 7 8 7 7 8",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    });
    const ctx = cast.contextJson as Record<string, unknown>;
    assert.equal(ctx.original_hexagram, "泽水困");
    assert.deepEqual(ctx.moving_lines, []);
    assert.equal(classifyHexagramMovingState("dayan-yijing", ctx)?.state, "static");

    const built = await buildUnifiedPrompt({
      skillId: "dayan-yijing",
      skillName: "大衍筮法",
      question: "近期合作推进是否顺利？",
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      // 模拟旧偏好/旧草稿强制传入动爻与变卦方向
      selectedDirections: ["本卦与变卦卦辞", "动爻爻辞与变象", "上下卦象与时位", "进退守势研判"],
    });

    const p = built.fullStandalonePrompt;
    // 严禁继续要求变卦/动爻分析
    assert.ok(!p.includes("本卦与变卦象意"), "Static Dayan prompt must NOT require 本卦与变卦象意");
    assert.ok(!p.includes("动爻义理与处境映射"), "Static Dayan prompt must NOT require 动爻义理与处境映射");
    assert.ok(!p.includes("本卦与变卦卦辞"), "Static Dayan prompt must strip stale 本卦与变卦卦辞 direction");
    assert.ok(!p.includes("动爻爻辞与变象"), "Static Dayan prompt must strip stale 动爻爻辞与变象 direction");

    // 仅分析本卦和静态依据，且保留严格限定词与合法方向
    assert.ok(p.includes("泽水困"));
    assert.ok(p.includes("本卦卦辞与上下卦象"));
    assert.ok(p.includes("静卦义理与处境映射"));
    assert.ok(p.includes("上下卦象与时位"));
    assert.ok(p.includes("进退守势研判"));
    assert.ok(p.includes("严格基于下方固定排盘/起卦数据推演"));
    assert.ok(p.includes("不篡改盘面"));
    assert.ok(p.includes("不凭空捏造古文"));

    // 预览/复制 === 内置发送逐字一致
    const sendPayload = await resolveBuiltinAiSendPayload({
      skillId: "dayan-yijing",
      skillName: "大衍筮法",
      question: "近期合作推进是否顺利？",
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      selectedDirections: ["本卦与变卦卦辞", "动爻爻辞与变象", "上下卦象与时位", "进退守势研判"],
    });
    assert.equal(sendPayload.userPrompt, built.fullStandalonePrompt);
    assert.equal(sendPayload.previewText, built.fullStandalonePrompt);
  } finally {
    env.reset();
  }
});

test("V5-S6-C3-STATIC-02: Real Liuyao static hexagram (天火同人) outputs static-only prompt, strips stale moving directions, and matches built-in AI send", async () => {
  const env = installOfflineTestEnv(PUBLIC_DIR);
  try {
    // 天火同人: 下离(1,0,1 => 7,8,7), 上乾(1,1,1 => 7,7,7), 无动爻
    const cast = castDivinationOffline({
      skill_id: "liuyao-divination",
      question: "下周面试能否拿到 Offer？",
      intent: "事业",
      manual_input: "7 8 7 7 7 7",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    });
    const ctx = cast.contextJson as Record<string, unknown>;
    assert.equal(ctx.original_hexagram, "天火同人");
    assert.deepEqual(ctx.moving_lines, []);
    assert.equal(classifyHexagramMovingState("liuyao-divination", ctx)?.state, "static");

    const built = await buildUnifiedPrompt({
      skillId: "liuyao-divination",
      skillName: "六爻纳甲",
      question: "下周面试能否拿到 Offer？",
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      // 模拟旧偏好强制传入动爻变爻方向
      selectedDirections: ["取用神与世应", "动爻变爻与原忌仇神", "吉凶成败定性"],
    });

    const p = built.fullStandalonePrompt;
    assert.ok(!p.includes("动变生克与因果链"), "Static Liuyao prompt must NOT require 动变生克与因果链");
    assert.ok(!p.includes("拆解动爻、变爻"), "Static Liuyao prompt must NOT require 拆解动爻、变爻");
    assert.ok(!p.includes("动爻变爻与原忌仇神"), "Static Liuyao prompt must strip stale 动爻变爻与原忌仇神 direction");
    assert.ok(!p.includes("动变用神"), "Static Liuyao school rule must NOT inject 动变用神");

    assert.ok(p.includes("天火同人"));
    assert.ok(p.includes("静卦六神与原忌仇神生克"));
    assert.ok(p.includes("取用神与世应"));
    assert.ok(p.includes("吉凶成败定性"));
    assert.ok(p.includes("严格基于下方固定排盘/起卦数据推演"));
    assert.ok(p.includes("不篡改盘面"));

    const sendPayload = await resolveBuiltinAiSendPayload({
      skillId: "liuyao-divination",
      skillName: "六爻纳甲",
      question: "下周面试能否拿到 Offer？",
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      selectedDirections: ["取用神与世应", "动爻变爻与原忌仇神", "吉凶成败定性"],
    });
    assert.equal(sendPayload.userPrompt, built.fullStandalonePrompt);
  } finally {
    env.reset();
  }
});

test("V5-S6-C3-STATIC-03: Missing or invalid moving_lines NEVER assumes static hexagram and NEVER forces moving-line analysis", async () => {
  const env = installOfflineTestEnv(PUBLIC_DIR);
  try {
    const invalidCases: Array<{ label: string; skillId: "dayan-yijing" | "liuyao-divination"; ctx: Record<string, unknown> }> = [
      { label: "dayan empty {}", skillId: "dayan-yijing", ctx: {} },
      { label: "liuyao empty {}", skillId: "liuyao-divination", ctx: {} },
      { label: "dayan missing moving_lines & lines", skillId: "dayan-yijing", ctx: { original_hexagram: "泽水困" } },
      { label: "liuyao missing moving_lines & yao_rows", skillId: "liuyao-divination", ctx: { original_hexagram: "天火同人" } },
      { label: "dayan moving_lines=null", skillId: "dayan-yijing", ctx: { original_hexagram: "泽水困", moving_lines: null } },
      { label: "liuyao moving_lines=[0]", skillId: "liuyao-divination", ctx: { original_hexagram: "天火同人", moving_lines: [0] } },
      { label: "dayan moving_lines=[7]", skillId: "dayan-yijing", ctx: { original_hexagram: "泽水困", moving_lines: [7] } },
      { label: "liuyao moving_lines=[-1]", skillId: "liuyao-divination", ctx: { original_hexagram: "天火同人", moving_lines: [-1] } },
      { label: "dayan moving_lines=[1.5]", skillId: "dayan-yijing", ctx: { original_hexagram: "泽水困", moving_lines: [1.5] } },
      { label: "liuyao moving_lines=['2']", skillId: "liuyao-divination", ctx: { original_hexagram: "天火同人", moving_lines: ["2"] } },
      { label: "dayan shell {moving_lines:[]}", skillId: "dayan-yijing", ctx: { moving_lines: [] } },
      { label: "liuyao shell {moving_lines:[]}", skillId: "liuyao-divination", ctx: { moving_lines: [] } },
    ];

    for (const c of invalidCases) {
      const cls = classifyHexagramMovingState(c.skillId, c.ctx);
      assert.equal(cls?.state, "missing_or_invalid", `${c.label}: must classify as missing_or_invalid`);

      const built = await buildUnifiedPrompt({
        skillId: c.skillId,
        skillName: c.skillId === "dayan-yijing" ? "大衍筮法" : "六爻纳甲",
        question: "这件事动爻怎么看？",
        contextJson: c.ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
        selectedDirections: ["本卦与变卦卦辞", "动爻爻辞与变象", "动爻变爻与原忌仇神", "进退守势研判"],
      });

      const p = built.fullStandalonePrompt;
      assert.ok(!p.includes("本卦与变卦象意"), `${c.label}: must not force 本卦与变卦象意`);
      assert.ok(!p.includes("动爻义理与处境映射"), `${c.label}: must not force 动爻义理与处境映射`);
      assert.ok(!p.includes("动变生克与因果链"), `${c.label}: must not force 动变生克与因果链`);
      assert.ok(!p.includes("拆解动爻、变爻"), `${c.label}: must not force 拆解动爻、变爻`);
      assert.ok(!p.includes("当前为六爻安静静卦"), `${c.label}: MUST NOT assume static hexagram`);
      assert.ok(!p.includes("（静卦，无动爻）"), `${c.label}: MUST NOT emit （静卦，无动爻）`);
      assert.ok(!p.includes("（动爻：无动爻）"), `${c.label}: MUST NOT emit （动爻：无动爻）`);
      assert.ok(p.includes("缺失"), `${c.label}: must explicitly mark missing data`);
      assert.ok(p.includes("不臆断"), `${c.label}: must forbid assuming static hexagram`);
      assert.ok(!p.includes("动爻爻辞与变象"), `${c.label}: must strip stale moving direction`);
      assert.ok(!p.includes("动爻变爻与原忌仇神"), `${c.label}: must strip stale moving direction`);
    }
  } finally {
    env.reset();
  }
});

test("V5-S6-C3-STATIC-04: Normal moving hexagrams (positive controls) preserve full moving-line and changed-hexagram analysis", async () => {
  const env = installOfflineTestEnv(PUBLIC_DIR);
  try {
    // 大衍动卦: 泽水困 动二爻(9) -> 泽地萃
    const dayanMoving = castDivinationOffline({
      skill_id: "dayan-yijing",
      question: "合作能否突破？",
      manual_input: "8 9 8 7 7 8",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    });
    const dCtx = dayanMoving.contextJson as Record<string, unknown>;
    assert.equal(classifyHexagramMovingState("dayan-yijing", dCtx)?.state, "moving");
    assert.deepEqual(classifyHexagramMovingState("dayan-yijing", dCtx)?.validMovingLines, [2]);

    const dBuilt = await buildUnifiedPrompt({
      skillId: "dayan-yijing",
      skillName: "大衍筮法",
      question: "合作能否突破？",
      contextJson: dCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      selectedDirections: ["本卦与变卦卦辞", "动爻爻辞与变象"],
    });
    assert.ok(dBuilt.fullStandalonePrompt.includes("本卦与变卦象意"));
    assert.ok(dBuilt.fullStandalonePrompt.includes("动爻义理与处境映射"));
    assert.ok(dBuilt.fullStandalonePrompt.includes("本卦与变卦卦辞"));
    assert.ok(dBuilt.fullStandalonePrompt.includes("动爻爻辞与变象"));

    // 六爻动卦: 天火同人 动三爻(9) -> 天雷无妄
    const liuyaoMoving = castDivinationOffline({
      skill_id: "liuyao-divination",
      question: "下周面试能否通过？",
      intent: "事业",
      manual_input: "7 8 9 7 7 7",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    });
    const lCtx = liuyaoMoving.contextJson as Record<string, unknown>;
    assert.equal(classifyHexagramMovingState("liuyao-divination", lCtx)?.state, "moving");
    assert.deepEqual(classifyHexagramMovingState("liuyao-divination", lCtx)?.validMovingLines, [3]);

    const lBuilt = await buildUnifiedPrompt({
      skillId: "liuyao-divination",
      skillName: "六爻纳甲",
      question: "下周面试能否通过？",
      contextJson: lCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      selectedDirections: ["取用神与世应", "动爻变爻与原忌仇神"],
    });
    assert.ok(lBuilt.fullStandalonePrompt.includes("动变生克与因果链"));
    assert.ok(lBuilt.fullStandalonePrompt.includes("拆解动爻、变爻"));
    assert.ok(lBuilt.fullStandalonePrompt.includes("动爻变爻与原忌仇神"));
  } finally {
    env.reset();
  }
});

test("V5-S6-C3-STATIC-05: Cross-system (合参) isolates static Liuyao & static Dayan sub-segments and strips stale moving directions", async () => {
  const env = installOfflineTestEnv(PUBLIC_DIR);
  try {
    const bazi = calculateBaziZiweiOffline({
      solar_date: "1992-05-18",
      time_str: "10:30",
      longitude: 116.4074,
      gender: "male",
      use_true_solar_time: true,
    });
    const liuyaoStatic = castDivinationOffline({
      skill_id: "liuyao-divination",
      question: "换工作面试如何？",
      intent: "事业",
      manual_input: "7 8 7 7 7 7",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    });
    const dayanStatic = castDivinationOffline({
      skill_id: "dayan-yijing",
      question: "换工作面试如何？",
      manual_input: "8 7 8 7 7 8",
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    });

    const cards: CrossSystemEvidenceCard[] = [
      {
        system_id: "bazi",
        system_name: "四柱八字",
        chapter_title: "长期职业格局",
        responsibility: "评估长期职业定位与大运趋势",
        time_scale_label: "长期本命与大运",
        summary_zh: formatChartDataChinese("bazi", { bazi: bazi.contextJson.bazi, true_solar_time_info: bazi.contextJson.true_solar_time_info }),
        sub_context: { bazi: bazi.contextJson.bazi, true_solar_time_info: bazi.contextJson.true_solar_time_info },
      },
      {
        system_id: "liuyao-divination",
        system_name: "六爻纳甲",
        chapter_title: "眼前面试与近期变动事件",
        responsibility: "以当次摇卦世应、用神与动变爻聚焦眼前面试反馈",
        time_scale_label: "短期事件应期",
        forbid_natal_life_domains: true,
        summary_zh: formatChartDataChinese("liuyao-divination", liuyaoStatic.contextJson as Record<string, unknown>),
        sub_context: liuyaoStatic.contextJson as Record<string, unknown>,
      },
      {
        system_id: "dayan-yijing",
        system_name: "大衍筮法",
        chapter_title: "义理进退参照",
        responsibility: "以本卦义理评估进退节奏",
        time_scale_label: "短期事件义理",
        forbid_natal_life_domains: true,
        summary_zh: formatChartDataChinese("dayan-yijing", dayanStatic.contextJson as Record<string, unknown>),
        sub_context: dayanStatic.contextJson as Record<string, unknown>,
      },
    ];

    const crossCtx = { target_date: "2026-12-28", evidence_cards: cards };
    assert.deepEqual(
      filterEligibleDirectionsForChart("cross-system", ["取用神与世应", "动爻变爻与原忌仇神", "动爻爻辞与变象"], crossCtx),
      ["取用神与世应"]
    );

    const built = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多术数合参",
      question: "换工作面试如何？",
      contextJson: crossCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      selectedDirections: ["取用神与世应", "动爻变爻与原忌仇神", "动爻爻辞与变象"],
      perSystemDirections: {
        "liuyao-divination": ["取用神与世应", "动爻变爻与原忌仇神"],
        "dayan-yijing": ["本卦与变卦卦辞", "动爻爻辞与变象", "进退守势研判"],
      },
    });

    // 主合参提示词：静态分章不得出现动变爻职责或残留动变方向
    assert.ok(!built.fullStandalonePrompt.includes("与动变爻"));
    assert.ok(!built.fullStandalonePrompt.includes("动爻变爻与原忌仇神"));
    assert.ok(!built.fullStandalonePrompt.includes("动爻爻辞与变象"));
    assert.ok(built.fullStandalonePrompt.includes("当前为静卦，仅依本卦与静态依据分析"));

    // 独立分体系复制段
    const liuyaoSeg = built.crossSystemSegments?.find((s) => s.id === "liuyao-divination");
    const dayanSeg = built.crossSystemSegments?.find((s) => s.id === "dayan-yijing");
    assert.ok(liuyaoSeg, "liuyao cross-system segment must exist");
    assert.ok(dayanSeg, "dayan cross-system segment must exist");

    assert.ok(!liuyaoSeg!.prompt.includes("动变生克与因果链"));
    assert.ok(!liuyaoSeg!.prompt.includes("拆解动爻、变爻"));
    assert.ok(liuyaoSeg!.prompt.includes("静卦六神与原忌仇神生克"));

    assert.ok(!dayanSeg!.prompt.includes("本卦与变卦象意"));
    assert.ok(!dayanSeg!.prompt.includes("动爻义理与处境映射"));
    assert.ok(dayanSeg!.prompt.includes("本卦卦辞与上下卦象"));

    // 内置发送与预览一致
    const sendPayload = await resolveBuiltinAiSendPayload({
      skillId: "cross-system",
      skillName: "多术数合参",
      question: "换工作面试如何？",
      contextJson: crossCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
      selectedDirections: ["取用神与世应", "动爻变爻与原忌仇神", "动爻爻辞与变象"],
      perSystemDirections: {
        "liuyao-divination": ["取用神与世应", "动爻变爻与原忌仇神"],
        "dayan-yijing": ["本卦与变卦卦辞", "动爻爻辞与变象", "进退守势研判"],
      },
    });
    assert.equal(sendPayload.userPrompt, built.fullStandalonePrompt);
  } finally {
    env.reset();
  }
});
