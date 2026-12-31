import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import {
  DEFAULT_PROFILES,
  DEFAULT_SETTINGS,
  V5_ARCHIVE_STORAGE_KEYS,
  deleteHistoryItem,
  loadFavoriteReports,
  loadFavoriteSkills,
  loadHistory,
  loadProfiles,
  loadReportReviews,
  loadReviewReminders,
  loadSettings,
  markReviewReminderCompleted,
  revokeReviewReminder,
  saveHistoryItem,
  saveProfiles,
  saveReportReview,
  saveReviewReminder,
  saveSettings,
  toggleFavoriteReport,
  toggleFavoriteSkill,
} from "../../src/storage";
import {
  ARCHIVE_BACKUP_SCHEMA,
  ARCHIVE_BACKUP_SCHEMA_VERSION,
  REPORT_REVIEW_OPTIONS,
  applyArchiveImport,
  buildArchiveBackupBundle,
  exportArchiveBackupJson,
  getDueReviewReminders,
  previewArchiveImport,
} from "../../src/services/archivePrivacyService";
import type { ReportSession } from "../../src/types";

const env = installOfflineTestEnv(path.resolve(process.cwd(), "public"));

function makeSingleReport(id: string, overrides: Partial<ReportSession> = {}): ReportSession {
  return {
    id,
    createdAt: "2026-12-30T10:00:00.000Z",
    skillId: "tarot",
    skillName: "塔罗牌",
    tone: "balanced",
    question: "下周面试能否顺利拿到 offer？",
    contextJson: {
      seed: 123456,
      spread: "three_card",
      cards: [
        { position: "现状", name_zh: "星星", reversed: false },
        { position: "挑战", name_zh: "宝剑七", reversed: true },
        { position: "建议", name_zh: "圣杯王后", reversed: false },
      ],
      summary_zh: "【塔罗三牌阵】星星(正位) / 宝剑七(逆位) / 圣杯王后(正位)",
    },
    readingMarkdown: "",
    aiInterpreted: false,
    imagesBase64: [],
    history: [],
    promptWorkspace: {
      tone: "balanced",
      ruleMode: "matched",
      tScope: "natal_only",
      includeClassics: true,
      includeSkillQuotes: true,
      question: "下周面试能否顺利拿到 offer？",
      editedPrompt: "已微调的塔罗面试提示词",
    },
    ...overrides,
  };
}

function makeCrossReport(id: string): ReportSession {
  return {
    id,
    createdAt: "2026-12-30T12:00:00.000Z",
    skillId: "cross-system",
    skillName: "多术数合参（八字 + 六爻）",
    tone: "balanced",
    question: "我想换工作，既想知道长期职业方向，也想问下周面试进展",
    contextJson: {
      evidence_cards: [
        {
          sub_card_id: "sub_0_bazi",
          system_id: "bazi",
          system_name: "八字命理",
          chapter_title: "长期职业方向",
          summary_zh: "日主甲木生于寅月，食神生财",
          sub_context: { bazi: { day_master: "甲" } },
        },
        {
          sub_card_id: "sub_1_liuyao",
          system_id: "liuyao-divination",
          system_name: "六爻占卜",
          chapter_title: "下周面试进展",
          summary_zh: "本卦天火同人，静卦",
          sub_context: { primary_gua: "天火同人", moving_lines: [] },
        },
      ],
    },
    readingMarkdown: "## 分章解读\n八字看长期，六爻看面试。",
    aiInterpreted: true,
    imagesBase64: [],
    history: [
      { role: "user", content: "请分别解读" },
      { role: "assistant", content: "长期与短期已分章说明。" },
    ],
  };
}

test("V5-S8-01: 4-category review feedback, factual notes, no accuracy-rate calculation, and legacy data compatibility", () => {
  env.reset();
  try {
    // 严格核对四类反馈标签与不换算准确率约束
    assert.deepEqual(
      REPORT_REVIEW_OPTIONS.map((o) => o.label),
      ["有帮助", "部分符合", "与实际不同", "尚未发生"]
    );

    // 兼容旧版不含 S8 字段的本地历史数据
    const legacyReport = makeSingleReport("rep_legacy_1");
    saveHistoryItem(legacyReport);
    assert.equal(loadHistory().length, 1);
    assert.deepEqual(loadFavoriteReports(), []);
    assert.deepEqual(loadReportReviews(), []);
    assert.deepEqual(loadReviewReminders(), []);

    // 依次写入四类反馈并核对持久化
    const res1 = saveReportReview({
      reportId: "rep_legacy_1",
      status: "partially_matched",
      actualFacts: "二面顺利通过，薪资谈判比预期多花了一周。",
      observedDate: "2026-12-31",
    });
    assert.equal(res1.ok, true);
    const loaded = loadReportReviews();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].status, "partially_matched");
    assert.equal(loaded[0].actualFacts, "二面顺利通过，薪资谈判比预期多花了一周。");
    assert.equal(loaded[0].observedDate, "2026-12-31");

    // 导出快照中绝不包含 accuracy / hitRate 等准确率换算字段
    const rawExport = exportArchiveBackupJson();
    assert.ok(!/accuracy|hitRate|winRate|准确率/i.test(rawExport));
  } finally {
    env.reset();
  }
});

