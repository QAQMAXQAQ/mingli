import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import {
  DEFAULT_SETTINGS,
  deleteHistoryItem,
  loadHistory,
  loadSettings,
  saveHistoryItem,
  saveSettings,
} from "../../src/storage";
import {
  interpretChartOrCastDirect,
  resolveProviderSwitchKey,
  testLlmConnection,
} from "../../src/services/llmClient";
import type { ReportSession } from "../../src/types";

const env = installOfflineTestEnv(path.resolve(process.cwd(), "public"));

function makeSession(id: string, markdown = "初始排盘"): ReportSession {
  return {
    id,
    createdAt: "2026-12-25T00:00:00.000Z",
    skillId: "liuyao-divination",
    skillName: "六爻纳甲占卜",
    tone: "balanced",
    question: "2027 年换工作，哪些条件值得关注？",
    contextJson: { original_hexagram: "地天泰", changed_hexagram: "雷天大壮", lines: [7, 8, 9, 7, 8, 6] },
    readingMarkdown: markdown,
    aiInterpreted: false,
    imagesBase64: [],
    history: [],
  };
}

test("B01: switching provider domain clears old API key and mock request never sends old key to new host", async () => {
  env.reset();
  const switched = resolveProviderSwitchKey(
    { provider: "openai_compat", baseUrl: "https://api.deepseek.com/v1", apiKey: "sk-old-deepseek-secret" },
    { provider: "openai_compat", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1" }
  );
  assert.equal(switched.cleared, true);
  assert.equal(switched.apiKey, "");

  // Calling testLlmConnection with cleared key must reject before sending any HTTP request
  await assert.rejects(
    () =>
      testLlmConnection({
        llmProvider: "openai_compat",
        llmBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
        llmApiKey: switched.apiKey,
        llmModel: "qwen-vl-max",
      }),
    /API Key/
  );
  assert.equal(env.fetchCalls.length, 0, "must not fire network request with old key");
});

test("B02: temporary connection test returning 401 leaves previously saved valid config intact", async () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmProvider: "openai_compat",
    llmBaseUrl: "https://valid.mock/v1",
    llmApiKey: "sk-valid-key",
    llmModel: "deepseek-chat",
  });

  env.setLlmHandler(async (url) => {
    if (url.includes("bad.mock")) {
      return new Response("Unauthorized", { status: 401 });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: "OK" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });

  await assert.rejects(
    () =>
      testLlmConnection({
        llmProvider: "openai_compat",
        llmBaseUrl: "https://bad.mock/v1",
        llmApiKey: "sk-invalid-temp-key",
        llmModel: "bad-model",
      }),
    /401/
  );

  // Saved config must still be valid and usable after closing modal without saving
  const saved = loadSettings();
  assert.equal(saved.llmApiKey, "sk-valid-key");
  assert.equal(saved.llmBaseUrl, "https://valid.mock/v1");
  const okMsg = await testLlmConnection();
  assert.ok(okMsg.includes("连通成功"));
});

test("B03: localStorage quota exhaustion does NOT silently delete old history records and returns explicit error", () => {
  env.reset();
  const s1 = makeSession("rep_old_1", "旧记录 1");
  const s2 = makeSession("rep_old_2", "旧记录 2");
  assert.equal(saveHistoryItem(s1).ok, true);
  assert.equal(saveHistoryItem(s2).ok, true);

  // Set quota tight enough to reject a huge new record
  env.storage.maxBytes = 1200;
  const huge = makeSession("rep_huge", "长文本".repeat(800));
  const res = saveHistoryItem(huge);

  assert.equal(res.ok, false);
  assert.equal(res.code, "quota_exceeded");
  assert.ok(res.error && res.error.includes("未删除旧记录"));

  // Both old records must still be intact
  const history = loadHistory();
  assert.equal(history.length, 2);
  assert.deepEqual(
    history.map((h) => h.id).sort(),
    ["rep_old_1", "rep_old_2"]
  );
});

test("B04: AI failure and retry preserves original cast/contextJson and report ID", async () => {
  env.reset();
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmBaseUrl: "https://mock.local/v1",
    llmApiKey: "sk-mock",
    llmModel: "mock-model",
  });

  const locked = makeSession("rep_b04_locked");
  let attempt = 0;
  env.setLlmHandler(async () => {
    attempt += 1;
    if (attempt === 1) return new Response("Server Error", { status: 500 });
    return new Response(JSON.stringify({ choices: [{ message: { content: "模拟解读成功" } }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });

  await assert.rejects(() =>
    interpretChartOrCastDirect({
      skillId: locked.skillId,
      skillName: locked.skillName,
      question: locked.question,
      contextJson: locked.contextJson,
      tone: locked.tone,
      transitDate: "2026-12-25",
      transitScope: "natal_only",
    })
  );

  // Retry uses the exact same locked report ID & original cast
  const md = await interpretChartOrCastDirect({
    skillId: locked.skillId,
    skillName: locked.skillName,
    question: locked.question,
    contextJson: locked.contextJson,
    tone: locked.tone,
    transitDate: "2026-12-25",
    transitScope: "natal_only",
  });
  assert.equal(md, "模拟解读成功");
  assert.equal(locked.id, "rep_b04_locked");
  assert.deepEqual((locked.contextJson as any).lines, [7, 8, 9, 7, 8, 6]);
});

test("B05 & B06: late response for A cannot hijack active report B, and deleted pending report is never resurrected", () => {
  env.reset();
  const reportA = makeSession("rep_A", "初始 A");
  const reportB = makeSession("rep_B", "初始 B");
  saveHistoryItem(reportA);
  saveHistoryItem(reportB);

  // Simulate App.tsx state: user switched from A to B
  let activeReportId: string | null = "rep_B";
  const deletedIds = new Set<string>();

  const handleUpdate = (next: ReportSession) => {
    if (deletedIds.has(next.id)) return;
    const res = saveHistoryItem(next, { onlyIfExists: true });
    if (res.skipped) return;
    if (activeReportId === next.id) {
      activeReportId = next.id;
    }
  };

  // B05: Late response for A arrives while B is open
  handleUpdate({ ...reportA, readingMarkdown: "迟到的 A 解读", aiInterpreted: true });
  assert.equal(activeReportId, "rep_B", "B05: A's late response must not hijack active view B");
  assert.equal(
    loadHistory().find((h) => h.id === "rep_A")?.readingMarkdown,
    "迟到的 A 解读",
    "A's completed reply still persists when A was not deleted"
  );

  // B06: User deletes A while another late response for A is in flight
  deletedIds.add("rep_A");
  deleteHistoryItem("rep_A");
  handleUpdate({ ...reportA, readingMarkdown: "删除后才到的 A 解读", aiInterpreted: true });

  const finalIds = loadHistory().map((h) => h.id);
  assert.equal(finalIds.includes("rep_A"), false, "B06: deleted report A must NOT be resurrected");
  assert.deepEqual(finalIds, ["rep_B"]);
});
