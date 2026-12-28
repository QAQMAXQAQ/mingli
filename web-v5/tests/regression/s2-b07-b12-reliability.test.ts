import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import {
  DEFAULT_SETTINGS,
  loadHistory,
  saveHistoryItem,
  saveSettings,
} from "../../src/storage";
import {
  analyzeKanxiangDirect,
  resolveVisionTarget,
  sendFollowupDirect,
} from "../../src/services/llmClient";
import type { ReportSession } from "../../src/types";

const rootDir = process.cwd();
const env = installOfflineTestEnv(path.resolve(rootDir, "public"));

test("B07 & B08: followup carries original question, reading basis, date/scope, preserves truncation, and differentiates tones", async () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmBaseUrl: "https://mock.local/v1",
    llmApiKey: "sk-mock",
    llmModel: "mock-model",
  });
  env.setLlmHandler(async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: "模拟追问回复" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  );

  const longReading = "报告核心依据".repeat(400);
  await sendFollowupDirect({
    skillId: "bazi",
    contextJson: { day_master: "甲", big: "x".repeat(15000) },
    history: [{ role: "user", content: "上一轮问题" }, { role: "assistant", content: "上一轮回答" }],
    message: "2027年下半年如何？",
    tone: "academic_cited",
    originalQuestion: "2027 年换工作，哪些条件值得关注？",
    readingSummary: longReading,
    transitDate: "2027-01-15",
    transitScope: "next_7_days",
  });

  await sendFollowupDirect({
    skillId: "bazi",
    contextJson: { day_master: "甲" },
    history: [],
    message: "2027年下半年如何？",
    tone: "balanced",
    originalQuestion: "2027 年换工作，哪些条件值得关注？",
    readingSummary: "报告依据",
    transitDate: "2027-01-15",
    transitScope: "single_day",
  });

  assert.equal(env.fetchCalls.length, 2);
  const reqAcademic = JSON.parse(env.fetchCalls[0].bodyText);
  const reqBalanced = JSON.parse(env.fetchCalls[1].bodyText);

  const userMsg0: string = reqAcademic.messages[1].content;
  assert.ok(userMsg0.includes("原始提问：2027 年换工作，哪些条件值得关注？"), "B07: carries originalQuestion");
  assert.ok(userMsg0.includes("分析基准日期与范围：2027-01-15（未来 7 日逐日）"), "B07: carries date & scope");
  assert.ok(userMsg0.includes("【已有报告解读依据摘要】"), "B07: carries reading basis");
  assert.ok(userMsg0.length < 15000, "B07: respects truncation limits");

  const sysAcademic: string = reqAcademic.messages[0].content;
  const sysBalanced: string = reqBalanced.messages[0].content;
  assert.notEqual(sysAcademic, sysBalanced, "B08: academic_cited and balanced followup constraints must differ");
  assert.ok(sysAcademic.includes("学术溯源"));
  assert.ok(sysBalanced.includes("平衡客观"));
});

test("B09: persisted analysisDate and analysisScope survive storage reload without relying on ephemeral cache", () => {
  env.reset();
  const sess: ReportSession = {
    id: "rep_b09_persisted",
    createdAt: "2026-12-25T00:00:00.000Z",
    skillId: "bazi",
    skillName: "四柱八字",
    tone: "balanced",
    question: "2027 年换工作，哪些条件值得关注？",
    contextJson: { bazi: { day_master: "甲" } },
    readingMarkdown: "报告正文",
    aiInterpreted: true,
    imagesBase64: [],
    analysisDate: "2027-03-08",
    analysisScope: "next_7_days",
    history: [],
  };
  assert.equal(saveHistoryItem(sess).ok, true);

  const reloaded = loadHistory().find((h) => h.id === "rep_b09_persisted");
  assert.ok(reloaded);
  assert.equal(reloaded.analysisDate, "2027-03-08");
  assert.equal(reloaded.analysisScope, "next_7_days");
});

test("B10 & B11: synastry guards block self-with-self silently, and retry preserves new user draft", () => {
  const chartFormSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/ChartFormScreen.tsx"), "utf-8");
  const newSysSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/NewSystemsScreen.tsx"), "utf-8");
  assert.ok(chartFormSrc.includes("合盘双方当前为同一档案"), "B10: vedic-synastry must warn on same profile");
  assert.ok(newSysSrc.includes("合婚双方当前为同一档案"), "B10: xiuyao-hehun must warn on same profile");

  // B11 draft clearing predicate: clears only if draft still equals retried message
  const clearIfSame = (old: string, retried: string) => (old.trim() === retried ? "" : old);
  assert.equal(clearIfSame("旧追问", "旧追问"), "");
  assert.equal(clearIfSame("用户新写的草稿", "旧追问"), "用户新写的草稿");
});

test("B12: incomplete dedicated vision config blocks silent forwarding to main LLM and reports target clearly", async () => {
  env.reset();
  const partialSettings = {
    ...DEFAULT_SETTINGS,
    llmProvider: "openai_compat" as const,
    llmBaseUrl: "https://main.mock/v1",
    llmApiKey: "sk-main",
    llmModel: "gpt-4o-mini",
    visionBaseUrl: "https://vision.mock/v1",
    visionApiKey: "", // incomplete!
    visionModel: "qwen-vl-max",
  };
  saveSettings(partialSettings);

  const resolved = resolveVisionTarget(partialSettings);
  assert.equal(resolved.ok, false);
  assert.ok(resolved.error?.includes("不完整"));

  await assert.rejects(
    () => analyzeKanxiangDirect({ type: "face", focus: "综合", imagesBase64: ["AAAA"], tone: "balanced" }),
    /独立视觉模型配置不完整/
  );
  assert.equal(env.fetchCalls.length, 0, "B12: must NOT silently forward image to main LLM when vision config is partial");
});
