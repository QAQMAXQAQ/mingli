import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import {
  extractGuidedPilotOverview,
  isGuidedExplainerSkill,
  isS6C1PilotSkill,
  S6_C1_PILOT_SKILL_IDS,
} from "../../src/services/guideExplainerPilot.ts";
import { extractChartClassicFocuses } from "../../src/services/chartClassicLinker.ts";
import {
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
} from "../helpers/deterministicFixtures.ts";

const ROOT = process.cwd();

function serializeFocusAllText(f: any): string {
  return JSON.stringify({
    id: f.id,
    category: f.category,
    label: f.label,
    vernacularTitle: f.vernacularTitle,
    vernacularSummary: f.vernacularSummary,
    questionRelevanceNote: f.questionRelevanceNote,
    actualBasis: f.actualBasis,
    glossaryTerms: f.glossaryTerms,
    searchTerms: f.searchTerms,
    attachPayload: f.attachPayload,
  });
}

test("V5-S6-C1-GUARD-01: Tarot forbids fabricating orientation/position/arcana/seed, skips empty/invalid cards, and preserves original index & legitimate seed=0", () => {
  // 1. Reproduced bug #1: cards: [{}] MUST return 0 focuses (never empty-card 正位)
  const ovEmptyCard = extractGuidedPilotOverview("tarot", { cards: [{}] }, "近期进展如何");
  assert.ok(ovEmptyCard);
  assert.equal(ovEmptyCard.focuses.length, 0);
  assert.ok(ovEmptyCard.emptyChartNotice);
  assert.equal(extractChartClassicFocuses("tarot", { cards: [{}] }).length, 0);

  // Also reject null, undefined, primitives, blank strings inside cards array
  const ovJunkCards = extractGuidedPilotOverview(
    "tarot",
    { cards: [null, undefined, 123, "月亮", [], { name_zh: "   " }, { name: "" }] },
    "近期进展"
  );
  assert.ok(ovJunkCards);
  assert.equal(ovJunkCards.focuses.length, 0);

  // 2. Reproduced bug #2: [{ name_zh: '月亮' }] missing orientation/position/is_major/seed MUST NOT fabricate 正位/牌位/小阿卡纳/大阿卡纳/已锁定牌阵
  const ovMoonOnly = extractGuidedPilotOverview("tarot", { cards: [{ name_zh: "月亮" }] }, "近期感情");
  assert.ok(ovMoonOnly);
  assert.equal(ovMoonOnly.focuses.length, 1);
  const moonFocus = ovMoonOnly.focuses[0];
  assert.equal(moonFocus.label, "月亮");
  assert.deepEqual(moonFocus.actualBasis, [
    { fieldPath: "cards[0].name_zh", label: "实抽牌名", value: "月亮" },
  ]);
  const moonText = serializeFocusAllText(moonFocus);
  assert.equal(moonText.includes("正位"), false, "Must NOT fabricate 正位");
  assert.equal(moonText.includes("逆位"), false, "Must NOT fabricate 逆位");
  assert.equal(moonText.includes("第1位"), false, "Must NOT fabricate 第1位");
  assert.equal(moonText.includes("指引位"), false, "Must NOT fabricate 指引位");
  assert.equal(moonText.includes("大阿卡纳"), false, "Must NOT fabricate 大阿卡纳");
  assert.equal(moonText.includes("小阿卡纳"), false, "Must NOT fabricate 小阿卡纳");
  assert.equal(moonText.includes("已锁定牌阵"), false, "Must NOT fabricate seed fallback");

  // Also check chartClassicLinker extractChartClassicFocuses does not fabricate 正位/第1位/锁定牌阵
  const linkedMoon = extractChartClassicFocuses("tarot", { cards: [{ name_zh: "月亮" }] });
  assert.equal(linkedMoon.length, 1);
  assert.equal(linkedMoon[0].label.includes("正位"), false);
  assert.equal(linkedMoon[0].label.includes("第1位"), false);
  assert.equal(linkedMoon[0].reason.includes("锁定牌阵"), false);

  // 3. Invalid orientation / blank position / non-boolean is_major ignored cleanly
  const ovInvalidAttrs = extractGuidedPilotOverview(
    "tarot",
    {
      seed: "   ",
      cards: [{ name_zh: "月亮", orientation: "横位", position: "   ", is_major: "yes" as any }],
    },
    "测试"
  );
  assert.ok(ovInvalidAttrs);
  assert.equal(ovInvalidAttrs.focuses.length, 1);
  assert.deepEqual(ovInvalidAttrs.focuses[0].actualBasis, [
    { fieldPath: "cards[0].name_zh", label: "实抽牌名", value: "月亮" },
  ]);
  assert.equal(serializeFocusAllText(ovInvalidAttrs.focuses[0]).includes("横位"), false);

  // 4. Mixed invalid + valid cards preserve original index (index=4) AND legitimate seed=0
  const ovMixed = extractGuidedPilotOverview(
    "tarot",
    {
      seed: 0,
      cards: [
        {},
        null,
        "bad",
        { name_zh: "   " },
        { name_zh: "权杖三", orientation: "逆位", position: "未来 / 趋势", is_major: false },
      ],
    },
    "最近工作进展"
  );
  assert.ok(ovMixed);
  assert.equal(ovMixed.focuses.length, 1);
  const fMixed = ovMixed.focuses[0];
  assert.equal(fMixed.id, "tarot_card_4_权杖三_逆位");
  assert.deepEqual(fMixed.actualBasis, [
    { fieldPath: "cards[4].name_zh", label: "实抽牌名", value: "权杖三" },
    { fieldPath: "cards[4].orientation", label: "正逆位", value: "逆位" },
    { fieldPath: "cards[4].position", label: "牌阵位置", value: "未来 / 趋势" },
    { fieldPath: "cards[4].is_major", label: "牌组属性", value: "小阿卡纳" },
    { fieldPath: "seed", label: "锁定牌阵种子", value: "0" },
  ]);

  // 5. Cross-system Lenormand cards payload rejected cleanly
  const ovLenormand = extractGuidedPilotOverview(
    "tarot",
    { school: "lenormand", cards: [{ name_zh: "骑士", orientation: "正位" }] },
    "近期消息"
  );
  assert.ok(ovLenormand);
  assert.equal(ovLenormand.focuses.length, 0);
});

