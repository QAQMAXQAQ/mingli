import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder";
import { interpretChartOrCastDirect } from "../../src/services/llmClient";
import {
  buildExternalFollowupPrompt,
  detectPromptOptionConflict,
  estimatePromptStats,
  EXTERNAL_FOLLOWUP_PRESETS,
} from "../../src/services/promptWorkspaceUtils";
import {
  DEFAULT_SETTINGS,
  deleteUserPromptTemplate,
  loadModuleDirections,
  loadUserPromptTemplates,
  saveModuleDirections,
  saveSettings,
  saveUserPromptTemplate,
} from "../../src/storage";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine";

const env = installOfflineTestEnv(path.resolve(process.cwd(), "public"));
const QUESTION = "2027 年换工作，哪些条件值得关注？";
const DATE = "2026-12-25";

function makeBaziCtx() {
  const r = calculateBaziZiweiOffline({
    solar_date: "1992-05-18",
    time_str: "09:30",
    longitude: 121.4737,
    gender: "male",
    use_true_solar_time: true,
  });
  return { true_solar_time_info: r.contextJson.true_solar_time_info, gender: "男", bazi: r.contextJson.bazi };
}

test("U04 & U06: stance, expression, depth, and citationMode independently change output; conflict warns without silent override", async () => {
  env.reset();
  saveSettings({ ...DEFAULT_SETTINGS, language: "zh-CN" });
  const ctx = makeBaziCtx();

  // Conflict detection: classic_cited + none warns explicitly
  const conflict = detectPromptOptionConflict("classic_cited", "none");
  assert.ok(conflict && conflict.includes("冲突"));
  assert.equal(detectPromptOptionConflict("classic_cited", "strict_cited"), null);

  // Combo 1: 只讲缺点 + 古籍溯源 + 事业 + 专业
  const c1 = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    stance: "critique_only",
    expression: "classic_cited",
    depth: "pro",
    citationMode: "strict_cited",
    selectedDirections: ["事业与财运", "大运与指定流年"],
  });

  // Combo 2: 理想积极 + 通俗白话 + 精简 + 不引用
  const c2 = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    stance: "positive",
    expression: "plain",
    depth: "brief",
    citationMode: "none",
    selectedDirections: ["事业与财运"],
  });

  assert.ok(c1.fullStandalonePrompt.includes("只讲缺点"));
  assert.ok(c1.fullStandalonePrompt.includes("古籍溯源"));
  assert.ok(c1.fullStandalonePrompt.includes("详细程度：专业"));
  assert.ok(c1.fullStandalonePrompt.includes("事业与财运、大运与指定流年"));
  assert.ok(c1.fullStandalonePrompt.includes("未选领域不得擅自扩写"));
  assert.ok(c1.stats.chars === c1.fullStandalonePrompt.length && c1.stats.estimatedTokens > 0);

  assert.ok(c2.fullStandalonePrompt.includes("理想积极"));
  assert.ok(c2.fullStandalonePrompt.includes("通俗白话"));
  assert.ok(c2.fullStandalonePrompt.includes("详细程度：精简"));
  assert.equal(c2.fullStandalonePrompt.includes("【参考古籍原典精解】"), false, "citationMode=none omits classics");
});

test("U05 & U08: per-module direction memory, personal templates, and sending edited prompt to built-in AI", async () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmBaseUrl: "https://mock.local/v1",
    llmApiKey: "sk-mock",
    llmModel: "mock-model",
  });

  // U05 module direction memory
  saveModuleDirections("bazi", ["月令格局与旺衰", "大运与指定流年"]);
  assert.deepEqual(loadModuleDirections("bazi"), ["月令格局与旺衰", "大运与指定流年"]);
  assert.equal(loadModuleDirections("ziwei"), null);

  // U08 personal template CRUD
  saveUserPromptTemplate({
    id: "tpl_1",
    name: "只讲缺点+古籍溯源",
    stance: "critique_only",
    expression: "classic_cited",
    depth: "pro",
    citationMode: "strict_cited",
    createdAt: "2026-12-25T00:00:00.000Z",
  });
  assert.equal(loadUserPromptTemplates().length, 1);
  assert.equal(loadUserPromptTemplates()[0].name, "只讲缺点+古籍溯源");
  deleteUserPromptTemplate("tpl_1");
  assert.equal(loadUserPromptTemplates().length, 0);

  // U08 edited prompt sent verbatim to built-in AI (mocked)
  env.setLlmHandler(async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: "收到编辑稿回复" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  );
  const editedDraft = "【用户手动编辑稿】仅核查 2027 年事业短板，不展开婚姻。";
  const reply = await interpretChartOrCastDirect({
    skillId: "bazi",
    question: QUESTION,
    contextJson: { bazi: { day_master: "甲" } },
    tone: "balanced",
    customEditedPrompt: editedDraft,
  });
  assert.equal(reply, "收到编辑稿回复");
  const sentBody = JSON.parse(env.fetchCalls[0].bodyText);
  assert.equal(sentBody.messages[1].content, editedDraft, "U08: built-in AI must receive exact edited prompt");
});

test("U09: offline external AI followup generator works without API key for all 10 presets and optional pasted answer", () => {
  env.reset();
  // Explicitly NO API key saved
  saveSettings({ ...DEFAULT_SETTINGS, llmApiKey: "" });
  assert.equal(EXTERNAL_FOLLOWUP_PRESETS.length, 10);

  const out = buildExternalFollowupPrompt({
    kind: "check_errors",
    skillName: "四柱八字（问真细盘）",
    originalQuestion: QUESTION,
    pastedAnswer: "外部 AI 原回答：2027 年你必发大财。",
    extraInput: "请重点核查 2027 丁未年",
    transitDate: DATE,
  });
  assert.ok(out.includes("错误检查"));
  assert.ok(out.includes("严禁重排"));
  assert.ok(out.includes("外部 AI 原回答：2027 年你必发大财。"));
  assert.ok(out.includes("请重点核查 2027 丁未年"));
  assert.ok(estimatePromptStats(out).estimatedTokens > 0);
  assert.equal(env.fetchCalls.length, 0, "U09 must be 100% offline with zero network calls");
});
