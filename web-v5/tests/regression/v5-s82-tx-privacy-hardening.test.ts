import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import {
  ARCHIVE_TX_JOURNAL_KEY,
  DEFAULT_PROFILES,
  DEFAULT_SETTINGS,
  V5_ARCHIVE_STORAGE_KEYS,
  deleteHistoryItemSafe,
  deleteReaderAnnotationSafe,
  deleteUserPromptTemplateSafe,
  loadActiveProfileId,
  loadFavoriteReports,
  loadHistory,
  loadModuleDirections,
  loadProfiles,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadReaderProgress,
  loadReportReviews,
  loadReviewReminders,
  loadSettings,
  loadUserPromptTemplates,
  patchSettings,
  patchSettingsSafe,
  saveActiveProfileId,
  saveHistoryItem,
  saveModuleDirections,
  saveProfiles,
  saveReaderAnnotationSafe,
  saveReaderProgress,
  saveReportReview,
  saveReviewReminder,
  saveSettings,
  saveUserPromptTemplateSafe,
  toggleFavoriteReport,
  toggleReaderBookmark,
} from "../../src/storage";
import {
  ARCHIVE_BACKUP_SCHEMA,
  ARCHIVE_BACKUP_SCHEMA_VERSION,
  applyArchiveImport,
  exportArchiveBackupJson,
  getPendingArchiveTransactionState,
  hasBlockingArchiveTransaction,
  hasPendingArchiveRecoveryJournal,
  previewArchiveImport,
  recoverArchiveFromTransactionJournal,
} from "../../src/services/archivePrivacyService";
import type { ReportSession } from "../../src/types";

const env = installOfflineTestEnv(path.resolve(process.cwd(), "public"));

function makeReport(id: string, overrides: Partial<ReportSession> = {}): ReportSession {
  return {
    id,
    createdAt: "2026-12-30T10:00:00.000Z",
    skillId: "tarot",
    skillName: "塔罗牌",
    tone: "balanced",
    question: `问题-${id}`,
    contextJson: {
      seed: 1000,
      cards: [{ position: "现状", name_zh: "星星", reversed: false }],
      summary_zh: `摘要-${id}`,
    },
    readingMarkdown: "",
    aiInterpreted: false,
    imagesBase64: [],
    history: [],
    ...overrides,
  };
}

function captureArchiveSnapshot(): Map<string, string | null> {
  const snap = new Map<string, string | null>();
  for (const k of Object.values(V5_ARCHIVE_STORAGE_KEYS)) {
    snap.set(k, localStorage.getItem(k));
  }
  return snap;
}

function assertSnapshotEquals(expected: Map<string, string | null>, label: string): void {
  for (const [k, v] of expected.entries()) {
    assert.equal(localStorage.getItem(k), v, `${label}: key ${k} mismatch`);
  }
}

function seedBaselineArchive(): void {
  saveSettings({ ...DEFAULT_SETTINGS, theme: "paper", llmApiKey: "sk-s82-stay-safe" });
  saveProfiles(DEFAULT_PROFILES);
  saveHistoryItem(makeReport("rep_orig_s82", { question: "原始报告A" }));
  toggleFavoriteReport("rep_orig_s82");
  saveReportReview({
    reportId: "rep_orig_s82",
    status: "helpful",
    actualFacts: "原始复盘事实",
  });
  saveReviewReminder({
    reportId: "rep_orig_s82",
    dueDate: "2027-05-01",
    note: "原始提醒",
  });
}

function makeIncomingBackup(reportId: string, question: string): string {
  return JSON.stringify({
    schema: ARCHIVE_BACKUP_SCHEMA,
    schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
    version: "v5",
    exportedAt: "2026-12-31T00:00:00.000Z",
    settings: { theme: "obsidian" },
    profiles: [
      ...DEFAULT_PROFILES,
      {
        id: `prof_${reportId}`,
        name: "导入档案",
        gender: "female",
        solar_date: "1994-03-15",
        time_str: "09:30",
        city: "上海",
        latitude: 31.23,
        longitude: 121.47,
        timezone: "Asia/Shanghai",
      },
    ],
    history: [makeReport(reportId, { question })],
    favoriteReports: [reportId],
    reviews: [
      {
        reportId,
        status: "partially_matched",
        actualFacts: `导入复盘-${reportId}`,
        createdAt: "2026-12-31T00:00:00.000Z",
        updatedAt: "2026-12-31T00:00:00.000Z",
      },
    ],
    reminders: [
      {
        reportId,
        dueDate: "2027-06-01",
        note: `导入提醒-${reportId}`,
        state: "active",
        createdAt: "2026-12-31T00:00:00.000Z",
        updatedAt: "2026-12-31T00:00:00.000Z",
      },
    ],
  });
}