test("V5-S6-C1-GUARD-02: Bazi rejects empty shells, invalid stems/branches/ten-gods, bad array items, and cross-system payloads", () => {
  const badPayloads: Array<Record<string, unknown>> = [
    {},
    { bazi: null },
    { bazi: [] },
    { bazi: {} },
    {
      bazi: {
        day_master: "   ",
        pillars: { month: { zhi: "  ", gan_zhi: "  ", shi_shen_gan: "   " }, day: null },
        relations: [null, undefined, {}, "   ", 123, "无效关系文本"],
      },
    },
    {
      bazi: {
        day_master: "火星",
        pillars: {
          year: { shi_shen_gan: "元男", gan_zhi: "非法" },
          month: { zhi: "白羊座", gan_zhi: "12", shi_shen_gan: "非法十神" },
          day: { gan: "金星", gan_zhi: "坏干支", shi_shen_zhi: [null, {}, "假十神"] },
        },
        relations: ["不是冲合"],
      },
    },
  ];
  for (const payload of badPayloads) {
    const ov = extractGuidedPilotOverview("bazi", payload, "请看事业与感情");
    assert.ok(ov);
    assert.equal(ov.focuses.length, 0, `Bazi bad payload must return 0 focuses: ${JSON.stringify(payload)}`);
  }

  // Mixed valid + bad array items: only valid ten-god & valid relation survive, zero [object Object]/null
  const ovMixed = extractGuidedPilotOverview(
    "bazi",
    {
      bazi: {
        day_master: "甲",
        pillars: {
          month: { zhi: "子", gan_zhi: "丙子", shi_shen_gan: "食神" },
          day: { gan: "甲", gan_zhi: "甲子", shi_shen_zhi: [null, {}, "  ", "非法", "正印"] },
          hour: null,
        },
        relations: [null, {}, "   ", "无关文本", "子午相冲"],
      },
    },
    "我想看看感情婚姻"
  );
  assert.ok(ovMixed);
  assert.ok(ovMixed.focuses.length >= 3);
  const allTxt = JSON.stringify(ovMixed.focuses);
  assert.equal(allTxt.includes("null"), false);
  assert.equal(allTxt.includes("[object Object]"), false);
  assert.equal(allTxt.includes("非法"), false);
  assert.equal(allTxt.includes("无关文本"), false);
  assert.ok(allTxt.includes("正印"));
  assert.ok(allTxt.includes("子午相冲"));
});

