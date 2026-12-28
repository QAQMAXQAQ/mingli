import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { buildUnifiedPrompt, formatChartDataChinese } from "../../src/services/promptBuilder";
import { searchDualCitations } from "../../src/services/knowledgeIndex";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine";
import { castDivinationOffline } from "../../src/engines/divinationEngine";
import { DEFAULT_SETTINGS, saveSettings } from "../../src/storage";

const rootDir = process.cwd();
const env = installOfflineTestEnv(path.resolve(rootDir, "public"));

const QUESTION = "2027 年换工作，哪些条件值得关注？";
const TRANSIT_DATE = "2026-12-25";

function buildPilotContexts() {
  const bzZw = calculateBaziZiweiOffline({
    solar_date: "1992-05-18",
    time_str: "09:30",
    longitude: 121.4737,
    gender: "male",
    use_true_solar_time: true,
  });
  const baziCtx = {
    true_solar_time_info: bzZw.contextJson.true_solar_time_info,
    gender: "男",
    bazi: bzZw.contextJson.bazi,
  };
  const ziweiCtx = {
    true_solar_time_info: bzZw.contextJson.true_solar_time_info,
    ziwei: bzZw.contextJson.ziwei,
  };
  const liuyaoRes = castDivinationOffline({
    skill_id: "liuyao-divination",
    question: QUESTION,
    intent: "官运",
    manual_input: "7,8,9,7,8,6",
  });
  const crossCtx = {
    school: "cross-system",
    target_date: `${TRANSIT_DATE}（丙午年 庚子月 癸酉日）`,
    systems_count: 3,
    evidence_cards: [
      { system_id: "bazi", system_name: "四柱八字", summary_zh: formatChartDataChinese("bazi", baziCtx).slice(0, 1200) },
      { system_id: "ziwei", system_name: "紫微斗数", summary_zh: formatChartDataChinese("ziwei", ziweiCtx).slice(0, 1200) },
      { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: formatChartDataChinese("liuyao-divination", liuyaoRes.contextJson) },
    ],
  };
  return { baziCtx, ziweiCtx, liuyaoCtx: liuyaoRes.contextJson, crossCtx };
}

test("U01 & U03: bazi, ziwei, and liuyao-divination use dedicated templates with mandatory constraints preserved", async () => {
  env.reset();
  saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN" });
  const { baziCtx, ziweiCtx, liuyaoCtx } = buildPilotContexts();

  const bazi = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question: QUESTION,
    contextJson: baziCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: TRANSIT_DATE,
    transitScope: "single_day",
  });
  const ziwei = await buildUnifiedPrompt({
    skillId: "ziwei",
    skillName: "紫微斗数（吉真飞星方盘）",
    question: QUESTION,
    contextJson: ziweiCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: TRANSIT_DATE,
    transitScope: "single_day",
  });
  const liuyao = await buildUnifiedPrompt({
    skillId: "liuyao-divination",
    skillName: "六爻纳甲占卜",
    question: QUESTION,
    contextJson: liuyaoCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: TRANSIT_DATE,
    transitScope: "natal_only",
  });

  // Dedicated domain structure
  assert.ok(bazi.fullStandalonePrompt.includes("月令格局与旺衰调候"));
  assert.ok(bazi.fullStandalonePrompt.includes("扶抑与调候"));
  assert.ok(ziwei.fullStandalonePrompt.includes("命身宫与三方四正"));
  assert.ok(ziwei.fullStandalonePrompt.includes("四化飞星"));
  assert.ok(liuyao.fullStandalonePrompt.includes("取用神与日月旺衰"));
  assert.ok(liuyao.fullStandalonePrompt.includes("严禁扩写完整人生"));

  // Mandatory constraints preserved (never weakened)
  for (const p of [bazi.fullStandalonePrompt, ziwei.fullStandalonePrompt, liuyao.fullStandalonePrompt]) {
    assert.ok(p.includes("严格基于"));
    assert.ok(p.includes("严禁"));
    assert.ok(p.includes("必须"));
    assert.ok(p.includes("不篡改盘面"));
    assert.ok(p.includes("不凭空捏造古文"));
    assert.ok(p.includes("Markdown 分级标题"));
    assert.ok(p.includes("末尾摘要"));
  }
});

