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
  deleteReportReviewSafe,
  exportSanitizedBackupJson,
  loadFavoriteReports,
  loadFavoriteSkills,
  loadHistory,
  loadProfiles,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadReportReviews,
  loadReviewReminders,
  loadSettings,
  loadUserPromptTemplates,
  markReviewReminderCompletedSafe,
  revokeReviewReminderSafe,
  saveHistoryItem,
  saveProfiles,
  saveReaderAnnotation,
  saveReportReview,
  saveReviewReminder,
  saveSettings,
  saveUserPromptTemplate,
  toggleFavoriteReport,
  toggleFavoriteSkill,
  toggleReaderBookmark,
} from "../../src/storage";
import {
  ARCHIVE_BACKUP_SCHEMA,
  ARCHIVE_BACKUP_SCHEMA_VERSION,
  applyArchiveImport,
  buildArchiveBackupBundle,
  exportArchiveBackupJson,
  hasPendingArchiveRecoveryJournal,
  previewArchiveImport,
  recoverArchiveFromTransactionJournal,
} from "../../src/services/archivePrivacyService";
import { isValidIsoCalendarDate } from "../../src/utils/dateTime";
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

function makeCrossReport(id: string): ReportSession {
  return {
    id,
    createdAt: "2026-12-30T12:00:00.000Z",
    skillId: "cross-system",
    skillName: "多术数合参（八字 + 六爻）",
    tone: "balanced",
    question: "换工作长期方向与下周面试",
    contextJson: {
      evidence_cards: [
        {
          sub_card_id: "sub_0_bazi",
          system_id: "bazi",
          system_name: "八字命理",
          chapter_title: "长期职业方向",
          summary_zh: "日主甲木生于寅月",
          sub_context: { bazi: { day_master: "甲" } },
        },
        {
          sub_card_id: "sub_1_liuyao",
          system_id: "liuyao-divination",
          system_name: "六爻占卜",
          chapter_title: "下周面试",
          summary_zh: "天火同人静卦",
          sub_context: { primary_gua: "天火同人", moving_lines: [] },
        },
      ],
    },
    readingMarkdown: "分章结论",
    aiInterpreted: true,
    imagesBase64: [],
    history: [],
  };
}