test("V5-S6-C1-GUARD-03: Ziwei refuses fabricating 命无正曜 on missing/null/corrupt major_stars, preserves genuine empty palace & original indices", () => {
  // Missing / null / corrupt major_stars MUST NOT fabricate 命无正曜!
  const ovCorrupt = extractGuidedPilotOverview(
    "ziwei",
    {
      ziwei: {
        palaces: [
          null,
          {},
          { name: "   " },
          { name: "命宫" },
          { is_ming: true, major_stars: null },
          { name: "官禄宫", major_stars: [null, {}, "   ", "假星XYZ"] },
        ],
        birth_mutagens: [null, {}, { star: "   ", mutagen: "化禄" }, { star: "太阳", mutagen: "非法四化" }],
        five_elements_class: "   ",
      },
    },
    "事业发展"
  );
  assert.ok(ovCorrupt);
  assert.equal(ovCorrupt.focuses.length, 0);
  assert.equal(extractChartClassicFocuses("ziwei", { ziwei: { palaces: [null, { name: "命宫" }] } }).length, 0);

  // Genuine empty Ming palace (explicit major_stars: []) + mixed valid birth_mutagens preserving index 2
  const ovValid = extractGuidedPilotOverview(
    "ziwei",
    {
      ziwei: {
        five_elements_class: "水二局",
        palaces: [
          { index: 0, name: "命宫", earthly_branch: "寅", major_stars: [] },
        ],
        birth_mutagens: [null, {}, { star: "太阳", mutagen: "化禄" }],
      },
    },
    "了解自己"
  );
  assert.ok(ovValid);
  assert.ok(ovValid.focuses.some((f) => f.label.includes("命无正曜")));
  const mutFocus = ovValid.focuses.find((f) => f.category === "生年四化");
  assert.ok(mutFocus);
  assert.equal(mutFocus.actualBasis[0].fieldPath, "ziwei.birth_mutagens[2]");
  assert.equal(mutFocus.actualBasis[0].value, "太阳化禄");
});