test("U02 & U03: cross-system removes legacy '总话' instruction, enforces independent-first then <=4-column comparison", async () => {
  env.reset();
  saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN" });
  const { crossCtx } = buildPilotContexts();

  const cross = await buildUnifiedPrompt({
    skillId: "cross-system",
    skillName: "多盘合参（四柱八字+紫微斗数+六爻纳甲）",
    question: QUESTION,
    contextJson: crossCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: TRANSIT_DATE,
    transitScope: "single_day",
  });

  const txt = cross.fullStandalonePrompt;
  assert.equal(txt.includes("一段连贯汇总总话"), false, "legacy 总话 instruction must be removed");
  assert.equal(txt.includes("汇总成一大段总话"), false, "legacy 总话 wording must be removed");

  assert.ok(txt.includes("## 一、问题速览"));
  assert.ok(txt.includes("## 二、逐体系独立分析"));
  assert.ok(txt.includes("## 三、横向对照表"));
  assert.ok(txt.includes("不超过 4 列"));
  assert.ok(txt.includes("## 四、共同点与分歧"));
  assert.ok(txt.includes("不代表事件发生概率更高"));
  assert.ok(txt.includes("## 五、时间阶段、现实条件与末尾摘要"));

  // Mandatory constraints preserved
  assert.ok(txt.includes("严格以"));
  assert.ok(txt.includes("严禁重排"));
  assert.ok(txt.includes("不得篡改盘面"));
  assert.ok(txt.includes("不编造"));

  // Per-system isolated classic sections present
  assert.ok(txt.includes("【分体系专属参考古籍与条文（按体系隔离，禁止串用）】"));
  assert.ok(txt.includes("### 【四柱八字】专属参考古籍"));
  assert.ok(txt.includes("### 【紫微斗数】专属参考古籍"));
  assert.ok(txt.includes("### 【六爻纳甲】专属参考古籍"));

  // Verify CrossSystemScreen.tsx also removed legacy 总话 copy
  const crossScreenSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/CrossSystemScreen.tsx"), "utf-8");
  assert.equal(crossScreenSrc.includes("汇总成一大段总话"), false);
  assert.equal(crossScreenSrc.includes("置顶一大段连贯总话"), false);
});

test("U07: strict citation matching isolates systems, handles no-match without fabricating, and blocks cross-system leakage", async () => {
  env.reset();
  // 1. Matched case: bazi returns only bazi classics
  const baziHits = await searchDualCitations("bazi", ["正官", "七杀"], { strict: true, question: QUESTION });
  assert.ok(baziHits.classics.length > 0, "bazi should match relevant bazi classics");
  assert.ok(
    baziHits.classics.every((c) => c.category === "bazi"),
    "bazi strict search must NEVER leak non-bazi classics"
  );

  // 2. No-match case: bogus term with no question must return empty arrays (never fabricate)
  const emptyHits = await searchDualCitations("bazi", ["完全不存在的虚构术语XYZ"], { strict: true });
  assert.equal(emptyHits.classics.length, 0, "no-match strict search must not fabricate classics");
  assert.equal(emptyHits.fullBookExcerpts.length, 0, "no-match strict search must not fabricate full-book fallback");

  // 3. Cross-system term isolation: searching liuyao with a ziwei-only star must NOT return ziwei classics
  const crossTermHits = await searchDualCitations("liuyao-divination", ["紫微星", "化禄"], { strict: true });
  assert.ok(
    crossTermHits.classics.every((c) => c.category === "liuyao"),
    "liuyao strict search must NEVER return ziwei classics"
  );
});