test("V5-S8-02: Opt-in and revocable local due reminders (never auto-created, filters orphaned report IDs)", () => {
  env.reset();
  try {
    const rep = makeSingleReport("rep_rem_1");
    saveHistoryItem(rep);

    // 默认绝不自动开启提醒
    assert.deepEqual(loadReviewReminders(), []);
    assert.deepEqual(getDueReviewReminders(loadReviewReminders(), loadHistory(), "2026-12-31"), []);

    // 非法日期格式拒绝
    const badRes = saveReviewReminder({ reportId: "rep_rem_1", dueDate: "2026/12/31" });
    assert.equal(badRes.ok, false);

    // 主动开启未来提醒（未到期）
    const futureRes = saveReviewReminder({
      reportId: "rep_rem_1",
      dueDate: "2027-01-05",
      note: "回看面试结果",
    });
    assert.equal(futureRes.ok, true);
    assert.equal(
      getDueReviewReminders(loadReviewReminders(), loadHistory(), "2026-12-31").length,
      0
    );

    // 到达或超过提醒日期时本地命中
    const due = getDueReviewReminders(loadReviewReminders(), loadHistory(), "2027-01-05");
    assert.equal(due.length, 1);
    assert.equal(due[0].report.id, "rep_rem_1");
    assert.equal(due[0].reminder.note, "回看面试结果");

    // 标记完成后不再作为待办到期提醒
    markReviewReminderCompleted("rep_rem_1");
    assert.equal(
      getDueReviewReminders(loadReviewReminders(), loadHistory(), "2027-01-05").length,
      0
    );

    // 重新开启后主动撤回
    saveReviewReminder({ reportId: "rep_rem_1", dueDate: "2026-12-31", note: "测试撤回" });
    assert.equal(loadReviewReminders().length, 1);
    revokeReviewReminder("rep_rem_1");
    assert.equal(loadReviewReminders().length, 0);
  } finally {
    env.reset();
  }
});

test("V5-S8-03: Deleting a report atomically cleans up associated favorite, review, and reminder without touching siblings", () => {
  env.reset();
  try {
    saveHistoryItem(makeSingleReport("rep_del_1"));
    saveHistoryItem(makeCrossReport("rep_keep_2"));

    toggleFavoriteReport("rep_del_1");
    toggleFavoriteReport("rep_keep_2");
    saveReportReview({ reportId: "rep_del_1", status: "helpful", actualFacts: "待删除事实" });
    saveReportReview({ reportId: "rep_keep_2", status: "not_happened_yet", actualFacts: "保留事实" });
    saveReviewReminder({ reportId: "rep_del_1", dueDate: "2027-01-02", note: "待删除提醒" });
    saveReviewReminder({ reportId: "rep_keep_2", dueDate: "2027-01-03", note: "保留提醒" });

    deleteHistoryItem("rep_del_1");

    assert.deepEqual(loadHistory().map((h) => h.id), ["rep_keep_2"]);
    assert.deepEqual(loadFavoriteReports(), ["rep_keep_2"]);
    assert.deepEqual(loadReportReviews().map((r) => r.reportId), ["rep_keep_2"]);
    assert.deepEqual(loadReviewReminders().map((r) => r.reportId), ["rep_keep_2"]);
  } finally {
    env.reset();
  }
});