test("V5-S6-C1-GUARD-04: Liuyao forbids fabricating 静卦/应爻 on missing fields, filters invalid moving_lines/rows, and blocks cross-system Qimen/Meihua", () => {
  // 1. Blank/corrupt returns 0 focuses
  const ovEmpty = extractGuidedPilotOverview(
    "liuyao-divination",
    { original_hexagram: "   ", yao_rows: [null, {}, "bad"], moving_lines: [null, 0, 7, -1, "bad"], sizhu: "无效干支" },
    "近期面试"
  );
  assert.ok(ovEmpty);
  assert.equal(ovEmpty.focuses.length, 0);

  // 2. Missing moving_lines MUST NOT fabricate 静卦
  const ovNoMovingField = extractGuidedPilotOverview(
    "liuyao-divination",
    { original_hexagram: "乾为天" },
    "通用"
  );
  assert.ok(ovNoMovingField);
  assert.equal(ovNoMovingField.focuses.length, 1);
  const fText = serializeFocusAllText(ovNoMovingField.focuses[0]);
  assert.equal(fText.includes("静卦"), false, "Missing moving_lines must NOT fabricate 静卦");
  assert.equal(fText.includes("动爻"), false, "Missing moving_lines must NOT claim 动爻");

  // 3. Corrupt moving_lines MUST NOT fabricate 第0爻/第7爻/静卦
  const ovCorruptMoving = extractGuidedPilotOverview(
    "liuyao-divination",
    { original_hexagram: "乾为天", moving_lines: [null, 0, 7, -1, "bad", {}] },
    "通用"
  );
  assert.ok(ovCorruptMoving);
  const corruptText = serializeFocusAllText(ovCorruptMoving.focuses[0]);
  assert.equal(corruptText.includes("第0爻"), false);
  assert.equal(corruptText.includes("第7爻"), false);
  assert.equal(corruptText.includes("静卦"), false);

  // 4. Explicit static moving_lines: [] legitimately renders 静卦
  const ovStatic = extractGuidedPilotOverview(
    "liuyao-divination",
    { original_hexagram: "乾为天", moving_lines: [] },
    "通用"
  );
  assert.ok(ovStatic);
  assert.ok(ovStatic.focuses[0].label.includes("静卦"));

  // 5. Mixed moving_lines + single shiRow without yingRow -> preserves index, never fabricates 应爻
  const ovMixed = extractGuidedPilotOverview(
    "liuyao-divination",
    {
      original_hexagram: "乾为天",
      changed_hexagram: "天火同人",
      moving_lines: [null, 2, 99],
      yao_rows: [null, { pos: 2, liushen: "朱雀", is_shi: true, liu_qin: "官鬼", zhi: "寅" }],
    },
    "工作面试"
  );
  assert.ok(ovMixed);
  const shiFocus = ovMixed.focuses.find((f) => f.category === "世应主客");
  assert.ok(shiFocus);
  assert.equal(shiFocus.actualBasis.length, 1);
  assert.equal(shiFocus.actualBasis[0].fieldPath, "yao_rows[1]");
  assert.equal(serializeFocusAllText(shiFocus).includes("应爻"), false, "Must NOT fabricate missing 应爻");

  // 6. Cross-system Qimen (with sizhu!) & Meihua rejected cleanly
  const qimenChart = castDivinationOffline({
    skill_id: "qimen-forecast",
    question: "合作",
    timestamp: "2026-12-28T10:30:00",
    cast_timezone: "Asia/Shanghai",
    seed: 1011,
  }).contextJson;
  assert.equal(extractGuidedPilotOverview("liuyao-divination", qimenChart, "事业")?.focuses.length, 0);
  assert.equal(
    extractGuidedPilotOverview("liuyao-divination", { school: "meihua-yishu", original_hexagram: "乾为天" }, "事业")
      ?.focuses.length,
    0
  );
});