test("V5-S81-01: Zero silent truncation — 40+ local reports + 41st daily save + import merge + large templates/bookmarks/annotations + quota rejection", () => {
  env.reset();
  try {
    // 1) 连续保存 41 份本地报告，绝不静默丢弃第 1 份
    for (let i = 1; i <= 41; i++) {
      const padded = String(i).padStart(2, "0");
      const res = saveHistoryItem(
        makeReport(`rep_local_${padded}`, {
          createdAt: `2026-12-${String(Math.min(31, (i % 28) + 1)).padStart(2, "0")}T${String(
            i % 24
          ).padStart(2, "0")}:00:00.000Z`,
        })
      );
      assert.equal(res.ok, true);
    }
    assert.equal(loadHistory().length, 41);
    assert.ok(loadHistory().some((h) => h.id === "rep_local_01"));
    assert.ok(loadHistory().some((h) => h.id === "rep_local_41"));

    // 2) 在 41 份本地报告基础上再导入 3 份新报告，应保留全部 44 份
    const incomingBundle = {
      schema: ARCHIVE_BACKUP_SCHEMA,
      schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
      version: "v5",
      exportedAt: "2026-12-31T00:00:00.000Z",
      history: [
        makeReport("rep_imp_1", { createdAt: "2026-12-31T01:00:00.000Z" }),
        makeReport("rep_imp_2", { createdAt: "2026-12-31T02:00:00.000Z" }),
        makeReport("rep_imp_3", { createdAt: "2026-12-31T03:00:00.000Z" }),
      ],
      templates: Array.from({ length: 25 }, (_, i) => ({
        id: `tpl_${i + 1}`,
        name: `模板${i + 1}`,
        stance: "objective",
        expression: "plain",
        depth: "standard",
        citationMode: "moderate",
        createdAt: "2026-12-30T00:00:00.000Z",
      })),
      bookmarks: Array.from({ length: 65 }, (_, i) => ({
        id: `bm_${i + 1}`,
        bookId: "ditiansui",
        bookTitle: "滴天髓",
        chapterIdx: 0,
        chapterTitle: "卷一",
        pageIdx: i,
        snippet: `书签${i + 1}`,
        createdAt: "2026-12-30T00:00:00.000Z",
      })),
      annotations: Array.from({ length: 105 }, (_, i) => ({
        id: `ann_${i + 1}`,
        bookId: "ditiansui",
        bookTitle: "滴天髓",
        chapterIdx: 0,
        chapterTitle: "卷一",
        quote: `引文${i + 1}`,
        note: `批注${i + 1}`,
        createdAt: "2026-12-30T00:00:00.000Z",
      })),
    };
    const imp = applyArchiveImport(JSON.stringify(incomingBundle), "merge_keep_local");
    assert.equal(imp.ok, true);
    assert.equal(loadHistory().length, 44);
    assert.equal(loadUserPromptTemplates().length, 25);
    assert.equal(loadReaderBookmarks().length, 65);
    assert.equal(loadReaderAnnotations().length, 105);

    // 3) 日常继续保存模板/书签/批注也不静默截断
    saveUserPromptTemplate({
      id: "tpl_26",
      name: "模板26",
      stance: "objective",
      expression: "plain",
      depth: "standard",
      citationMode: "moderate",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
    toggleReaderBookmark({
      id: "bm_66",
      bookId: "ditiansui",
      bookTitle: "滴天髓",
      chapterIdx: 0,
      chapterTitle: "卷一",
      pageIdx: 66,
      snippet: "书签66",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
    saveReaderAnnotation({
      id: "ann_106",
      bookId: "ditiansui",
      bookTitle: "滴天髓",
      chapterIdx: 0,
      chapterTitle: "卷一",
      quote: "引文106",
      note: "批注106",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
    assert.equal(loadUserPromptTemplates().length, 26);
    assert.equal(loadReaderBookmarks().length, 66);
    assert.equal(loadReaderAnnotations().length, 106);

    // 4) 配额不足时明确拒绝写入且保留原有全部 44 条记录
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    };
    try {
      const qRes = saveHistoryItem(makeReport("rep_45_blocked"));
      assert.equal(qRes.ok, false);
      assert.equal(qRes.code, "quota_exceeded");
      assert.equal(loadHistory().length, 44);
      assert.ok(!loadHistory().some((h) => h.id === "rep_45_blocked"));
    } finally {
      localStorage.setItem = origSetItem;
    }
  } finally {
    env.reset();
  }
});

test("V5-S81-02: Whole-event conflict isolation (keep_local & overwrite_conflicts), duplicate IDs, orphan refs, delete-and-reuse ID, and normal/cross round-trip", () => {
  env.reset();
  try {
    // 场景 A：同 ID 不同问题/盘面
    // 本机 rep_same：问题A/盘面A，未收藏、无复盘、无提醒
    // 本机 rep_same_2：问题C/盘面C，已收藏、有复盘、有提醒
    saveHistoryItem(
      makeReport("rep_same", {
        question: "本机问题A",
        contextJson: { seed: 111, summary_zh: "本机盘面A" },
      })
    );
    saveHistoryItem(
      makeReport("rep_same_2", {
        question: "本机问题C",
        contextJson: { seed: 333, summary_zh: "本机盘面C" },
      })
    );
    toggleFavoriteReport("rep_same_2");
    saveReportReview({
      reportId: "rep_same_2",
      status: "helpful",
      actualFacts: "本机盘面C复盘",
    });
    saveReviewReminder({
      reportId: "rep_same_2",
      dueDate: "2027-02-01",
      note: "本机盘面C提醒",
    });

    // 导入包：
    // rep_same：问题B/盘面B，已收藏、有复盘、有提醒
    // rep_same_2：问题D/盘面D，未收藏、无复盘、无提醒
    // 额外夹带孤立引用 rep_orphan（不在 incoming.history 中）
    const incomingPayload = JSON.stringify({
      schema: ARCHIVE_BACKUP_SCHEMA,
      schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
      version: "v5",
      exportedAt: "2026-12-31T00:00:00.000Z",
      history: [
        makeReport("rep_same", {
          question: "导入问题B",
          contextJson: { seed: 222, summary_zh: "导入盘面B" },
        }),
        makeReport("rep_same_2", {
          question: "导入问题D",
          contextJson: { seed: 444, summary_zh: "导入盘面D" },
        }),
      ],
      favoriteReports: ["rep_same", "rep_orphan"],
      reviews: [
        {
          reportId: "rep_same",
          status: "different_from_reality",
          actualFacts: "导入盘面B复盘",
          createdAt: "2026-12-31T00:00:00.000Z",
          updatedAt: "2026-12-31T00:00:00.000Z",
        },
        {
          reportId: "rep_orphan",
          status: "helpful",
          actualFacts: "孤立复盘不得串入",
          createdAt: "2026-12-31T00:00:00.000Z",
          updatedAt: "2026-12-31T00:00:00.000Z",
        },
      ],
      reminders: [
        {
          reportId: "rep_same",
          dueDate: "2027-03-01",
          note: "导入盘面B提醒",
          state: "active",
          createdAt: "2026-12-31T00:00:00.000Z",
          updatedAt: "2026-12-31T00:00:00.000Z",
        },
        {
          reportId: "rep_orphan",
          dueDate: "2027-03-02",
          note: "孤立提醒不得串入",
          state: "active",
          createdAt: "2026-12-31T00:00:00.000Z",
          updatedAt: "2026-12-31T00:00:00.000Z",
        },
      ],
    });

    // 1) merge_keep_local：保留本机整份事件，导入的收藏/复盘/提醒严禁串用到本机 rep_same！
    const keepRes = applyArchiveImport(incomingPayload, "merge_keep_local");
    assert.equal(keepRes.ok, true);
    assert.equal(loadHistory().find((h) => h.id === "rep_same")?.question, "本机问题A");
    assert.equal(loadFavoriteReports().includes("rep_same"), false);
    assert.equal(loadReportReviews().some((r) => r.reportId === "rep_same"), false);
    assert.equal(loadReviewReminders().some((r) => r.reportId === "rep_same"), false);
    assert.equal(loadFavoriteReports().includes("rep_same_2"), true);
    assert.equal(
      loadReportReviews().find((r) => r.reportId === "rep_same_2")?.actualFacts,
      "本机盘面C复盘"
    );
    assert.equal(loadFavoriteReports().includes("rep_orphan"), false);
    assert.equal(loadReportReviews().some((r) => r.reportId === "rep_orphan"), false);
    assert.equal(loadReviewReminders().some((r) => r.reportId === "rep_orphan"), false);

    // 2) merge_overwrite_conflicts：导入优先按整份事件覆盖，本机 rep_same_2 的旧收藏/旧复盘/旧提醒严禁残留到新盘面D！
    const overRes = applyArchiveImport(incomingPayload, "merge_overwrite_conflicts");
    assert.equal(overRes.ok, true);
    assert.equal(loadHistory().find((h) => h.id === "rep_same")?.question, "导入问题B");
    assert.equal(loadFavoriteReports().includes("rep_same"), true);
    assert.equal(
      loadReportReviews().find((r) => r.reportId === "rep_same")?.actualFacts,
      "导入盘面B复盘"
    );
    assert.equal(
      loadReviewReminders().find((r) => r.reportId === "rep_same")?.note,
      "导入盘面B提醒"
    );
    assert.equal(loadHistory().find((h) => h.id === "rep_same_2")?.question, "导入问题D");
    assert.equal(loadFavoriteReports().includes("rep_same_2"), false);
    assert.equal(loadReportReviews().some((r) => r.reportId === "rep_same_2"), false);
    assert.equal(loadReviewReminders().some((r) => r.reportId === "rep_same_2"), false);

    // 3) 重复 ID 备份直接拒绝，本机数据不受影响
    const dupRes = previewArchiveImport(
      JSON.stringify({
        schema: ARCHIVE_BACKUP_SCHEMA,
        schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
        version: "v5",
        history: [makeReport("rep_dup"), makeReport("rep_dup")],
      })
    );
    assert.equal(dupRes.ok, false);
    if (!dupRes.ok) assert.equal(dupRes.code, "corrupted_payload");

    // 4) 删除后复用同一 ID：绝不残留旧收藏/复盘/提醒，且带孤立引用的旧备份也不能串用
    const delRes = deleteHistoryItemSafe("rep_same");
    assert.equal(delRes.ok, true);
    saveHistoryItem(makeReport("rep_same", { question: "删除后复用ID的新占卜" }));
    assert.equal(loadFavoriteReports().includes("rep_same"), false);
    assert.equal(loadReportReviews().some((r) => r.reportId === "rep_same"), false);
    assert.equal(loadReviewReminders().some((r) => r.reportId === "rep_same"), false);

    const orphanAttachAttempt = JSON.stringify({
      schema: ARCHIVE_BACKUP_SCHEMA,
      schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
      version: "v5",
      history: [],
      favoriteReports: ["rep_same"],
      reviews: [
        {
          reportId: "rep_same",
          status: "helpful",
          actualFacts: "企图串接到复用ID",
          createdAt: "2026-12-31T00:00:00.000Z",
          updatedAt: "2026-12-31T00:00:00.000Z",
        },
      ],
    });
    const orphanRes = applyArchiveImport(orphanAttachAttempt, "merge_overwrite_conflicts");
    assert.equal(orphanRes.ok, true);
    assert.equal(loadFavoriteReports().includes("rep_same"), false);
    assert.equal(loadReportReviews().some((r) => r.reportId === "rep_same"), false);

    // 5) 正常普通报告 + 合参报告往返保持完整关联
    saveHistoryItem(makeCrossReport("rep_cross_rt"));
    toggleFavoriteReport("rep_cross_rt");
    saveReportReview({
      reportId: "rep_cross_rt",
      status: "partially_matched",
      actualFacts: "合参长期与短期分章核对完毕",
      observedDate: "2024-02-29",
    });
    saveReviewReminder({
      reportId: "rep_cross_rt",
      dueDate: "2028-02-29",
      note: "闰日复盘",
    });
    const exported = exportArchiveBackupJson();
    env.reset();
    const rt = applyArchiveImport(exported, "replace_all");
    assert.equal(rt.ok, true);
    assert.equal(loadHistory().some((h) => h.id === "rep_cross_rt"), true);
    assert.equal(loadFavoriteReports().includes("rep_cross_rt"), true);
    assert.equal(
      loadReportReviews().find((r) => r.reportId === "rep_cross_rt")?.observedDate,
      "2024-02-29"
    );
    assert.equal(
      loadReviewReminders().find((r) => r.reportId === "rep_cross_rt")?.dueDate,
      "2028-02-29"
    );
  } finally {
    env.reset();
  }
});

test("V5-S81-03: Persistent write refusal from 5th setItem onwards — never falsely claims rolledBack, persists WAL journal, and recovers exact pre-import state when writable", () => {
  env.reset();
  try {
    saveSettings({ ...DEFAULT_SETTINGS, theme: "paper", llmApiKey: "sk-stay-safe" });
    saveProfiles(DEFAULT_PROFILES);
    saveHistoryItem(makeReport("rep_orig_1", { question: "导入前原始问题" }));
    toggleFavoriteReport("rep_orig_1");
    saveReportReview({
      reportId: "rep_orig_1",
      status: "helpful",
      actualFacts: "导入前原始复盘",
    });

    // 记录导入前完整字节级快照
    const beforeSnapshot = new Map<string, string | null>();
    for (const k of Object.values(V5_ARCHIVE_STORAGE_KEYS)) {
      beforeSnapshot.set(k, localStorage.getItem(k));
    }

    const incoming = JSON.stringify({
      schema: ARCHIVE_BACKUP_SCHEMA,
      schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
      version: "v5",
      exportedAt: "2026-12-31T00:00:00.000Z",
      settings: { theme: "obsidian" },
      profiles: [
        ...DEFAULT_PROFILES,
        {
          id: "prof_new",
          name: "新档案",
          gender: "female",
          solar_date: "1996-06-06",
          time_str: "10:00",
          city: "上海",
          latitude: 31.23,
          longitude: 121.47,
          timezone: "Asia/Shanghai",
        },
      ],
      history: [makeReport("rep_incoming_1", { question: "导入新问题" })],
      favoriteReports: ["rep_incoming_1"],
    });

    // 模拟第 5 次 setItem 起持续拒绝所有写入（连回滚写入也持续拒绝）
    const origSetItem = localStorage.setItem.bind(localStorage);
    let writeCount = 0;
    localStorage.setItem = (k: string, v: string) => {
      writeCount += 1;
      if (writeCount >= 5) {
        throw new DOMException("Persistent quota exceeded", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };

    let res: ReturnType<typeof applyArchiveImport>;
    try {
      res = applyArchiveImport(incoming, "replace_all");
    } finally {
      localStorage.setItem = origSetItem;
    }

    // 严禁假报已回滚！必须如实报告 rollbackFailed=true 并保留事务恢复日志
    assert.equal(res.ok, false);
    assert.equal(res.rolledBack, false);
    assert.equal(res.rollbackFailed, true);
    assert.equal(res.recoveryJournalPersisted, true);
    assert.ok((res.unrestoredKeys?.length ?? 0) > 0);
    assert.ok(!res.error?.includes("已自动回滚"));
    assert.ok(!res.error?.includes("保持完整未受损"));
    assert.equal(hasPendingArchiveRecoveryJournal(), true);
    assert.ok(localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY));

    // 存储恢复可写后，执行事务日志恢复：逐键 100% 还原导入前快照
    const rec = recoverArchiveFromTransactionJournal();
    assert.equal(rec.ok, true);
    assert.equal(rec.recovered, true);
    assert.equal(hasPendingArchiveRecoveryJournal(), false);
    assert.equal(localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY), null);

    for (const [k, expectedVal] of beforeSnapshot.entries()) {
      assert.equal(localStorage.getItem(k), expectedVal, `key ${k} must match pre-import snapshot`);
    }
    assert.equal(loadSettings().llmApiKey, "sk-stay-safe");
    assert.equal(loadHistory()[0].id, "rep_orig_1");

    // 补充：瞬时写入失败（仅第 5 次抛错，回滚写入可成功）时，立即回滚核验成功且不残留日志
    let transientCalls = 0;
    localStorage.setItem = (k: string, v: string) => {
      transientCalls += 1;
      if (transientCalls === 5) {
        throw new DOMException("Transient quota error", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };
    let transientRes: ReturnType<typeof applyArchiveImport>;
    try {
      transientRes = applyArchiveImport(incoming, "replace_all");
    } finally {
      localStorage.setItem = origSetItem;
    }
    assert.equal(transientRes.ok, false);
    assert.equal(transientRes.rolledBack, true);
    assert.equal(transientRes.rollbackFailed, false);
    assert.equal(hasPendingArchiveRecoveryJournal(), false);
    for (const [k, expectedVal] of beforeSnapshot.entries()) {
      assert.equal(localStorage.getItem(k), expectedVal);
    }
  } finally {
    env.reset();
  }
});

test("V5-S81-04: Storage write failures on cascading delete, favorite, review delete, reminder revoke/complete keep state consistent with storage and report errors", () => {
  env.reset();
  try {
    saveHistoryItem(makeReport("rep_fail_1"));
    toggleFavoriteReport("rep_fail_1");
    saveReportReview({
      reportId: "rep_fail_1",
      status: "helpful",
      actualFacts: "已有复盘",
    });
    saveReviewReminder({
      reportId: "rep_fail_1",
      dueDate: "2027-01-10",
      note: "已有提醒",
    });

    const origSetItem = localStorage.setItem.bind(localStorage);

    // 1) 收藏、取消复盘、撤回/完成提醒全部拒绝写入时，返回 ok:false 且 list 与存储保持一致
    localStorage.setItem = () => {
      throw new DOMException("Write refused", "QuotaExceededError");
    };
    try {
      const favRes = toggleFavoriteReport("rep_fail_1");
      assert.equal(favRes.ok, false);
      assert.deepEqual(favRes.list, ["rep_fail_1"]);
      assert.ok(favRes.error);

      const skillFavRes = toggleFavoriteSkill("bazi");
      assert.equal(skillFavRes.ok, false);
      assert.deepEqual(skillFavRes.list, []);

      const delRevRes = deleteReportReviewSafe("rep_fail_1");
      assert.equal(delRevRes.ok, false);
      assert.equal(delRevRes.list.length, 1);

      const revRemRes = revokeReviewReminderSafe("rep_fail_1");
      assert.equal(revRemRes.ok, false);
      assert.equal(revRemRes.list.length, 1);

      const compRemRes = markReviewReminderCompletedSafe("rep_fail_1");
      assert.equal(compRemRes.ok, false);
      assert.equal(compRemRes.list[0].state, "active");
    } finally {
      localStorage.setItem = origSetItem;
    }

    // 2) 删除级联在第 2 次写入（favoriteReports）失败但回滚可写时，四项键完整回滚保持一致
    let delCalls = 0;
    localStorage.setItem = (k: string, v: string) => {
      delCalls += 1;
      if (delCalls === 2) {
        throw new DOMException("Cascade failure", "QuotaExceededError");
      }
      return origSetItem(k, v);
    };
    try {
      const delRes = deleteHistoryItemSafe("rep_fail_1");
      assert.equal(delRes.ok, false);
      assert.equal(delRes.rolledBack, true);
      assert.equal(delRes.list.length, 1);
      assert.equal(loadHistory().length, 1);
      assert.deepEqual(loadFavoriteReports(), ["rep_fail_1"]);
      assert.equal(loadReportReviews().length, 1);
      assert.equal(loadReviewReminders().length, 1);
    } finally {
      localStorage.setItem = origSetItem;
    }
  } finally {
    env.reset();
  }
});

test("V5-S81-05: Strict nested whitelist on import & export strips secrets/base64 from features, templates, bookmarks, annotations, settings, and contextJson while preserving valid reports", () => {
  env.reset();
  try {
    const maliciousBackup = JSON.stringify({
      schema: ARCHIVE_BACKUP_SCHEMA,
      schemaVersion: ARCHIVE_BACKUP_SCHEMA_VERSION,
      version: "v5",
      exportedAt: "2026-12-31T00:00:00.000Z",
      settings: {
        theme: "obsidian",
        llmApiKey: "sk-settings-leak",
        authorization: "Bearer secret-auth",
      },
      profiles: [
        {
          ...DEFAULT_PROFILES[0],
          solar_date: "2024-02-29",
          apiKey: "sk-profile-leak",
        },
      ],
      history: [
        {
          ...makeReport("rep_nested_1", {
            skillId: "tenpai-kanxiang",
            skillName: "面相手相",
            readingMarkdown: "正常解读 data:image/png;base64,iVBORw0KGgoAAAANS",
            features: [
              {
                label: "印堂",
                anchor_xy: [0.5, 0.25],
                detail: "印堂开阔平滑",
                apiKey: "sk-feature-nested-leak",
                imageBase64: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
              } as any,
            ],
            contextJson: {
              summary_zh: "面相结构摘要",
              sub_context: {
                secret_token: "tok-nested",
                api_key: "sk-ctx-leak",
                photo_base64: "data:image/webp;base64,UklGRh4AAABXRUJQ",
                valid_palace: "命宫",
              },
            },
            promptWorkspace: {
              tone: "balanced",
              ruleMode: "matched",
              tScope: "natal_only",
              includeClassics: true,
              includeSkillQuotes: true,
              question: "看面相重点",
              editedPrompt: "保留合法提示词",
              llmApiKey: "sk-ws-leak",
            } as any,
          }),
          extraSecret: "should-drop",
        },
      ],
      templates: [
        {
          id: "tpl_mal_1",
          name: "客观学术模板",
          stance: "objective",
          expression: "academic",
          depth: "pro",
          citationMode: "strict_cited",
          createdAt: "2026-12-30T00:00:00.000Z",
          llmApiKey: "sk-template-leak-999",
          imageBase64: "data:image/png;base64,BBBB",
        },
      ],
      bookmarks: [
        {
          id: "bm_mal_1",
          bookId: "ditiansui",
          bookTitle: "滴天髓",
          chapterIdx: 1,
          chapterTitle: "通神颂",
          pageIdx: 2,
          snippet: "合法书签摘录",
          createdAt: "2026-12-30T00:00:00.000Z",
          apiKey: "sk-bookmark-leak",
        },
      ],
      annotations: [
        {
          id: "ann_mal_1",
          bookId: "ditiansui",
          bookTitle: "滴天髓",
          chapterIdx: 1,
          chapterTitle: "通神颂",
          quote: "天道",
          note: "合法批注",
          createdAt: "2026-12-30T00:00:00.000Z",
          visionApiKey: "sk-annotation-leak",
          imageBase64: "data:image/png;base64,CCCC",
        },
      ],
      moduleDirections: {
        bazi: ["事业格局"],
        llmApiKey: ["sk-dir-leak"],
      },
    });

    const prev = previewArchiveImport(maliciousBackup);
    assert.equal(prev.ok, true);
    if (!prev.ok) return;
    assert.ok(prev.strippedWarnings.some((w) => w.includes("API Key")));
    assert.ok(prev.strippedWarnings.some((w) => w.includes("图像/Base64")));

    const applied = applyArchiveImport(maliciousBackup, "replace_all");
    assert.equal(applied.ok, true);

    const reExported = exportArchiveBackupJson();
    const legacyExported = exportSanitizedBackupJson();
    for (const raw of [reExported, legacyExported]) {
      assert.ok(!raw.includes("sk-settings-leak"));
      assert.ok(!raw.includes("Bearer secret-auth"));
      assert.ok(!raw.includes("sk-profile-leak"));
      assert.ok(!raw.includes("sk-feature-nested-leak"));
      assert.ok(!raw.includes("sk-ctx-leak"));
      assert.ok(!raw.includes("sk-ws-leak"));
      assert.ok(!raw.includes("sk-template-leak-999"));
      assert.ok(!raw.includes("sk-bookmark-leak"));
      assert.ok(!raw.includes("sk-annotation-leak"));
      assert.ok(!raw.includes("sk-dir-leak"));
      assert.ok(!raw.includes("data:image/"));
    }

    // 合法业务内容完整保留，不被误伤
    const rep = loadHistory().find((h) => h.id === "rep_nested_1");
    assert.ok(rep);
    assert.equal(rep.features?.length, 1);
    assert.equal(rep.features?.[0].label, "印堂");
    assert.equal(rep.features?.[0].detail, "印堂开阔平滑");
    assert.equal("apiKey" in (rep.features?.[0] as any), false);
    assert.equal("imageBase64" in (rep.features?.[0] as any), false);
    assert.equal((rep.contextJson.sub_context as any).valid_palace, "命宫");
    assert.equal(rep.promptWorkspace?.editedPrompt, "保留合法提示词");
    assert.equal(loadUserPromptTemplates()[0].name, "客观学术模板");
    assert.equal("llmApiKey" in (loadUserPromptTemplates()[0] as any), false);
    assert.equal(loadReaderBookmarks()[0].snippet, "合法书签摘录");
    assert.equal(loadReaderAnnotations()[0].note, "合法批注");
  } finally {
    env.reset();
  }
});

test("V5-S81-06: Real calendar date validation (leap day 2024-02-29 valid; 2026-02-31, 2026-02-29, 1900-02-29 rejected across birth profile, review observedDate, and reminder dueDate)", () => {
  env.reset();
  try {
    // 1) 工具函数校验
    assert.equal(isValidIsoCalendarDate("2024-02-29"), true);
    assert.equal(isValidIsoCalendarDate("2000-02-29"), true);
    assert.equal(isValidIsoCalendarDate("2026-02-29"), false);
    assert.equal(isValidIsoCalendarDate("2026-02-31"), false);
    assert.equal(isValidIsoCalendarDate("1900-02-29"), false);
    assert.equal(isValidIsoCalendarDate("2026-04-31"), false);
    assert.equal(isValidIsoCalendarDate("2026-13-01"), false);

    // 2) 复盘观察日期与提醒日期本地写入校验
    saveHistoryItem(makeReport("rep_date_1"));
    assert.equal(
      saveReportReview({
        reportId: "rep_date_1",
        status: "helpful",
        actualFacts: "闰日观察",
        observedDate: "2024-02-29",
      }).ok,
      true
    );
    assert.equal(
      saveReportReview({
        reportId: "rep_date_1",
        status: "helpful",
        actualFacts: "非法日期",
        observedDate: "2026-02-31",
      }).ok,
      false
    );
    assert.equal(
      saveReportReview({
        reportId: "rep_date_1",
        status: "helpful",
        actualFacts: "平年闰日",
        observedDate: "2026-02-29",
      }).ok,
      false
    );

    assert.equal(
      saveReviewReminder({
        reportId: "rep_date_1",
        dueDate: "2024-02-29",
        note: "合法闰日提醒",
      }).ok,
      true
    );
    assert.equal(
      saveReviewReminder({
        reportId: "rep_date_1",
        dueDate: "2026-02-31",
        note: "非法日期",
      }).ok,
      false
    );
    assert.equal(
      saveReviewReminder({
        reportId: "rep_date_1",
        dueDate: "2026-02-29",
        note: "平年闰日",
      }).ok,
      false
    );

    // 3) 导入备份中的生辰 / 事实日期 / 提醒日期严格校验
    const baseBundle = buildArchiveBackupBundle();

    const badBirth = structuredClone(baseBundle);
    badBirth.profiles[0].solar_date = "2026-02-31";
    assert.equal(previewArchiveImport(JSON.stringify(badBirth)).ok, false);

    const badBirthLeap = structuredClone(baseBundle);
    badBirthLeap.profiles[0].solar_date = "2026-02-29";
    assert.equal(previewArchiveImport(JSON.stringify(badBirthLeap)).ok, false);

    const goodBirthLeap = structuredClone(baseBundle);
    goodBirthLeap.profiles[0].solar_date = "2024-02-29";
    assert.equal(previewArchiveImport(JSON.stringify(goodBirthLeap)).ok, true);

    const badObsDate = structuredClone(baseBundle);
    badObsDate.reviews = [
      {
        reportId: "rep_date_1",
        status: "helpful",
        actualFacts: "坏日期",
        observedDate: "2026-02-31",
        createdAt: "2026-12-30T00:00:00.000Z",
        updatedAt: "2026-12-30T00:00:00.000Z",
      },
    ];
    assert.equal(previewArchiveImport(JSON.stringify(badObsDate)).ok, false);

    const badDueDate = structuredClone(baseBundle);
    badDueDate.reminders = [
      {
        reportId: "rep_date_1",
        dueDate: "2026-02-31",
        note: "坏日期",
        state: "active",
        createdAt: "2026-12-30T00:00:00.000Z",
        updatedAt: "2026-12-30T00:00:00.000Z",
      },
    ];
    assert.equal(previewArchiveImport(JSON.stringify(badDueDate)).ok, false);
  } finally {
    env.reset();
  }
});