test("V5-S82-01 (CE1): Import failing from 6th setItem blocks second import and all subsequent writes until recovered, never overwriting the unique journal", () => {
  env.reset();
  try {
    seedBaselineArchive();
    const beforeSnap = captureArchiveSnapshot();
    const incoming1 = makeIncomingBackup("rep_imp_first", "第一次导入问题");
    const incoming2 = makeIncomingBackup("rep_imp_second", "第二次导入问题");

    const origSetItem = localStorage.setItem.bind(localStorage);
    let count = 0;
    localStorage.setItem = (k: string, v: string) => {
      count += 1;
      if (count >= 6) {
        throw new DOMException("Persistent quota failure from 6th setItem", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };

    let firstRes: ReturnType<typeof applyArchiveImport>;
    try {
      firstRes = applyArchiveImport(incoming1, "replace_all");
    } finally {
      localStorage.setItem = origSetItem;
    }

    assert.equal(firstRes.ok, false);
    assert.equal(firstRes.rolledBack, false);
    assert.equal(firstRes.rollbackFailed, true);
    assert.equal(firstRes.recoveryJournalPersisted, true);
    assert.equal(hasBlockingArchiveTransaction(), true);

    const journalRawAfterFirstFail = localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY);
    assert.ok(journalRawAfterFirstFail);

    // 1) 未恢复前直接二次导入：必须被拒绝，且唯一日志字节级不变！
    const secondRes = applyArchiveImport(incoming2, "replace_all");
    assert.equal(secondRes.ok, false);
    assert.equal(secondRes.code, "pending_transaction_recovery");
    assert.equal(localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY), journalRawAfterFirstFail);

    // 2) 未恢复前的日常写入也必须被事务屏障阻止，防止后续写入被旧快照回退
    assert.equal(saveHistoryItem(makeReport("rep_blocked_write")).code, "pending_transaction_recovery");
    assert.equal(toggleFavoriteReport("rep_orig_s82").code, "pending_transaction_recovery");
    assert.equal(
      saveReportReview({ reportId: "rep_orig_s82", status: "helpful", actualFacts: "x" }).code,
      "pending_transaction_recovery"
    );
    assert.equal(
      saveReviewReminder({ reportId: "rep_orig_s82", dueDate: "2027-07-01" }).code,
      "pending_transaction_recovery"
    );
    assert.equal(deleteHistoryItemSafe("rep_orig_s82").code, "pending_transaction_recovery");
    assert.equal(localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY), journalRawAfterFirstFail);

    // 3) 执行恢复：100% 还原第一次导入前的完整快照
    const rec = recoverArchiveFromTransactionJournal();
    assert.equal(rec.ok, true);
    assert.equal(rec.recovered, true);
    assert.equal(rec.action, "recovered");
    assert.equal(hasPendingArchiveRecoveryJournal(), false);
    assertSnapshotEquals(beforeSnap, "after CE1 recovery");

    // 4) 恢复完成后，再次导入正常成功
    const retryRes = applyArchiveImport(incoming2, "replace_all");
    assert.equal(retryRes.ok, true);
    assert.equal(loadHistory()[0].id, "rep_imp_second");
    assert.equal(loadSettings().llmApiKey, "sk-s82-stay-safe");
  } finally {
    env.reset();
  }
});

test("V5-S82-02 (CE2): Committed journal whose removeItem cleanup fails NEVER rolls back new reports on restart or repeated recovery", () => {
  env.reset();
  try {
    seedBaselineArchive();
    const incoming = makeIncomingBackup("rep_committed_new", "已提交新报告");

    const origRemoveItem = localStorage.removeItem.bind(localStorage);
    localStorage.removeItem = (k: string) => {
      if (k === ARCHIVE_TX_JOURNAL_KEY) {
        throw new DOMException("Cleanup removeItem blocked", "SecurityError");
      }
      return origRemoveItem(k);
    };

    let impRes: ReturnType<typeof applyArchiveImport>;
    try {
      impRes = applyArchiveImport(incoming, "replace_all");

      // 导入成功提交，仅日志清理失败
      assert.equal(impRes.ok, true);
      assert.equal(impRes.cleanupFailed, true);
      assert.ok(impRes.warning);
      assert.equal(loadHistory()[0].id, "rep_committed_new");

      // 磁盘上日志状态必须为 committed，不阻塞写入，不要求回滚
      const pending = getPendingArchiveTransactionState();
      assert.equal(pending.exists, true);
      assert.equal(pending.needsCleanupOnly, true);
      assert.equal(pending.needsRollback, false);
      assert.equal(pending.journal?.state, "committed");
      assert.equal(hasBlockingArchiveTransaction(), false);

      // 模拟异常重启（removeItem 依然失败）：绝不回滚到旧报告 rep_orig_s82！
      const restartRec1 = recoverArchiveFromTransactionJournal();
      assert.equal(restartRec1.ok, false);
      assert.equal(restartRec1.recovered, false);
      assert.equal(restartRec1.cleanupFailed, true);
      assert.equal(restartRec1.action, "cleanup_failed");
      assert.equal(loadHistory()[0].id, "rep_committed_new");
      assert.equal(loadHistory().some((h) => h.id === "rep_orig_s82"), false);
    } finally {
      localStorage.removeItem = origRemoveItem;
    }

    // 恢复 removeItem 权限后重启 / 重复恢复：仅清理日志，新数据保持完好且幂等
    const restartRec2 = recoverArchiveFromTransactionJournal();
    assert.equal(restartRec2.ok, true);
    assert.equal(restartRec2.recovered, false);
    assert.equal(restartRec2.cleanedCommittedJournal, true);
    assert.equal(restartRec2.action, "cleaned_committed");
    assert.equal(hasPendingArchiveRecoveryJournal(), false);
    assert.equal(loadHistory()[0].id, "rep_committed_new");

    const restartRec3 = recoverArchiveFromTransactionJournal();
    assert.equal(restartRec3.ok, true);
    assert.equal(restartRec3.recovered, false);
    assert.equal(restartRec3.action, "none");
    assert.equal(loadHistory()[0].id, "rep_committed_new");
  } finally {
    env.reset();
  }
});