test("V5-S6-C1-GUARD-05: Qimen forbids fabricating palace names or '-' placeholders, validates dun/jieqi/men/xing/shen, and preserves original palace index", () => {
  const ovBad = extractGuidedPilotOverview(
    "qimen-forecast",
    {
      dun: "阳遁99局",
      jieqi: "假节气",
      palaces: [null, {}, { palace: "   ", men: "假门", xing: "假星", shen: "假神" }],
    },
    "事业发展"
  );
  assert.ok(ovBad);
  assert.equal(ovBad.focuses.length, 0);

  // Partial palace without palace name / xing / shen -> preserves original index 2, zero "-" or "落宫"/"值符宫"
  const ovPartial = extractGuidedPilotOverview(
    "qimen-forecast",
    {
      palaces: [null, {}, { men: "开门" }, { shen: "值符" }],
    },
    "近期工作机会"
  );
  assert.ok(ovPartial);
  assert.equal(ovPartial.focuses.length, 2);
  const kaimenFocus = ovPartial.focuses.find((f) => f.category === "所问用神宫");
  assert.ok(kaimenFocus);
  assert.deepEqual(kaimenFocus.actualBasis, [
    { fieldPath: "palaces[2].men", label: "八门", value: "开门" },
  ]);
  assert.equal(serializeFocusAllText(kaimenFocus).includes("落宫"), false);
  assert.equal(kaimenFocus.actualBasis.some((b) => b.value === "-"), false);

  const zfFocus = ovPartial.focuses.find((f) => f.category === "值符主事");
  assert.ok(zfFocus);
  assert.deepEqual(zfFocus.actualBasis, [
    { fieldPath: "palaces[3].shen", label: "八神", value: "值符" },
  ]);
  assert.equal(serializeFocusAllText(zfFocus).includes("值符宫"), false);
});

test("V5-S6-C1-GUARD-06: Western Astro rejects null/empty/NaN/invalid houses without throwing, preserves legitimate 0° & orb=0 & original indices", () => {
  // 1. Null aspects & empty/missing-sign planets MUST NOT throw or emit focuses
  const ovBad = extractGuidedPilotOverview(
    "western-astro",
    {
      natal_planets: [
        null,
        {},
        { name: "太阳" },
        { name: "太阳", sign: "   " },
        { name: "太阳", sign: "无效星座" },
      ],
      natal_aspects: [null, {}, { p1: "太阳", p2: "月亮", type: "无效相", orb: 1 }],
    },
    "事业发展"
  );
  assert.ok(ovBad);
  assert.equal(ovBad.focuses.length, 0);

  // 2. Legitimate 0 (degree=0, longitude=0, orb=0) preserved + invalid house/NaN ignored + original indices preserved
  const ovZero = extractGuidedPilotOverview(
    "western-astro",
    {
      natal_planets: [
        null,
        {},
        { name: "太阳", sign: "白羊座", degree: 0, longitude: 0, house: 1 },
        { name: "月亮", sign: "金牛座", degree: Number.NaN, house: 0 },
        { name: "土星", sign: "摩羯座", lon: 270, house: 13 },
      ],
      natal_aspects: [
        null,
        { p1: "太阳", p2: "月亮", type: "合相", orb: 0 },
        { p1: "月亮", p2: "土星", type: "刑相", orb: Number.NaN },
      ],
    },
    "长期事业发展"
  );
  assert.ok(ovZero);
  const sunFocus = ovZero.focuses.find((f) => f.category === "太阳主轴");
  assert.ok(sunFocus);
  assert.equal(sunFocus.actualBasis[0].fieldPath, "natal_planets[2].sign");
  assert.equal(sunFocus.actualBasis[0].value, "白羊座 0.0°");
  assert.equal(sunFocus.actualBasis[1].value, "第1宫");

  const moonFocus = ovZero.focuses.find((f) => f.category === "月亮情绪");
  assert.ok(moonFocus);
  const moonTxt = serializeFocusAllText(moonFocus);
  assert.equal(moonTxt.includes("NaN"), false);
  assert.equal(moonTxt.includes("第0宫"), false);

  const saturnFocus = ovZero.focuses.find((f) => f.category === "所问主星");
  assert.ok(saturnFocus);
  assert.equal(saturnFocus.actualBasis[0].value, "摩羯座 0.0°");
  assert.equal(serializeFocusAllText(saturnFocus).includes("第13宫"), false);

  const aspFocus = ovZero.focuses.find((f) => f.category === "核心紧相位");
  assert.ok(aspFocus);
  assert.equal(aspFocus.actualBasis[0].fieldPath, "natal_aspects[1]");
  assert.ok(aspFocus.actualBasis[0].value.includes("容许度 0.0°"));
});