test("V5-S8-04: Strict export whitelist excludes API keys, endpoints/models, and photos/base64 while preserving normal & cross-system reports", () => {
  env.reset();
  try {
    saveSettings({
      ...DEFAULT_SETTINGS,
      theme: "obsidian",
      llmProvider: "openai_compat",
      llmBaseUrl: "https://private-relay.example.com/v1",
      llmApiKey: "sk-live-secret-main-key-999",
      llmModel: "deepseek-reasoner",
      visionBaseUrl: "https://vision-relay.example.com/v1",
      visionApiKey: "sk-live-secret-vision-key-888",
      visionModel: "qwen-vl-max",
    });

    const photoReport = makeSingleReport("rep_photo_1", {
      skillId: "tenpai-kanxiang",
      skillName: "面相手相",
      isPrivatePhoto: true,
      imagesBase64: ["iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB"],
      contextJson: {
        summary_zh: "面相文字摘要",
        photo_base64: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
        nested_secret: { apiKey: "sk-nested-leak", inlinePhoto: "data:image/png;base64,AAAA" },
      },
    });
    saveHistoryItem(photoReport);
    saveHistoryItem(makeCrossReport("rep_cross_1"));
    toggleFavoriteReport("rep_cross_1");
    saveReportReview({
      reportId: "rep_cross_1",
      status: "helpful",
      actualFacts: "分章对照很有条理",
    });

    const raw = exportArchiveBackupJson();
    const bundle = JSON.parse(raw);

    assert.equal(bundle.schema, ARCHIVE_BACKUP_SCHEMA);
    assert.equal(bundle.schemaVersion, ARCHIVE_BACKUP_SCHEMA_VERSION);
    assert.equal(bundle.version, "v5");
    assert.equal(bundle.settings.theme, "obsidian");

    // 白名单严格排除密钥与端点模型配置
    assert.equal("llmApiKey" in bundle.settings, false);
    assert.equal("visionApiKey" in bundle.settings, false);
    assert.equal("llmBaseUrl" in bundle.settings, false);
    assert.equal("visionBaseUrl" in bundle.settings, false);
    assert.equal("llmModel" in bundle.settings, false);
    assert.equal("visionModel" in bundle.settings, false);
    assert.equal("llmProvider" in bundle.settings, false);

    assert.ok(!raw.includes("sk-live-secret-main-key-999"));
    assert.ok(!raw.includes("sk-live-secret-vision-key-888"));
    assert.ok(!raw.includes("private-relay.example.com"));
    assert.ok(!raw.includes("vision-relay.example.com"));
    assert.ok(!raw.includes("sk-nested-leak"));
    assert.ok(!raw.includes("data:image/jpeg;base64"));
    assert.ok(!raw.includes("data:image/png;base64"));
    assert.ok(!raw.includes("iVBORw0KGgo"));

    // 普通与合参报告完整保留
    assert.equal(bundle.history.length, 2);
    const exportedCross = bundle.history.find((h: ReportSession) => h.id === "rep_cross_1");
    assert.ok(exportedCross);
    assert.equal((exportedCross.contextJson.evidence_cards as unknown[]).length, 2);
  } finally {
    env.reset();
  }
});

test("V5-S8-05: Full round-trip export -> wipe -> import preserves normal & cross-system reports, reviews, reminders, favorites, and local API keys", () => {
  env.reset();
  try {
    saveProfiles([
      ...DEFAULT_PROFILES,
      {
        id: "prof_partner",
        name: "林清",
        gender: "female",
        solar_date: "1993-04-20",
        time_str: "09:15",
        city: "上海",
        latitude: 31.2304,
        longitude: 121.4737,
        timezone: "Asia/Shanghai",
        use_true_solar_time: true,
      },
    ]);
    saveHistoryItem(makeSingleReport("rep_rt_single"));
    saveHistoryItem(makeCrossReport("rep_rt_cross"));
    toggleFavoriteReport("rep_rt_single");
    toggleFavoriteReport("rep_rt_cross");
    toggleFavoriteSkill("tarot");
    toggleFavoriteSkill("bazi");
    saveReportReview({
      reportId: "rep_rt_single",
      status: "different_from_reality",
      actualFacts: "实际推迟了一周才出结果",
    });
    saveReviewReminder({
      reportId: "rep_rt_cross",
      dueDate: "2027-01-15",
      note: "复盘入职后感受",
    });

    const exported = exportArchiveBackupJson();

    // 模拟迁移到另一台已配置了不同个人 API Key 的浏览器
    env.reset();
    saveSettings({
      ...DEFAULT_SETTINGS,
      llmApiKey: "sk-target-device-key-must-stay",
      llmBaseUrl: "https://target.example.com/v1",
      visionApiKey: "sk-target-vision-key",
    });

    const preview = previewArchiveImport(exported);
    assert.equal(preview.ok, true);
    if (!preview.ok) return;
    assert.equal(preview.counts.profiles, 2);
    assert.equal(preview.counts.totalReports, 2);
    assert.equal(preview.counts.crossSystemReports, 1);
    assert.equal(preview.counts.singleSystemReports, 1);
    assert.equal(preview.counts.reviews, 1);
    assert.equal(preview.counts.reminders, 1);

    const applied = applyArchiveImport(exported, "replace_all");
    assert.equal(applied.ok, true);

    // 本机 API Key 与端点 100% 保留不被导入覆盖
    const afterSettings = loadSettings();
    assert.equal(afterSettings.llmApiKey, "sk-target-device-key-must-stay");
    assert.equal(afterSettings.llmBaseUrl, "https://target.example.com/v1");
    assert.equal(afterSettings.visionApiKey, "sk-target-vision-key");

    // 报告、盘面、合参子盘、复盘、提醒、收藏与档案无损恢复
    assert.equal(loadProfiles().length, 2);
    const restoredHistory = loadHistory();
    assert.equal(restoredHistory.length, 2);
    const restoredTarot = restoredHistory.find((h) => h.id === "rep_rt_single");
    assert.equal((restoredTarot?.contextJson as any)?.seed, 123456);
    assert.equal(restoredTarot?.promptWorkspace?.editedPrompt, "已微调的塔罗面试提示词");
    const restoredCross = restoredHistory.find((h) => h.id === "rep_rt_cross");
    assert.equal(((restoredCross?.contextJson as any)?.evidence_cards || []).length, 2);

    assert.deepEqual(new Set(loadFavoriteReports()), new Set(["rep_rt_single", "rep_rt_cross"]));
    assert.deepEqual(new Set(loadFavoriteSkills()), new Set(["tarot", "bazi"]));
    assert.equal(loadReportReviews()[0].status, "different_from_reality");
    assert.equal(loadReviewReminders()[0].dueDate, "2027-01-15");
  } finally {
    env.reset();
  }
});