test("V5-S82-03 (CE3): Cascading delete shares durable WAL; persistent failure from 2nd/3rd setItem prevents stale reminder cross-contamination on same-ID reuse", () => {
  env.reset();
  try {
    seedBaselineArchive();
    const beforeSnap = captureArchiveSnapshot();

    const origSetItem = localStorage.setItem.bind(localStorage);

    // 场景 A：第 3 次 setItem 起持续失败（第1次=preparing日志，第2次=history已删掉，第3次=favoriteReports失败且回滚也失败）
    let calls = 0;
    localStorage.setItem = (k: string, v: string) => {
      calls += 1;
      if (calls >= 3) {
        throw new DOMException("Persistent failure during cascading delete", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };

    let delRes: ReturnType<typeof deleteHistoryItemSafe>;
    try {
      delRes = deleteHistoryItemSafe("rep_orig_s82");
    } finally {
      localStorage.setItem = origSetItem;
    }

    assert.equal(delRes.ok, false);
    assert.equal(delRes.rolledBack, false);
    assert.equal(delRes.rollbackFailed, true);
    assert.equal(delRes.recoveryJournalPersisted, true);
    const pending = getPendingArchiveTransactionState();
    assert.equal(pending.needsRollback, true);
    assert.equal(pending.journal?.operation, "delete_report");

    // 未恢复前复用同一 ID 保存新报告：必须被事务屏障拒绝，绝不允许串用残留旧提醒/旧复盘！
    const reuseBlocked = saveHistoryItem(
      makeReport("rep_orig_s82", { question: "未恢复前企图复用ID的新占卜" })
    );
    assert.equal(reuseBlocked.ok, false);
    assert.equal(reuseBlocked.code, "pending_transaction_recovery");

    // 恢复事务日志：四项键值 100% 原子还原到删除前状态
    const rec = recoverArchiveFromTransactionJournal();
    assert.equal(rec.ok, true);
    assert.equal(rec.recovered, true);
    assert.equal(rec.operation, "delete_report");
    assertSnapshotEquals(beforeSnap, "after delete WAL recovery");

    // 恢复后正常执行级联删除，再复用同一 ID：绝无任何旧提醒、旧复盘或旧收藏残留
    const delOk = deleteHistoryItemSafe("rep_orig_s82");
    assert.equal(delOk.ok, true);
    assert.equal(loadHistory().length, 0);
    assert.equal(loadFavoriteReports().length, 0);
    assert.equal(loadReportReviews().length, 0);
    assert.equal(loadReviewReminders().length, 0);

    const reuseOk = saveHistoryItem(
      makeReport("rep_orig_s82", { question: "彻底删除后复用ID的新占卜" })
    );
    assert.equal(reuseOk.ok, true);
    assert.equal(loadHistory()[0].question, "彻底删除后复用ID的新占卜");
    assert.equal(loadFavoriteReports().includes("rep_orig_s82"), false);
    assert.equal(loadReportReviews().some((r) => r.reportId === "rep_orig_s82"), false);
    assert.equal(loadReviewReminders().some((r) => r.reportId === "rep_orig_s82"), false);
  } finally {
    env.reset();
  }
});

test("V5-S82-04: Exhaustive step-by-step fault injection across every write step of import & cascading delete (transient + persistent) + legacy V1 journal compatibility", () => {
  // 1) 逐个写入步骤故障注入：导入（1..14，含 preparing 日志、12 个业务键、committed 标记）
  for (const mode of ["transient", "persistent"] as const) {
    for (let failAt = 1; failAt <= 14; failAt++) {
      env.reset();
      seedBaselineArchive();
      const beforeSnap = captureArchiveSnapshot();
      const incoming = makeIncomingBackup(`rep_step_${mode}_${failAt}`, `步骤${failAt}`);

      const origSetItem = localStorage.setItem.bind(localStorage);
      const origRemoveItem = localStorage.removeItem.bind(localStorage);
      let writeIdx = 0;
      localStorage.setItem = (k: string, v: string) => {
        writeIdx += 1;
        if ((mode === "transient" && writeIdx === failAt) || (mode === "persistent" && writeIdx >= failAt)) {
          throw new DOMException(`Injected ${mode} fail at step ${failAt}`, "QuotaExceededError");
        }
        return origSetItem(k, v);
      };
      // 在第 14 步（committed 标记）测试若同时 removeItem 也失败时，绝不能假报成功
      if (failAt === 14 && mode === "persistent") {
        localStorage.removeItem = () => {
          throw new DOMException("Injected removeItem fail at commit", "SecurityError");
        };
      }

      let res: ReturnType<typeof applyArchiveImport>;
      try {
        res = applyArchiveImport(incoming, "replace_all");
      } finally {
        localStorage.setItem = origSetItem;
        localStorage.removeItem = origRemoveItem;
      }

      if (res.ok) {
        // 若返回 ok:true，必须所有新数据已提交且不存在未提交的 preparing/recovering 日志
        assert.equal(loadHistory()[0].id, `rep_step_${mode}_${failAt}`);
        assert.equal(hasBlockingArchiveTransaction(), false);
      } else if (res.rolledBack) {
        assert.equal(res.rollbackFailed, false);
        assertSnapshotEquals(beforeSnap, `import ${mode} step ${failAt} immediate rollback`);
      } else {
        assert.equal(res.rollbackFailed, true);
        assert.equal(res.recoveryJournalPersisted, true);
        const rec = recoverArchiveFromTransactionJournal();
        assert.equal(rec.ok, true);
        assert.equal(rec.recovered, true);
        assertSnapshotEquals(beforeSnap, `import ${mode} step ${failAt} WAL recovery`);
      }
    }
  }

  // 2) 逐个写入步骤故障注入：级联删除（1..6，含 preparing 日志、4 个业务键、committed 标记）
  for (const mode of ["transient", "persistent"] as const) {
    for (let failAt = 1; failAt <= 6; failAt++) {
      env.reset();
      seedBaselineArchive();
      const beforeSnap = captureArchiveSnapshot();

      const origSetItem = localStorage.setItem.bind(localStorage);
      const origRemoveItem = localStorage.removeItem.bind(localStorage);
      let writeIdx = 0;
      localStorage.setItem = (k: string, v: string) => {
        writeIdx += 1;
        if ((mode === "transient" && writeIdx === failAt) || (mode === "persistent" && writeIdx >= failAt)) {
          throw new DOMException(`Injected delete ${mode} fail at step ${failAt}`, "QuotaExceededError");
        }
        return origSetItem(k, v);
      };
      if (failAt === 6 && mode === "persistent") {
        localStorage.removeItem = () => {
          throw new DOMException("Injected removeItem fail at delete commit", "SecurityError");
        };
      }

      let res: ReturnType<typeof deleteHistoryItemSafe>;
      try {
        res = deleteHistoryItemSafe("rep_orig_s82");
      } finally {
        localStorage.setItem = origSetItem;
        localStorage.removeItem = origRemoveItem;
      }

      if (res.ok) {
        assert.equal(loadHistory().length, 0);
        assert.equal(loadFavoriteReports().length, 0);
        assert.equal(loadReportReviews().length, 0);
        assert.equal(loadReviewReminders().length, 0);
        assert.equal(hasBlockingArchiveTransaction(), false);
      } else if (res.rolledBack) {
        assertSnapshotEquals(beforeSnap, `delete ${mode} step ${failAt} immediate rollback`);
      } else {
        assert.equal(res.rollbackFailed, true);
        assert.equal(res.recoveryJournalPersisted, true);
        const rec = recoverArchiveFromTransactionJournal();
        assert.equal(rec.ok, true);
        assert.equal(rec.recovered, true);
        assertSnapshotEquals(beforeSnap, `delete ${mode} step ${failAt} WAL recovery`);
      }
    }
  }

  // 3) 兼容 S8.1 旧版 V1 日志（无 state/operation 字段）
  env.reset();
  try {
    seedBaselineArchive();
    const beforeSnap = captureArchiveSnapshot();
    const v1Journal = {
      version: 1,
      createdAt: "2026-12-30T12:00:00.000Z",
      snapshot: Object.fromEntries(beforeSnap.entries()),
    };
    localStorage.setItem(ARCHIVE_TX_JOURNAL_KEY, JSON.stringify(v1Journal));
    // 模拟部分键值被旧失败事务污染
    localStorage.setItem(V5_ARCHIVE_STORAGE_KEYS.history, JSON.stringify([makeReport("rep_dirty")]));

    assert.equal(hasBlockingArchiveTransaction(), true);
    const blocked = applyArchiveImport(makeIncomingBackup("rep_new", "新"), "replace_all");
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, "pending_transaction_recovery");

    const rec = recoverArchiveFromTransactionJournal();
    assert.equal(rec.ok, true);
    assert.equal(rec.recovered, true);
    assertSnapshotEquals(beforeSnap, "legacy V1 journal recovery");
  } finally {
    env.reset();
  }
});

test("V5-S82-05 (CE4): Normalized privacy filter strips openaiApiKey, clientSecret, idToken, facePhotoBase64 across deep nested objects/arrays/casings/aliases while preserving all legitimate chart fields", () => {
  env.reset();
  try {
    const malicious = JSON.stringify({
      schema: ARCHIVE_BACKUP_SCHEMA,
      schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
      version: "v5",
      exportedAt: "2026-12-31T00:00:00.000Z",
      history: [
        makeReport("rep_ce4_privacy", {
          skillId: "cross-system",
          skillName: "多术数合参（八字 + 塔罗 + 面相）",
          features: [
            {
              label: "印堂",
              anchor_xy: [0.5, 0.2],
              image_index: 0,
              detail: "印堂明亮",
              openaiApiKey: "sk-feat-openai-leak",
              facePhotoBase64: "data:image/jpeg;base64,/9j/4AAQ",
            } as any,
          ],
          contextJson: {
            // CE4 明确反例键（顶层 + 多种大小写与别名）
            openaiApiKey: "sk-openai-top-leak",
            clientSecret: "sec-client-top-leak",
            idToken: "eyJhbGciOiJSUzI1NiJ9.idtoken.leak",
            facePhotoBase64: "iVBORw0KGgoAAAANSUhEUgAAAAE=",
            OPENAI_API_KEY: "sk-upper-openai-leak",
            "client-secret": "sec-kebab-leak",
            id_token: "tok-snake-leak",
            "face-photo-base64": "AAAA_KEBAB_PHOTO_LEAK",
            deepseekKey: "sk-deepseek-alias-leak",
            geminiApiKey: "AIzaSy-gemini-leak",
            refreshToken: "rt-refresh-leak",
            sessionCookie: "sid=cookie-leak",
            proxyUrl: "https://private-proxy.internal/v1",
            userPassword: "pw-secret-leak",
            palmImageDataUrl: "data:image/png;base64,PALMLEAK",
            // 合法顶层字段（含 key/image 等词根，绝不能误删！）
            summary_zh: "甲木日主配星星正位",
            key_points: ["日主甲木", "印堂明亮"],
            personScopeKey: "self:default-self",
            image_index: 0,
            cards: [
              { id: "cups-12", name_zh: "圣杯骑士", image_url: "./tarot/cups-12.webp" },
              { id: "bad-url", name_zh: "恶意链接", image_url: "https://private.example/face.jpg" },
            ],
            // 深层嵌套数组与对象
            evidence_cards: [
              {
                sub_card_id: "sub_0_bazi",
                system_id: "bazi",
                system_name: "八字命理",
                sub_context: {
                  day_master: "甲",
                  da_yun: [{ start_year: 2021, end_year: 2030, gan_zhi: "戊辰", clientSecret: "nested-arr-secret" }],
                  nested: [
                    [
                      {
                        openaiApiKey: "sk-deep-2d-array-leak",
                        idToken: "tok-deep-2d-array-leak",
                        facePhotoBase64: "DEEP_FACE_PHOTO_LEAK",
                        palace_key: "命宫",
                        key_factors: ["用神为火", "正常保留"],
                        embeddedNoteText: "说明文字 data:image/webp;base64,UklGRh4AAABXRUJQ 结束",
                      },
                    ],
                  ],
                },
              },
            ],
          },
        }),
      ],
    });

    const preview = previewArchiveImport(malicious);
    assert.equal(preview.ok, true);
    if (!preview.ok) return;
    assert.ok(preview.strippedWarnings.some((w) => w.includes("API Key")));
    assert.ok(preview.strippedWarnings.some((w) => w.includes("图像/Base64")));

    const applied = applyArchiveImport(malicious, "replace_all");
    assert.equal(applied.ok, true);

    const reExported = exportArchiveBackupJson();
    const leakedTokens = [
      "sk-feat-openai-leak",
      "sk-openai-top-leak",
      "sec-client-top-leak",
      "eyJhbGciOiJSUzI1NiJ9.idtoken.leak",
      "iVBORw0KGgoAAAANSUhEUgAAAAE=",
      "sk-upper-openai-leak",
      "sec-kebab-leak",
      "tok-snake-leak",
      "AAAA_KEBAB_PHOTO_LEAK",
      "sk-deepseek-alias-leak",
      "AIzaSy-gemini-leak",
      "rt-refresh-leak",
      "sid=cookie-leak",
      "private-proxy.internal",
      "pw-secret-leak",
      "PALMLEAK",
      "nested-arr-secret",
      "sk-deep-2d-array-leak",
      "tok-deep-2d-array-leak",
      "DEEP_FACE_PHOTO_LEAK",
      "data:image/",
    ];
    for (const leaked of leakedTokens) {
      assert.equal(reExported.includes(leaked), false, `Must NOT leak: ${leaked}`);
    }

    // 验证所有合法盘面字段完整保留
    const stored = loadHistory().find((h) => h.id === "rep_ce4_privacy");
    assert.ok(stored);
    assert.equal(stored.features?.[0].image_index, 0);
    assert.equal(stored.contextJson.summary_zh, "甲木日主配星星正位");
    assert.deepEqual(stored.contextJson.key_points, ["日主甲木", "印堂明亮"]);
    assert.equal(stored.contextJson.personScopeKey, "self:default-self");
    assert.equal(stored.contextJson.image_index, 0);
    const tarotCards = stored.contextJson.cards as any[];
    assert.equal(tarotCards[0].image_url, "./tarot/cups-12.webp");
    assert.equal("image_url" in tarotCards[1], false);
    assert.equal(reExported.includes("private.example/face.jpg"), false);
    const cards = stored.contextJson.evidence_cards as any[];
    assert.equal(cards[0].sub_context.day_master, "甲");
    assert.equal(cards[0].sub_context.da_yun[0].gan_zhi, "戊辰");
    assert.equal("clientSecret" in cards[0].sub_context.da_yun[0], false);
    const deepObj = cards[0].sub_context.nested[0][0];
    assert.equal(deepObj.palace_key, "命宫");
    assert.deepEqual(deepObj.key_factors, ["用神为火", "正常保留"]);
    assert.equal(deepObj.embeddedNoteText, "说明文字  结束");
  } finally {
    env.reset();
  }
});

test("V5-S82-06 (Revision CE1): After 6th-setItem import failure & restored write permission without journal recovery, ALL snapshot write entrypoints (settings, profiles, activeProfile, templates, directions, progress, bookmarks, annotations) are blocked so recovery never silently overwrites new values", () => {
  env.reset();
  try {
    seedBaselineArchive();
    saveActiveProfileId("default-self");
    saveModuleDirections("bazi", ["原方向"]);
    saveUserPromptTemplateSafe({
      id: "tpl_orig",
      name: "原模板",
      stance: "objective",
      expression: "plain",
      depth: "standard",
      citationMode: "moderate",
      createdAt: "2026-12-30T00:00:00.000Z",
    });
    saveReaderProgress({
      bookId: "zipingzhenquan",
      chapterIdx: 0,
      pageIdx: 0,
      updatedAt: "2026-12-30T00:00:00.000Z",
    });
    toggleReaderBookmark({
      id: "bm_orig",
      bookId: "zipingzhenquan",
      bookTitle: "子平真诠",
      chapterIdx: 0,
      chapterTitle: "卷一",
      pageIdx: 0,
      snippet: "原文",
      createdAt: "2026-12-30T00:00:00.000Z",
    });
    saveReaderAnnotationSafe({
      id: "ann_orig",
      bookId: "zipingzhenquan",
      bookTitle: "子平真诠",
      chapterIdx: 0,
      chapterTitle: "卷一",
      quote: "原句",
      note: "原批注",
      createdAt: "2026-12-30T00:00:00.000Z",
    });

    const beforeSnap = captureArchiveSnapshot();
    const incoming = makeIncomingBackup("rep_imp_ce1_all_keys", "导入测试");

    const origSetItem = localStorage.setItem.bind(localStorage);
    let count = 0;
    localStorage.setItem = (k: string, v: string) => {
      count += 1;
      if (count >= 6) {
        throw new DOMException("Persistent quota failure from 6th setItem", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };

    let impRes: ReturnType<typeof applyArchiveImport>;
    try {
      impRes = applyArchiveImport(incoming, "replace_all");
    } finally {
      // 恢复存储写权限，但不恢复日志
      localStorage.setItem = origSetItem;
    }

    assert.equal(impRes.ok, false);
    assert.equal(impRes.rollbackFailed, true);
    assert.equal(impRes.recoveryJournalPersisted, true);
    assert.equal(hasBlockingArchiveTransaction(), true);

    // 尝试通过全部快照关联写入口写入新值：均必须被阻塞，绝不返回成功
    const setRes = saveSettings({ ...DEFAULT_SETTINGS, llmApiKey: "sk-new-key-must-be-blocked" });
    assert.equal(setRes.ok, false);
    assert.equal(setRes.code, "pending_transaction_recovery");

    const patchSafeRes = patchSettingsSafe({ theme: "obsidian", llmApiKey: "sk-patch-blocked" });
    assert.equal(patchSafeRes.ok, false);
    assert.equal(patchSafeRes.code, "pending_transaction_recovery");
    const patchLegacyRes = patchSettings({ theme: "obsidian" });
    assert.notEqual(patchLegacyRes.llmApiKey, "sk-patch-blocked");

    const newProfile = {
      ...DEFAULT_PROFILES[0],
      id: "prof_new_blocked",
      name: "新资料必须阻断",
    };
    const profRes = saveProfiles([...DEFAULT_PROFILES, newProfile]);
    assert.equal(profRes.ok, false);
    assert.equal(profRes.code, "pending_transaction_recovery");

    const activeRes = saveActiveProfileId("prof_new_blocked");
    assert.equal(activeRes.ok, false);
    assert.equal(activeRes.code, "pending_transaction_recovery");

    const dirRes = saveModuleDirections("bazi", ["新方向被阻断"]);
    assert.equal(dirRes.ok, false);
    assert.equal(dirRes.code, "pending_transaction_recovery");

    const tplSaveRes = saveUserPromptTemplateSafe({
      id: "tpl_blocked",
      name: "阻断模板",
      stance: "positive",
      expression: "plain",
      depth: "brief",
      citationMode: "none",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
    assert.equal(tplSaveRes.ok, false);
    assert.equal(tplSaveRes.code, "pending_transaction_recovery");

    const tplDelRes = deleteUserPromptTemplateSafe("tpl_orig");
    assert.equal(tplDelRes.ok, false);
    assert.equal(tplDelRes.code, "pending_transaction_recovery");

    const progRes = saveReaderProgress({
      bookId: "zipingzhenquan",
      chapterIdx: 3,
      pageIdx: 9,
      updatedAt: "2026-12-31T00:00:00.000Z",
    });
    assert.equal(progRes.ok, false);
    assert.equal(progRes.code, "pending_transaction_recovery");

    const bmRes = toggleReaderBookmark({
      id: "bm_blocked",
      bookId: "zipingzhenquan",
      bookTitle: "子平真诠",
      chapterIdx: 1,
      chapterTitle: "卷二",
      pageIdx: 1,
      snippet: "新书签",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
    assert.equal(bmRes.ok, false);
    assert.equal(bmRes.code, "pending_transaction_recovery");

    const annSaveRes = saveReaderAnnotationSafe({
      id: "ann_blocked",
      bookId: "zipingzhenquan",
      bookTitle: "子平真诠",
      chapterIdx: 1,
      chapterTitle: "卷二",
      quote: "新句",
      note: "新批注",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
    assert.equal(annSaveRes.ok, false);
    assert.equal(annSaveRes.code, "pending_transaction_recovery");

    const annDelRes = deleteReaderAnnotationSafe("ann_orig");
    assert.equal(annDelRes.ok, false);
    assert.equal(annDelRes.code, "pending_transaction_recovery");

    // 确认新 API Key 与新资料从未被写入
    assert.notEqual(loadSettings().llmApiKey, "sk-new-key-must-be-blocked");
    assert.equal(loadProfiles().some((p) => p.id === "prof_new_blocked"), false);

    // 执行日志恢复：完整还原事务前快照
    const rec = recoverArchiveFromTransactionJournal();
    assert.equal(rec.ok, true);
    assert.equal(rec.recovered, true);
    assertSnapshotEquals(beforeSnap, "after all-write-barrier recovery");

    // 恢复完成后，所有写入口恢复正常可用且持久化不丢失
    assert.equal(saveSettings({ ...DEFAULT_SETTINGS, llmApiKey: "sk-after-recovery-ok" }).ok, true);
    assert.equal(loadSettings().llmApiKey, "sk-after-recovery-ok");
    assert.equal(saveProfiles([...DEFAULT_PROFILES, newProfile]).ok, true);
    assert.equal(saveActiveProfileId("prof_new_blocked").ok, true);
    assert.equal(loadActiveProfileId(loadProfiles()), "prof_new_blocked");
    assert.equal(saveModuleDirections("bazi", ["恢复后新方向"]).ok, true);
    assert.deepEqual(loadModuleDirections("bazi"), ["恢复后新方向"]);
    assert.equal(
      saveUserPromptTemplateSafe({
        id: "tpl_after",
        name: "恢复后模板",
        stance: "positive",
        expression: "plain",
        depth: "brief",
        citationMode: "none",
        createdAt: "2026-12-31T00:00:00.000Z",
      }).ok,
      true
    );
    assert.equal(loadUserPromptTemplates().some((t) => t.id === "tpl_after"), true);
    assert.equal(
      saveReaderProgress({
        bookId: "zipingzhenquan",
        chapterIdx: 2,
        pageIdx: 4,
        updatedAt: "2026-12-31T00:00:00.000Z",
      }).ok,
      true
    );
    assert.equal(loadReaderProgress("zipingzhenquan")?.chapterIdx, 2);
    assert.equal(
      toggleReaderBookmark({
        id: "bm_after",
        bookId: "zipingzhenquan",
        bookTitle: "子平真诠",
        chapterIdx: 1,
        chapterTitle: "卷二",
        pageIdx: 1,
        snippet: "恢复后书签",
        createdAt: "2026-12-31T00:00:00.000Z",
      }).ok,
      true
    );
    assert.equal(loadReaderBookmarks().some((b) => b.id === "bm_after"), true);
    assert.equal(
      saveReaderAnnotationSafe({
        id: "ann_after",
        bookId: "zipingzhenquan",
        bookTitle: "子平真诠",
        chapterIdx: 1,
        chapterTitle: "卷二",
        quote: "恢复后原句",
        note: "恢复后批注",
        createdAt: "2026-12-31T00:00:00.000Z",
      }).ok,
      true
    );
    assert.equal(loadReaderAnnotations().some((a) => a.id === "ann_after"), true);
  } finally {
    env.reset();
  }
});

test("V5-S82-07 (Revision CE2): Cascading delete failing from 2nd setItem preserves old event without journal; direct saveHistoryItem with same ID & different event is blocked to prevent inheriting old reminder, while legitimate edits and AI retries succeed", () => {
  env.reset();
  try {
    seedBaselineArchive();
    const origReport = loadHistory().find((h) => h.id === "rep_orig_s82")!;
    assert.ok(origReport);

    // 模拟级联删除第 2 次 setItem 起失败（第1次写 preparing 日志成功，第2次写 history 失败 -> 立即回滚并清除日志）
    const origSetItem = localStorage.setItem.bind(localStorage);
    let calls = 0;
    localStorage.setItem = (k: string, v: string) => {
      calls += 1;
      if (calls >= 2) {
        throw new DOMException("Fail from 2nd setItem in cascading delete", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };

    let delRes: ReturnType<typeof deleteHistoryItemSafe>;
    try {
      delRes = deleteHistoryItemSafe("rep_orig_s82");
    } finally {
      localStorage.setItem = origSetItem;
    }

    assert.equal(delRes.ok, false);
    assert.equal(delRes.rolledBack, true);
    assert.equal(hasPendingArchiveRecoveryJournal(), false);
    assert.equal(loadHistory().some((h) => h.id === "rep_orig_s82"), true);
    assert.equal(loadReviewReminders().some((r) => r.reportId === "rep_orig_s82"), true);

    // 反例 1：同 ID 不同问题 -> 必须拒绝，防止新事件继承旧提醒！
    const diffQuestionRes = saveHistoryItem(
      makeReport("rep_orig_s82", { question: "完全不同的新问题B" })
    );
    assert.equal(diffQuestionRes.ok, false);
    assert.equal(diffQuestionRes.code, "id_conflict");

    // 反例 2：同 ID 不同术数 -> 拒绝
    const diffSkillRes = saveHistoryItem({
      ...origReport,
      skillId: "liuyao",
      skillName: "六爻占卜",
    });
    assert.equal(diffSkillRes.ok, false);
    assert.equal(diffSkillRes.code, "id_conflict");

    // 反例 3：同 ID 不同创建时间 -> 拒绝
    const diffCreatedRes = saveHistoryItem({
      ...origReport,
      createdAt: "2026-12-31T12:00:00.000Z",
    });
    assert.equal(diffCreatedRes.ok, false);
    assert.equal(diffCreatedRes.code, "id_conflict");

    // 反例 4：同 ID 不同盘面 -> 拒绝
    const diffChartRes = saveHistoryItem({
      ...origReport,
      contextJson: { seed: 9999, cards: [{ position: "现状", name_zh: "塔", reversed: true }] },
    });
    assert.equal(diffChartRes.ok, false);
    assert.equal(diffChartRes.code, "id_conflict");

    // 旧报告与旧提醒保持原样未被篡改
    assert.equal(loadHistory()[0].question, "原始报告A");
    assert.equal(loadReviewReminders()[0].note, "原始提醒");

    // 正例：同一份报告的正常编辑（工作台、AI 解读重试、追问对话、流运范围）全部放行成功
    const editWsRes = saveHistoryItem(
      {
        ...origReport,
        promptWorkspace: {
          tone: "balanced",
          ruleMode: "matched",
          tScope: "natal_only",
          includeClassics: true,
          includeSkillQuotes: false,
          question: "在工作台微调补充背景",
          editedPrompt: "自定义编辑后的提示词",
        },
      },
      { onlyIfExists: true }
    );
    assert.equal(editWsRes.ok, true);

    const retryAiRes = saveHistoryItem({
      ...loadHistory()[0],
      tone: "brutal_honest",
      readingMarkdown: "AI 重试后的解读正文",
      aiInterpreted: true,
      lastAiPromptHash: "hash_retry_1",
      lastAiModelLabel: "deepseek-chat",
      history: [
        { role: "user", content: "追问1" },
        { role: "assistant", content: "回答1" },
      ],
      analysisDate: "2026-12-31",
      analysisScope: "single_day",
    });
    assert.equal(retryAiRes.ok, true);
    assert.equal(loadHistory()[0].readingMarkdown, "AI 重试后的解读正文");
    assert.equal(loadHistory()[0].history.length, 2);

    // 正常彻底删除后，复用该 ID 保存新事件不受阻且无旧提醒残留
    const cleanDel = deleteHistoryItemSafe("rep_orig_s82");
    assert.equal(cleanDel.ok, true);
    const cleanReuse = saveHistoryItem(
      makeReport("rep_orig_s82", { question: "彻底删除后的全新问题C" })
    );
    assert.equal(cleanReuse.ok, true);
    assert.equal(loadHistory()[0].question, "彻底删除后的全新问题C");
    assert.equal(loadReviewReminders().length, 0);
  } finally {
    env.reset();
  }
});