test("V5-S6-C1-GUARD-07: Cross-system matrix isolation across all 6 pilots, non-pilot lock, non-object inputs, and 0/174 default baseline drift", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const bzFull = calculateBaziZiweiOffline({
      solar_date: "1990-05-12",
      time_str: "12:30",
      longitude: 120,
      timezone: "Asia/Shanghai",
      gender: "male",
      use_true_solar_time: false,
    }).contextJson as Record<string, unknown>;
    const realCharts: Record<(typeof S6_C1_PILOT_SKILL_IDS)[number], Record<string, unknown>> = {
      bazi: { bazi: bzFull.bazi },
      ziwei: { ziwei: bzFull.ziwei },
      "liuyao-divination": castDivinationOffline({
        skill_id: "liuyao-divination",
        question: "工作",
        timestamp: "2026-12-28T10:30:00",
        cast_timezone: "Asia/Shanghai",
        seed: 1011,
      }).contextJson,
      "qimen-forecast": castDivinationOffline({
        skill_id: "qimen-forecast",
        question: "工作",
        timestamp: "2026-12-28T10:30:00",
        cast_timezone: "Asia/Shanghai",
        seed: 1011,
      }).contextJson,
      "western-astro": calculateWesternAstroOffline({
        solar_date: "1990-05-12",
        time_str: "12:30",
        longitude: 120,
        timezone: "Asia/Shanghai",
        use_true_solar_time: false,
      }).contextJson,
      tarot: {
        ...(await drawTarotOffline("three", "莱德·韦特（1909 公版）", {
          seed: 1234,
          timestamp: "2026-12-28T10:30:00",
        })),
      },
    };

    // Every pilot rejects non-object inputs AND every OTHER pilot's chart payload with 0 focuses and 0 throws
    for (const targetSkill of S6_C1_PILOT_SKILL_IDS) {
      for (const bad of [null, undefined, "", 0, [], "string"] as unknown[]) {
        const ov = extractGuidedPilotOverview(targetSkill, bad as any, "测试");
        assert.ok(ov);
        assert.equal(ov.focuses.length, 0);
      }
      for (const sourceSkill of S6_C1_PILOT_SKILL_IDS) {
        if (sourceSkill === targetSkill) continue;
        const ovCross = extractGuidedPilotOverview(targetSkill, realCharts[sourceSkill], "事业与感情");
        assert.ok(ovCross);
        assert.equal(
          ovCross.focuses.length,
          0,
          `Cross-system isolation failed: ${sourceSkill} chart leaked focuses into ${targetSkill}`
        );
      }
    }

    // S6-C.1 pilot-set lock: non-pilots still return false from isS6C1PilotSkill
    for (const nonPilot of [
      "mingyu",
      "meihua-yishu",
      "xiaoliuren-divination",
      "liuren-skill",
      "heluo-lishu",
      "vedic-prashna",
      "cross-system",
      "zeri",
    ]) {
      assert.equal(isS6C1PilotSkill(nonPilot), false);
    }

    // S6-C.2 deferred & unknown module lock: mingyu, cross-system, unknown IDs strictly return false / null
    for (const deferredOrUnknown of [
      "mingyu",
      "cross-system",
      "zeri",
      "bazi-ziwei",
      "unknown-skill",
      "",
    ]) {
      assert.equal(isGuidedExplainerSkill(deferredOrUnknown), false);
      assert.equal(extractGuidedPilotOverview(deferredOrUnknown, realCharts.bazi, "事业"), null);
    }

    // 174 default prompt baseline remains 100% unchanged
    const saved = JSON.parse(
      fs.readFileSync(path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json"), "utf8")
    ) as { matrix_sha256: string };
    const matrix = await runDeterministic174Matrix();
    assert.equal(sha256Text(stableStringify(matrix)), saved.matrix_sha256);
  } finally {
    env.reset();
  }
});