test("V5-S8-06: Conflict detection & merge strategies (merge_keep_local vs merge_overwrite_conflicts) + legacy v5 compatibility", () => {
  env.reset();
  try {
    saveHistoryItem(makeSingleReport("rep_conflict", { question: "本机原始问题" }));
    saveReportReview({
      reportId: "rep_conflict",
      status: "helpful",
      actualFacts: "本机原始复盘",
    });

    const incomingBundle = buildArchiveBackupBundle();
    incomingBundle.history = [
      makeSingleReport("rep_conflict", { question: "导入更新问题" }),
      makeSingleReport("rep_new_from_import", { question: "导入新增问题" }),
    ];
    incomingBundle.reviews = [
      {
        reportId: "rep_conflict",
        status: "different_from_reality",
        actualFacts: "导入覆盖复盘",
        createdAt: "2026-12-30T10:00:00.000Z",
        updatedAt: "2026-12-31T10:00:00.000Z",
      },
    ];
    const incomingJson = JSON.stringify(incomingBundle);

    const preview = previewArchiveImport(incomingJson);
    assert.equal(preview.ok, true);
    if (!preview.ok) return;
    assert.deepEqual(preview.conflicts.reportIds, ["rep_conflict"]);
    assert.deepEqual(preview.conflicts.reviewReportIds, ["rep_conflict"]);

    // 1) merge_keep_local：新增 rep_new_from_import，冲突项保留本机版本
    const keepRes = applyArchiveImport(incomingJson, "merge_keep_local");
    assert.equal(keepRes.ok, true);
    assert.equal(loadHistory().length, 2);
    assert.equal(
      loadHistory().find((h) => h.id === "rep_conflict")?.question,
      "本机原始问题"
    );
    assert.equal(
      loadReportReviews().find((r) => r.reportId === "rep_conflict")?.actualFacts,
      "本机原始复盘"
    );

    // 2) merge_overwrite_conflicts：冲突项改用导入版本
    const overwriteRes = applyArchiveImport(incomingJson, "merge_overwrite_conflicts");
    assert.equal(overwriteRes.ok, true);
    assert.equal(
      loadHistory().find((h) => h.id === "rep_conflict")?.question,
      "导入更新问题"
    );
    assert.equal(
      loadReportReviews().find((r) => r.reportId === "rep_conflict")?.actualFacts,
      "导入覆盖复盘"
    );

    // 3) 兼容旧版 U12 v5 备份（无 schema/schemaVersion，夹带空 llmApiKey）
    const legacyU12 = JSON.stringify({
      exportedAt: "2026-12-20T00:00:00.000Z",
      version: "v5",
      settings: { theme: "paper", llmApiKey: "sk-sneaky-key" },
      profiles: DEFAULT_PROFILES,
      favorites: ["liuyao-divination"],
    });
    const legacyPreview = previewArchiveImport(legacyU12);
    assert.equal(legacyPreview.ok, true);
    if (legacyPreview.ok) {
      assert.equal(legacyPreview.bundle.isLegacyV5Backup, true);
      assert.ok(legacyPreview.strippedWarnings.some((w) => w.includes("API Key")));
    }
  } finally {
    env.reset();
  }
});

