import React, { useState } from "react";
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  ClipboardCheck,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { SheetGrip } from "../SheetGrip";
import {
  REPORT_REVIEW_OPTIONS,
  REVIEW_NO_ACCURACY_NOTICE,
} from "../../services/archivePrivacyService";
import type {
  ReportReviewRecord,
  ReportReviewStatus,
  ReportSession,
  ReviewReminderRecord,
} from "../../types";
import { getDeviceToday, isValidIsoCalendarDate } from "../../utils/dateTime";

interface Props {
  session: ReportSession;
  review?: ReportReviewRecord | null;
  reminder?: ReviewReminderRecord | null;
  onSaveReview: (input: {
    reportId: string;
    status: ReportReviewStatus;
    actualFacts: string;
    observedDate?: string;
  }) => { ok: boolean; error?: string };
  onDeleteReview: (reportId: string) => { ok: boolean; error?: string } | void;
  onSaveReminder: (input: {
    reportId: string;
    dueDate: string;
    note?: string;
  }) => { ok: boolean; error?: string };
  onRevokeReminder: (reportId: string) => { ok: boolean; error?: string } | void;
  onCompleteReminder: (reportId: string) => { ok: boolean; error?: string } | void;
  onClose: () => void;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export const ReportReviewSheet: React.FC<Props> = ({
  session,
  review,
  reminder,
  onSaveReview,
  onDeleteReview,
  onSaveReminder,
  onRevokeReminder,
  onCompleteReminder,
  onClose,
}) => {
  const todayStr = getDeviceToday();
  const [status, setStatus] = useState<ReportReviewStatus>(
    review?.status ?? "not_happened_yet"
  );
  const [actualFacts, setActualFacts] = useState<string>(review?.actualFacts ?? "");
  const [observedDate, setObservedDate] = useState<string>(review?.observedDate ?? "");
  const [reviewMsg, setReviewMsg] = useState<string>("");
  const [reviewErr, setReviewErr] = useState<string>("");

  const [dueDate, setDueDate] = useState<string>(
    reminder?.dueDate ?? addDaysToIsoDate(todayStr, 7)
  );
  const [reminderNote, setReminderNote] = useState<string>(reminder?.note ?? "");
  const [reminderMsg, setReminderMsg] = useState<string>("");
  const [reminderErr, setReminderErr] = useState<string>("");

  const isReminderActive = reminder?.state === "active";
  const isReminderDue = Boolean(isReminderActive && reminder && reminder.dueDate <= todayStr);

  const handleSaveReviewClick = () => {
    setReviewErr("");
    setReviewMsg("");
    const trimmedObs = observedDate.trim();
    if (trimmedObs && !isValidIsoCalendarDate(trimmedObs)) {
      setReviewErr("观察日期无效，请输入真实存在的公历日期（YYYY-MM-DD，例如 2024-02-29）。");
      return;
    }
    const res = onSaveReview({
      reportId: session.id,
      status,
      actualFacts,
      observedDate: trimmedObs || undefined,
    });
    if (!res.ok) {
      setReviewErr(res.error || "保存复盘记录失败。");
      return;
    }
    setReviewMsg("已保存至本机事件档案。");
  };

  const handleSaveReminderClick = () => {
    setReminderErr("");
    setReminderMsg("");
    if (!isValidIsoCalendarDate(dueDate.trim())) {
      setReminderErr("提醒日期无效，请选择真实存在的公历日期（YYYY-MM-DD，例如 2024-02-29）。");
      return;
    }
    const res = onSaveReminder({
      reportId: session.id,
      dueDate: dueDate.trim(),
      note: reminderNote,
    });
    if (!res.ok) {
      setReminderErr(res.error || "开启本地提醒失败。");
      return;
    }
    setReminderMsg(`已开启本地到期提醒（${dueDate.trim()}），随时可撤回。`);
  };

  return (
    <div
      onClick={onClose}
      data-testid="v5-s8-review-sheet-backdrop"
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-[2px] p-0 sm:p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        data-testid="v5-s8-review-sheet"
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border-t sm:border border-line p-4 sm:p-5 safe-bottom-sheet animate-sheet-up space-y-4"
      >
        <SheetGrip close={onClose} />

        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-gold font-cn-serif font-bold text-base">
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>事件复盘与本地提醒</span>
            </div>
            <p className="text-[11px] text-inkMuted mt-0.5 truncate">
              {session.skillName} · {session.question || "综合排盘与分析"}
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭事件复盘弹窗"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-obsidian border border-line text-inkMuted hover:text-ink flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* No-accuracy-rate & local-only notice */}
        <div
          data-testid="v5-s8-no-accuracy-notice"
          className="rounded-2xl bg-obsidian border border-gold/30 p-3 text-[11px] text-inkMuted leading-relaxed flex items-start gap-2"
        >
          <ShieldCheck className="w-4 h-4 text-gold shrink-0 mt-0.5" />
          <span>{REVIEW_NO_ACCURACY_NOTICE} 所有记录仅存于当前浏览器本地，绝不自动上传。</span>
        </div>

        {/* Section 1: 4-category feedback & factual notes */}
        <section className="space-y-3 rounded-2xl bg-obsidian border border-line p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-ink">1. 选择四类复盘反馈并补充事实</h3>
            {review && (
              <button
                type="button"
                data-testid="v5-s8-delete-review-btn"
                onClick={() => {
                  setReviewErr("");
                  setReviewMsg("");
                  const res = onDeleteReview(session.id);
                  if (res && !res.ok) {
                    setReviewErr(res.error || "清除复盘记录失败，原记录保持不变。");
                    return;
                  }
                  setActualFacts("");
                  setObservedDate("");
                  setStatus("not_happened_yet");
                  setReviewMsg("已清除本条复盘记录。");
                }}
                className="inline-flex items-center gap-1 text-[11px] text-inkMuted hover:text-[var(--danger)]"
              >
                <Trash2 className="w-3 h-3" />
                <span>清除复盘</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="四类复盘反馈">
            {REPORT_REVIEW_OPTIONS.map((opt) => {
              const selected = status === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`v5-s8-status-${opt.id}`}
                  onClick={() => {
                    setStatus(opt.id);
                    setReviewMsg("");
                  }}
                  className={`text-left rounded-xl border p-2.5 space-y-0.5 transition btn-press ${
                    selected
                      ? "border-gold bg-gold/12"
                      : "border-line bg-panel hover:border-gold/50"
                  }`}
                >
                  <div className="text-xs font-semibold text-ink">{opt.label}</div>
                  <div className="text-[10px] text-inkMuted leading-snug">{opt.shortDesc}</div>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="v5-s8-facts-input" className="block text-xs text-inkMuted">
              事实记录（记录实际发生了什么、时间节点或你的反思，选填）
            </label>
            <textarea
              id="v5-s8-facts-input"
              data-testid="v5-s8-facts-input"
              rows={3}
              value={actualFacts}
              onChange={(e) => {
                setActualFacts(e.target.value);
                setReviewMsg("");
              }}
              placeholder="例如：周五收到二面通知，面试官重点问了项目落地细节，提前准备的案例很有帮助…"
              className="w-full rounded-xl bg-panel border border-line px-3 py-2 text-xs text-ink leading-relaxed outline-none focus:border-gold"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-inkMuted">
              <Calendar className="w-3.5 h-3.5 text-gold" />
              <span>观察日期（选填）</span>
              <input
                type="date"
                data-testid="v5-s8-observed-date"
                value={observedDate}
                onChange={(e) => setObservedDate(e.target.value)}
                className="rounded-lg bg-panel border border-line px-2 py-1 text-[11px] text-ink outline-none focus:border-gold"
              />
            </label>
            <button
              type="button"
              data-testid="v5-s8-save-review-btn"
              onClick={handleSaveReviewClick}
              className="min-h-[38px] px-4 rounded-xl bg-gold text-btnInk text-xs font-semibold inline-flex items-center gap-1.5 btn-press"
            >
              <Check className="w-3.5 h-3.5" />
              <span>保存复盘记录</span>
            </button>
          </div>

          {reviewErr && <p className="text-[11px] text-[var(--danger)]">{reviewErr}</p>}
          {reviewMsg && (
            <p data-testid="v5-s8-review-saved-msg" className="text-[11px] text-[#2e7d47] font-medium">
              {reviewMsg}
            </p>
          )}
        </section>

        {/* Section 2: Opt-in & revocable local due reminder */}
        <section className="space-y-3 rounded-2xl bg-obsidian border border-line p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-gold shrink-0" />
              <h3 className="text-xs font-semibold text-ink">2. 本地到期复盘提醒（需主动开启）</h3>
            </div>
            <span
              data-testid="v5-s8-reminder-state-badge"
              className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${
                isReminderDue
                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35"
                  : isReminderActive
                    ? "bg-gold/15 text-gold border-gold/35"
                    : "bg-panel text-inkMuted border-line"
              }`}
            >
              {isReminderDue
                ? `已到期 (${reminder?.dueDate})`
                : isReminderActive
                  ? `已开启 (${reminder?.dueDate})`
                  : reminder?.state === "completed"
                    ? "已标记完成"
                    : "未开启"}
            </span>
          </div>

          <p className="text-[11px] text-inkMuted leading-relaxed">
            提醒默认关闭，仅按本机日期在应用内轻提示，不发送云端推送，随时可一键撤回。
          </p>

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "3 天后", days: 3 },
              { label: "7 天后", days: 7 },
              { label: "30 天后", days: 30 },
              { label: "今天到期", days: 0 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setDueDate(addDaysToIsoDate(todayStr, preset.days));
                  setReminderMsg("");
                }}
                className="min-h-[30px] px-2.5 rounded-lg bg-panel border border-line text-[11px] text-inkMuted hover:border-gold hover:text-gold btn-press"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] text-inkMuted">
              <span>到期日期</span>
              <input
                type="date"
                data-testid="v5-s8-reminder-date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setReminderMsg("");
                }}
                className="w-full min-h-[38px] rounded-xl bg-panel border border-line px-2.5 text-xs text-ink outline-none focus:border-gold"
              />
            </label>
            <label className="space-y-1 text-[11px] text-inkMuted">
              <span>提醒备注（选填）</span>
              <input
                type="text"
                data-testid="v5-s8-reminder-note"
                value={reminderNote}
                onChange={(e) => {
                  setReminderNote(e.target.value);
                  setReminderMsg("");
                }}
                placeholder="例如：回看面试结果与实际感受"
                className="w-full min-h-[38px] rounded-xl bg-panel border border-line px-2.5 text-xs text-ink outline-none focus:border-gold"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="v5-s8-save-reminder-btn"
              onClick={handleSaveReminderClick}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-gold text-btnInk text-xs font-semibold inline-flex items-center justify-center gap-1.5 btn-press"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{isReminderActive ? "更新提醒日期" : "主动开启本地提醒"}</span>
            </button>
            {isReminderDue && (
              <button
                type="button"
                data-testid="v5-s8-complete-reminder-btn"
                onClick={() => {
                  setReminderErr("");
                  setReminderMsg("");
                  const res = onCompleteReminder(session.id);
                  if (res && !res.ok) {
                    setReminderErr(res.error || "标记提醒完成失败，原状态保持不变。");
                    return;
                  }
                  setReminderMsg("已标记本次提醒为完成。");
                }}
                className="min-h-[40px] px-3 rounded-xl bg-panel border border-gold/45 text-gold text-xs font-semibold btn-press"
              >
                标记已复盘
              </button>
            )}
            {reminder && (
              <button
                type="button"
                data-testid="v5-s8-revoke-reminder-btn"
                onClick={() => {
                  setReminderErr("");
                  setReminderMsg("");
                  const res = onRevokeReminder(session.id);
                  if (res && !res.ok) {
                    setReminderErr(res.error || "撤回提醒失败，原状态保持不变。");
                    return;
                  }
                  setReminderNote("");
                  setReminderMsg("已撤回该条本地提醒。");
                }}
                className="min-h-[40px] px-3 rounded-xl bg-panel border border-line text-inkMuted hover:text-[var(--danger)] text-xs font-medium inline-flex items-center gap-1 btn-press"
              >
                <BellOff className="w-3.5 h-3.5" />
                <span>撤回提醒</span>
              </button>
            )}
          </div>

          {reminderErr && <p className="text-[11px] text-[var(--danger)]">{reminderErr}</p>}
          {reminderMsg && (
            <p data-testid="v5-s8-reminder-saved-msg" className="text-[11px] text-[#2e7d47] font-medium">
              {reminderMsg}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
