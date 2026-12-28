import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder";
import { interpretChartOrCastDirect } from "../../src/services/llmClient";
import {
  DEFAULT_SETTINGS,
  deleteReaderAnnotation,
  exportSanitizedBackupJson,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadReaderProgress,
  loadSettings,
  patchSettings,
  saveReaderAnnotation,
  saveReaderProgress,
  saveSettings,
  toggleReaderBookmark,
} from "../../src/storage";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine";
import type { PromptAttachedItem } from "../../src/types";

const env = installOfflineTestEnv(path.resolve(process.cwd(), "public"));
const QUESTION = "2027 年换工作，哪些条件值得关注？";
const DATE = "2026-12-25";

test("U10 & U11: attached chart factors and classic quotes dedupe, enter preview & built-in AI, and sync removal", async () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmBaseUrl: "https://mock.local/v1",
    llmApiKey: "sk-mock",
    llmModel: "mock-model",
  });
  env.setLlmHandler(async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: "模拟回复" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  );

  const bz = calculateBaziZiweiOffline({
    solar_date: "1992-05-18",
    time_str: "09:30",
    longitude: 121.4737,
    gender: "male",
    use_true_solar_time: true,
  });
  const ctx = { true_solar_time_info: bz.contextJson.true_solar_time_info, bazi: bz.contextJson.bazi };

  const factor: PromptAttachedItem = {
    id: "factor_bazi_正官",
    kind: "chart_factor",
    label: "正官",
    detail: "四柱八字盘面要素「正官」",
    moduleId: "bazi",
  };
  const quote: PromptAttachedItem = {
    id: "reader_ditiansui_0_1",
    kind: "classic_quote",
    label: "《滴天髓》·官杀章",
    detail: "何知其人贵，官星有理会。",
    source: "滴天髓·官杀章（刘伯温）",
  };

  // Duplicate items passed in -> must be deduplicated
  const withBoth = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    attachedItems: [factor, factor, quote],
  });

  assert.ok(withBoth.fullStandalonePrompt.includes("【用户点选的盘面分析重点"));
  assert.ok(withBoth.fullStandalonePrompt.includes("【用户自选附带的古籍原文"));
  assert.ok(withBoth.fullStandalonePrompt.includes("滴天髓·官杀章（刘伯温）"));
  assert.equal(
    withBoth.fullStandalonePrompt.split("四柱八字盘面要素「正官」").length - 1,
    1,
    "U10: duplicate attached factors must be deduplicated"
  );

  // Built-in AI request also receives attached items
  await interpretChartOrCastDirect({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    transitDate: DATE,
    attachedItems: [factor, quote],
  });
  const reqBody = JSON.parse(env.fetchCalls[0].bodyText);
  assert.ok(reqBody.messages[1].content.includes("何知其人贵，官星有理会。"));

  // After removing quote, it disappears completely from preview & prompt
  const afterRemove = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question: QUESTION,
    contextJson: ctx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: DATE,
    attachedItems: [factor],
  });
  assert.equal(afterRemove.fullStandalonePrompt.includes("何知其人贵，官星有理会。"), false);
});

test("U11: reader progress, bookmarks, and annotations persist and delete cleanly", () => {
  env.reset();
  saveReaderProgress({ bookId: "ditiansui", chapterIdx: 3, pageIdx: 2, updatedAt: "2026-12-25T00:00:00.000Z" });
  const p = loadReaderProgress("ditiansui");
  assert.equal(p?.chapterIdx, 3);
  assert.equal(p?.pageIdx, 2);

  const added = toggleReaderBookmark({
    id: "ditiansui_3_2",
    bookId: "ditiansui",
    bookTitle: "滴天髓",
    chapterIdx: 3,
    chapterTitle: "卷三",
    pageIdx: 2,
    snippet: "原典摘录",
    createdAt: "2026-12-25T00:00:00.000Z",
  });
  assert.equal(added.added, true);
  assert.equal(loadReaderBookmarks().length, 1);

  const removed = toggleReaderBookmark(added.list[0]);
  assert.equal(removed.added, false);
  assert.equal(loadReaderBookmarks().length, 0);

  saveReaderAnnotation({
    id: "note_1",
    bookId: "ditiansui",
    bookTitle: "滴天髓",
    chapterIdx: 3,
    chapterTitle: "卷三",
    quote: "何知其人贵，官星有理会。",
    note: "重点核对官星清纯度",
    createdAt: "2026-12-25T00:00:00.000Z",
  });
  assert.equal(loadReaderAnnotations("ditiansui").length, 1);
  deleteReaderAnnotation("note_1");
  assert.equal(loadReaderAnnotations("ditiansui").length, 0);
});

test("U12: patching appearance/prompt settings never overwrites saved API key, and backup strips secrets", () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmBaseUrl: "https://custom.api/v1",
    llmApiKey: "sk-keep-me-safe",
    llmModel: "deepseek-chat",
    visionApiKey: "sk-vision-secret",
  });

  // Patching appearance & prompt preferences must NOT clobber API config
  patchSettings({ theme: "obsidian", fontSize: "lg", defaultPromptStance: "critique_only", defaultUseTrueSolarTime: false });
  const reloaded = loadSettings();
  assert.equal(reloaded.theme, "obsidian");
  assert.equal(reloaded.fontSize, "lg");
  assert.equal(reloaded.defaultPromptStance, "critique_only");
  assert.equal(reloaded.defaultUseTrueSolarTime, false);
  assert.equal(reloaded.llmApiKey, "sk-keep-me-safe", "U12: API key must remain untouched");
  assert.equal(reloaded.llmBaseUrl, "https://custom.api/v1");

  // Exported backup must strip API keys
  const backup = JSON.parse(exportSanitizedBackupJson());
  assert.equal(backup.settings.llmApiKey, "");
  assert.equal(backup.settings.visionApiKey, "");
});