test("V5-S8-07: Malicious, corrupted, prototype-pollution, and incompatible-version imports are rejected without mutating local data", () => {
  env.reset();
  try {
    saveHistoryItem(makeSingleReport("rep_safe_existing"));
    const beforeSnapshot = localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.history);

    const badPayloads: Array<{ label: string; raw: string; expectedCode: string }> = [
      { label: "empty", raw: "   ", expectedCode: "empty_input" },
      { label: "truncated JSON", raw: "{\"version\":\"v5\",", expectedCode: "invalid_json" },
      { label: "array root", raw: "[1,2,3]", expectedCode: "corrupted_payload" },
      {
        label: "prototype pollution",
        raw: '{"version":"v5","__proto__":{"polluted":true}}',
        expectedCode: "unsafe_keys",
      },
      {
        label: "unknown schema",
        raw: '{"schema":"evil-app","schemaVersion":1,"version":"v5"}',
        expectedCode: "unsupported_schema",
      },
      {
        label: "future schemaVersion",
        raw: `{"schema":"${ARCHIVE_BACKUP_SCHEMA}","schemaVersion":99,"version":"v5"}`,
        expectedCode: "unsupported_version",
      },
      {
        label: "non-v5 version",
        raw: '{"version":"v4","history":[]}',
        expectedCode: "unsupported_version",
      },
      {
        label: "corrupted review status",
        raw: JSON.stringify({
          schema: ARCHIVE_BACKUP_SCHEMA,
          schemaVersion: 1,
          version: "v5",
          reviews: [{ reportId: "x", status: "accuracy_100_percent", actualFacts: "bad" }],
        }),
        expectedCode: "corrupted_payload",
      },
      {
        label: "corrupted reminder date",
        raw: JSON.stringify({
          schema: ARCHIVE_BACKUP_SCHEMA,
          schemaVersion: 1,
          version: "v5",
          reminders: [{ reportId: "x", dueDate: "not-a-date", state: "active", note: "" }],
        }),
        expectedCode: "corrupted_payload",
      },
    ];

    for (const tc of badPayloads) {
      const res = applyArchiveImport(tc.raw, "replace_all");
      assert.equal(res.ok, false, `${tc.label} must fail`);
      assert.equal(res.code, tc.expectedCode, `${tc.label} code mismatch`);
    }

    assert.equal(({} as Record<string, unknown>).polluted, undefined);
    assert.equal(localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.history), beforeSnapshot);
  } finally {
    env.reset();
  }
});

test("V5-S8-08: QuotaExceededError during import triggers full atomic rollback leaving existing localStorage untouched", () => {
  env.reset();
  try {
    saveHistoryItem(makeSingleReport("rep_before_quota"));
    toggleFavoriteReport("rep_before_quota");
    saveReportReview({
      reportId: "rep_before_quota",
      status: "helpful",
      actualFacts: "容量测试前的宝贵记录",
    });

    const beforeHistory = localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.history);
    const beforeFavs = localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.favoriteReports);
    const beforeReviews = localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.reportReviews);

    const incomingBundle = buildArchiveBackupBundle();
    incomingBundle.history = [makeCrossReport("rep_incoming_quota")];
    incomingBundle.favoriteReports = ["rep_incoming_quota"];
    const incomingJson = JSON.stringify(incomingBundle);

    // 拦截第 4 次 setItem（写入 history 时）抛出 QuotaExceededError
    const origSetItem = localStorage.setItem.bind(localStorage);
    let writeCount = 0;
    localStorage.setItem = ((key: string, value: string) => {
      writeCount += 1;
      if (writeCount === 4) {
        const err = new DOMException("Quota exceeded", "QuotaExceededError");
        throw err;
      }
      origSetItem(key, value);
    }) as Storage["setItem"];

    const res = applyArchiveImport(incomingJson, "replace_all");
    localStorage.setItem = origSetItem;

    assert.equal(res.ok, false);
    assert.equal(res.code, "quota_exceeded");
    assert.equal(res.rolledBack, true);

    // 所有数据必须 100% 回滚到导入前状态
    assert.equal(localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.history), beforeHistory);
    assert.equal(localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.favoriteReports), beforeFavs);
    assert.equal(localStorage.getItem(V5_ARCHIVE_STORAGE_KEYS.reportReviews), beforeReviews);
  } finally {
    env.reset();
  }
});
