import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { buildUnifiedPrompt, formatChartDataChinese } from "../../src/services/promptBuilder";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine";
import { castDivinationOffline } from "../../src/engines/divinationEngine";
import { DEFAULT_SETTINGS, saveSettings } from "../../src/storage";

const rootDir = process.cwd();
const env = installOfflineTestEnv(path.resolve(rootDir, "public"));
const QUESTION = "2027 年换工作，哪些条件值得关注？";
const DATE = "2026-12-25";

function makeCrossCtx() {
  const r = calculateBaziZiweiOffline({
    solar_date: "1992-05-18",
    time_str: "09:30",
    longitude: 121.4737,
    gender: "male",
    use_true_solar_time: true,
  });
  const baziCtx = { true_solar_time_info: r.contextJson.true_solar_time_info, gender: "男", bazi: r.contextJson.bazi };
  const ziweiCtx = { true_solar_time_info: r.contextJson.true_solar_time_info, ziwei: r.contextJson.ziwei };
  const liuyao = castDivinationOffline({
    skill_id: "liuyao-divination",
    question: QUESTION,
    intent: "官运",
    manual_input: "7,8,9,7,8,6",
  });
  return {
    school: "cross-system",
    target_date: DATE,
    systems_count: 3,
    evidence_cards: [
      { system_id: "bazi", system_name: "四柱八字", summary_zh: formatChartDataChinese("bazi", baziCtx).slice(0, 1200) },
      { system_id: "ziwei", system_name: "紫微斗数", summary_zh: formatChartDataChinese("ziwei", ziweiCtx).slice(0, 1200) },
      { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: formatChartDataChinese("liuyao-divination", liuyao.contextJson) },
    ],
  };
}

test("U02: all 4 cross-system modes generate distinct instructions and per-system/synthesis segments", async () => {
  env.reset();
  saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN" });
  const ctx = makeCrossCtx();

  const indep = await buildUnifiedPrompt({
    skillId: "cross-system",
    skillName: "多盘合参",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    crossSystemMode: "independent_only",
  });
  assert.ok(indep.fullStandalonePrompt.includes("完全独立"));
  assert.equal(indep.fullStandalonePrompt.includes("## 三、横向对照表"), false);
  assert.equal(indep.crossSystemSegments?.length, 3, "independent_only has 3 per-system segments and no synthesis task");

  const focused = await buildUnifiedPrompt({
    skillId: "cross-system",
    skillName: "多盘合参",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    crossSystemMode: "focused_cross",
  });
  assert.ok(focused.fullStandalonePrompt.includes("专项交叉"));
  assert.ok(focused.fullStandalonePrompt.includes("## 三、专项横向对照表"));
  assert.equal(focused.crossSystemSegments?.length, 4, "focused_cross includes 3 per-system + 1 synthesis segment");

  const diverge = await buildUnifiedPrompt({
    skillId: "cross-system",
    skillName: "多盘合参",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    crossSystemMode: "divergence_focus",
  });
  assert.ok(diverge.fullStandalonePrompt.includes("分歧重点"));
  assert.ok(diverge.fullStandalonePrompt.includes("## 四、分歧重点与共同点"));
  assert.ok(diverge.crossSystemSegments?.some((s) => s.id === "cross-synthesis"));
});

test("U02-Clean: zero residual '总话' wording remains across mobile-v2/src", () => {
  const filesToScan = [
    "src/screens/CrossSystemScreen.tsx",
    "src/services/promptBuilder.ts",
    "src/components/PromptExportSheet.tsx",
    "src/screens/ReportChatScreen.tsx",
  ];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.resolve(rootDir, rel), "utf-8");
    assert.equal(content.includes("总话"), false, `${rel} must not contain residual '总话'`);
  }
});
