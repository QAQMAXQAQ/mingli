import React, { useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  Bookmark,
  ChevronRight,
  ClipboardCheck,
  Database,
  History,
  Layers,
  Search,
  Star,
  Trash2,
  User,
  UserPlus,
} from "lucide-react";
import { SKILL_CATALOG } from "../../registry/skillRegistry";
import { getModuleV5Meta } from "../../registry/moduleMetadataV5";
import {
  REVIEW_NO_ACCURACY_NOTICE,
  getDueReviewReminders,
  getReviewStatusOption,
} from "../../services/archivePrivacyService";
import type {
  BirthProfile,
  CrossSystemEvidenceCard,
  ReportReviewRecord,
  ReportSession,
  ReviewReminderRecord,
  SkillMeta,
} from "../../types";

interface Props {
  profiles: BirthProfile[];
  activeProfileId: string;
  history: ReportSession[];
  favoriteSkills: string[];
  favoriteReports?: string[];
  reviews?: ReportReviewRecord[];
  reminders?: ReviewReminderRecord[];
  todayStr?: string;
  onSelectActiveProfile: (id: string) => void;
  onOpenProfilesModal: () => void;
  onOpenReport: (session: ReportSession) => void;
  onDeleteHistory: (id: string) => void;
  onOpenSkill: (skill: SkillMeta) => void;
  onToggleFavorite: (skillId: string) => void;
  onToggleFavoriteReport?: (reportId: string) => void;
  onOpenReviewForReport?: (session: ReportSession) => void;
  onRevokeReminder?: (reportId: string) => void;
  onOpenDataBackup?: () => void;
}

type TimelineFilter = "all" | "favorited" | "reviewed" | "reminder" | "cross";

function formatTimelineDayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "历史记录";
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export const GuideArchiveView: React.FC<Props> = ({
  profiles,
  activeProfileId,
  history,
  favoriteSkills,
  favoriteReports = [],
  reviews = [],
  reminders = [],
  todayStr = new Date().toISOString().slice(0, 10),
  onSelectActiveProfile,
  onOpenProfilesModal,
  onOpenReport,
  onDeleteHistory,
  onOpenSkill,
  onToggleFavorite,
  onToggleFavoriteReport,
  onOpenReviewForReport,
  onRevokeReminder,
  onOpenDataBackup,
}) => {
  const [section, setSection] = useState<"history" | "profiles" | "favorites">("history");
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>("all");
  const [timelineQuery, setTimelineQuery] = useState<string>("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const favReportSet = useMemo(() => new Set(favoriteReports), [favoriteReports]);
  const reviewByReportId = useMemo(
    () => new Map(reviews.map((r) => [r.reportId, r])),
    [reviews]
  );
  const reminderByReportId = useMemo(
    () => new Map(reminders.map((r) => [r.reportId, r])),
    [reminders]
  );

  const dueReminders = useMemo(
    () => getDueReviewReminders(reminders, history, todayStr),
    [reminders, history, todayStr]
  );

  const favSkillObjects = useMemo(
    () =>
      favoriteSkills
        .map((id) => SKILL_CATALOG.find((s) => s.id === id))
        .filter((s): s is SkillMeta => Boolean(s)),
    [favoriteSkills]
  );

  const favReportSessions = useMemo(
    () => history.filter((h) => favReportSet.has(h.id)),
    [history, favReportSet]
  );

  const totalFavoritesCount = favReportSessions.length + favSkillObjects.length;

  const filteredHistory = useMemo(() => {
    const q = timelineQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (timelineFilter === "favorited" && !favReportSet.has(item.id)) return false;
      if (timelineFilter === "reviewed" && !reviewByReportId.has(item.id)) return false;
      if (timelineFilter === "reminder") {
        const rem = reminderByReportId.get(item.id);
        if (!rem || rem.state !== "active") return false;
      }
      if (timelineFilter === "cross" && item.skillId !== "cross-system") return false;
      if (q) {
        const rev = reviewByReportId.get(item.id);
        const hay = `${item.skillName} ${item.question || ""} ${rev?.actualFacts || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, timelineFilter, timelineQuery, favReportSet, reviewByReportId, reminderByReportId]);

  return (
    <div className="space-y-4 animate-fade-up" data-testid="v5-guide-archive">
      {/* Due Reminders Banner inside Archive */}
      {dueReminders.length > 0 && (
        <section
          data-testid="v5-s8-archive-due-banner"
          className="rounded-2xl bg-panel border border-gold/45 p-3.5 space-y-2 shadow-sm"
          aria-label="已到期的本地复盘提醒"
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-gold">
            <Bell className="w-3.5 h-3.5 shrink-0" />
            <span>你有 {dueReminders.length} 条本地复盘提醒已到期</span>
          </div>
          <div className="space-y-1.5">
            {dueReminders.map(({ reminder, report }) => (
              <div
                key={reminder.reportId}
                className="rounded-xl bg-obsidian border border-line px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink truncate">
                    {report.skillName} · {report.question || "综合排盘与分析"}
                  </div>
                  <div className="text-[11px] text-inkMuted truncate">
                    到期日 {reminder.dueDate}
                    {reminder.note ? ` · ${reminder.note}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenReviewForReport && (
                    <button
                      type="button"
                      data-testid={`v5-s8-due-review-btn-${report.id}`}
                      onClick={() => onOpenReviewForReport(report)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-gold text-btnInk text-[11px] font-semibold btn-press"
                    >
                      去复盘
                    </button>
                  )}
                  {onRevokeReminder && (
                    <button
                      type="button"
                      data-testid={`v5-s8-due-revoke-btn-${report.id}`}
                      onClick={() => onRevokeReminder(reminder.reportId)}
                      className="min-h-[32px] px-2 rounded-lg bg-panel border border-line text-[11px] text-inkMuted hover:text-ink"
                    >
                      撤回
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sub-tabs inside Archive */}
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="档案分类">
        <button
          type="button"
          role="tab"
          aria-selected={section === "history"}
          data-testid="v5-archive-tab-history"
          onClick={() => setSection("history")}
          className={`min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-semibold border btn-press flex items-center justify-center gap-1.5 ${
            section === "history"
              ? "bg-gold text-btnInk border-gold shadow-sm"
              : "bg-panel text-inkMuted border-line hover:text-ink"
          }`}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">时间线 ({history.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "profiles"}
          data-testid="v5-archive-tab-profiles"
          onClick={() => setSection("profiles")}
          className={`min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-semibold border btn-press flex items-center justify-center gap-1.5 ${
            section === "profiles"
              ? "bg-gold text-btnInk border-gold shadow-sm"
              : "bg-panel text-inkMuted border-line hover:text-ink"
          }`}
        >
          <User className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">生辰 ({profiles.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "favorites"}
          data-testid="v5-archive-tab-favorites"
          onClick={() => setSection("favorites")}
          className={`min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-semibold border btn-press flex items-center justify-center gap-1.5 ${
            section === "favorites"
              ? "bg-gold text-btnInk border-gold shadow-sm"
              : "bg-panel text-inkMuted border-line hover:text-ink"
          }`}
        >
          <Star className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">收藏 ({totalFavoritesCount})</span>
        </button>
      </div>

      {/* Quick Backup & Privacy Entry */}
      {onOpenDataBackup && (
        <button
          type="button"
          data-testid="v5-s8-open-data-backup-btn"
          onClick={onOpenDataBackup}
          className="w-full rounded-2xl bg-panel border border-line hover:border-gold/55 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left btn-press"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Database className="w-4 h-4 text-gold shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">
                档案脱敏导出与安全导入（不含密钥与照片）
              </div>
              <div className="text-[10px] text-inkMuted truncate">
                所有记录仅存本机 · 支持普通/合参报告与复盘无损迁移
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
        </button>
      )}

      {/* Event Timeline */}
      {section === "history" && (
        <section className="space-y-3" aria-label="事件时间线与复盘">
          {history.length > 0 && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  data-testid="v5-s8-timeline-search"
                  value={timelineQuery}
                  onChange={(e) => setTimelineQuery(e.target.value)}
                  placeholder="搜索问题、术数名或复盘事实笔记…"
                  className="w-full min-h-[38px] rounded-xl bg-panel border border-line pl-8 pr-3 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: "all", label: `全部 (${history.length})` },
                    { id: "favorited", label: `收藏报告 (${favReportSessions.length})` },
                    { id: "reviewed", label: `已复盘 (${reviews.length})` },
                    {
                      id: "reminder",
                      label: `提醒中 (${reminders.filter((r) => r.state === "active").length})`,
                    },
                    {
                      id: "cross",
                      label: `合参 (${history.filter((h) => h.skillId === "cross-system").length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    data-testid={`v5-s8-filter-${f.id}`}
                    onClick={() => setTimelineFilter(f.id)}
                    className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-medium border whitespace-nowrap shrink-0 btn-press ${
                      timelineFilter === f.id
                        ? "bg-gold/15 border-gold text-gold font-semibold"
                        : "bg-panel border-line text-inkMuted hover:text-ink"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-inkMuted px-0.5">{REVIEW_NO_ACCURACY_NOTICE}</p>
            </div>
          )}

          {history.length === 0 ? (
            <div
              data-testid="v5-archive-history-empty"
              className="rounded-2xl bg-panel border border-dashed border-line p-6 text-center text-xs text-inkMuted space-y-1.5"
            >
              <div className="font-semibold text-ink">暂无历史问事记录</div>
              <p>所有排盘与占卜记录仅保存在当前浏览器本地，不会自动上传。</p>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="rounded-2xl bg-panel border border-dashed border-line p-5 text-center text-xs text-inkMuted">
              当前筛选条件下暂无匹配的事件记录。
            </div>
          ) : (
            <div className="space-y-2.5" data-testid="v5-s8-timeline-list">
              {filteredHistory.map((item, idx) => {
                const dayLabel = formatTimelineDayLabel(item.createdAt);
                const prevDayLabel =
                  idx > 0 ? formatTimelineDayLabel(filteredHistory[idx - 1].createdAt) : null;
                const showDayHeader = dayLabel !== prevDayLabel;
                const isFav = favReportSet.has(item.id);
                const review = reviewByReportId.get(item.id);
                const reminder = reminderByReportId.get(item.id);
                const reviewOpt = review ? getReviewStatusOption(review.status) : null;
                const isCross = item.skillId === "cross-system";
                const crossCards = isCross
                  ? ((item.contextJson?.evidence_cards as CrossSystemEvidenceCard[] | undefined) ?? [])
                  : [];
                const isReminderDue = Boolean(
                  reminder && reminder.state === "active" && reminder.dueDate <= todayStr
                );

                return (
                  <React.Fragment key={item.id}>
                    {showDayHeader && (
                      <div className="flex items-center gap-2 pt-1 px-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-gold shrink-0" />
                        <span className="text-[11px] font-semibold text-inkMuted tracking-wide">
                          {dayLabel}
                        </span>
                      </div>
                    )}
                    <article
                      data-testid={`v5-history-item-${item.id}`}
                      className="rounded-2xl bg-panel border border-line p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenReport(item)}
                          className="flex-1 text-left min-w-0 space-y-1"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-cn-serif text-sm font-bold text-gold truncate">
                              {item.skillName}
                            </span>
                            {isCross && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-gold/12 border border-gold/30 text-gold font-medium">
                                <Layers className="w-2.5 h-2.5" />
                                <span>合参{crossCards.length > 0 ? ` ${crossCards.length} 体系` : ""}</span>
                              </span>
                            )}
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-obsidian border border-line text-inkMuted">
                              {item.aiInterpreted ? "已解读" : "已生成提示词"}
                            </span>
                            {reviewOpt && (
                              <span
                                data-testid={`v5-s8-review-badge-${item.id}`}
                                className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${reviewOpt.badgeClass}`}
                              >
                                复盘：{reviewOpt.label}
                              </span>
                            )}
                            {reminder && reminder.state === "active" && (
                              <span
                                data-testid={`v5-s8-reminder-badge-${item.id}`}
                                className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${
                                  isReminderDue
                                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35"
                                    : "bg-obsidian border-gold/35 text-gold"
                                }`}
                              >
                                {isReminderDue
                                  ? `提醒已到期 (${reminder.dueDate})`
                                  : `提醒 ${reminder.dueDate}`}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-ink line-clamp-2">
                            {item.question || "综合排盘与分析"}
                          </div>
                          {review?.actualFacts && (
                            <p className="text-[11px] text-inkMuted line-clamp-2 bg-obsidian/70 rounded-lg px-2 py-1 border border-line/70">
                              事实记录：{review.actualFacts}
                            </p>
                          )}
                          <div className="text-[10px] text-inkMuted">
                            {new Date(item.createdAt).toLocaleString()}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {onToggleFavoriteReport && (
                            <button
                              type="button"
                              data-testid={`v5-s8-fav-report-${item.id}`}
                              aria-label={isFav ? `取消收藏报告 ${item.skillName}` : `收藏报告 ${item.skillName}`}
                              aria-pressed={isFav}
                              onClick={() => onToggleFavoriteReport(item.id)}
                              className={`w-9 h-9 rounded-xl border flex items-center justify-center btn-press ${
                                isFav
                                  ? "bg-gold/15 border-gold text-gold"
                                  : "bg-obsidian border-line text-inkMuted hover:text-gold"
                              }`}
                            >
                              <Bookmark className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
                            </button>
                          )}
                          {confirmDeleteId !== item.id && (
                            <button
                              type="button"
                              aria-label={`删除历史记录 ${item.skillName}`}
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="w-9 h-9 rounded-xl bg-obsidian border border-line text-inkMuted hover:text-danger flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Footer action row: Review / Reminder / Delete confirm */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60">
                        <div className="flex items-center gap-1.5">
                          {onOpenReviewForReport && (
                            <button
                              type="button"
                              data-testid={`v5-s8-open-review-${item.id}`}
                              onClick={() => onOpenReviewForReport(item)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-obsidian border border-line hover:border-gold text-[11px] text-ink font-medium inline-flex items-center gap-1 btn-press"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5 text-gold" />
                              <span>{review ? "编辑复盘 / 提醒" : "记录复盘 / 提醒"}</span>
                            </button>
                          )}
                          {reminder && reminder.state === "active" && onRevokeReminder && (
                            <button
                              type="button"
                              data-testid={`v5-s8-inline-revoke-${item.id}`}
                              onClick={() => onRevokeReminder(item.id)}
                              className="min-h-[32px] px-2 rounded-lg bg-obsidian border border-line text-[11px] text-inkMuted hover:text-ink inline-flex items-center gap-1"
                            >
                              <BellOff className="w-3 h-3" />
                              <span>撤回提醒</span>
                            </button>
                          )}
                        </div>

                        {confirmDeleteId === item.id && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-[var(--danger)]">
                              同时清理收藏/复盘/提醒
                            </span>
                            <button
                              type="button"
                              data-testid={`v5-s8-confirm-delete-${item.id}`}
                              onClick={() => {
                                onDeleteHistory(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg alert-danger border text-xs font-semibold"
                            >
                              确认删除
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[32px] px-2 rounded-lg bg-obsidian border border-line text-xs text-inkMuted"
                            >
                              取消
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Birth Profiles */}
      {section === "profiles" && (
        <section className="space-y-3" aria-label="生辰档案">
          <div className="space-y-2.5">
            {profiles.map((p) => {
              const active = p.id === activeProfileId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectActiveProfile(p.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 flex items-center justify-between gap-3 btn-press ${
                    active
                      ? "bg-gold/10 border-gold shadow-sm"
                      : "bg-panel border-line hover:border-gold/55"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-cn-serif text-sm font-bold text-ink truncate">{p.name}</span>
                      <span className="text-[11px] text-inkMuted">
                        {p.gender === "male" ? "男" : "女"}
                      </span>
                      {active && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold text-btnInk font-semibold">
                          当前使用
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-inkMuted truncate">
                      {p.solar_date} {p.time_str} · {p.city}（{p.timezone}）
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gold shrink-0" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="v5-archive-manage-profiles"
            onClick={onOpenProfilesModal}
            className="w-full min-h-[44px] rounded-2xl bg-panel border border-gold/45 text-gold text-xs font-semibold flex items-center justify-center gap-1.5 btn-press hover:bg-gold/10"
          >
            <UserPlus className="w-4 h-4" />
            <span>新增或管理生辰档案</span>
          </button>
        </section>
      )}

      {/* Favorites: Report Favorites + Favorite Skills */}
      {section === "favorites" && (
        <section className="space-y-4" aria-label="收藏的报告与术数">
          {totalFavoritesCount === 0 ? (
            <div
              data-testid="v5-archive-favorites-empty"
              className="rounded-2xl bg-panel border border-dashed border-line p-6 text-center text-xs text-inkMuted space-y-1.5"
            >
              <div className="font-semibold text-ink">暂未收藏报告或常用术数</div>
              <p>可在报告页或时间线中收藏重要报告，也可在「探索」页点亮星标收藏常用术数。</p>
            </div>
          ) : (
            <>
              {/* Favorite Reports */}
              <div className="space-y-2" data-testid="v5-s8-favorite-reports-section">
                <div className="text-xs font-semibold text-ink px-0.5">
                  收藏的报告 ({favReportSessions.length})
                </div>
                {favReportSessions.length === 0 ? (
                  <div className="rounded-2xl bg-panel border border-dashed border-line p-4 text-center text-xs text-inkMuted">
                    暂未收藏具体报告
                  </div>
                ) : (
                  <div className="space-y-2">
                    {favReportSessions.map((item) => {
                      const rev = reviewByReportId.get(item.id);
                      const revOpt = rev ? getReviewStatusOption(rev.status) : null;
                      return (
                        <div
                          key={item.id}
                          data-testid={`v5-s8-fav-report-card-${item.id}`}
                          className="rounded-2xl bg-panel border border-line p-3.5 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenReport(item)}
                            className="flex-1 text-left min-w-0 space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-cn-serif text-sm font-bold text-gold truncate">
                                {item.skillName}
                              </span>
                              {revOpt && (
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${revOpt.badgeClass}`}
                                >
                                  {revOpt.label}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-ink truncate">
                              {item.question || "综合排盘与分析"}
                            </div>
                            <div className="text-[10px] text-inkMuted">
                              {new Date(item.createdAt).toLocaleString()}
                            </div>
                          </button>
                          {onToggleFavoriteReport && (
                            <button
                              type="button"
                              aria-label={`移除报告收藏 ${item.skillName}`}
                              onClick={() => onToggleFavoriteReport(item.id)}
                              className="w-9 h-9 rounded-xl bg-gold/15 border border-gold text-gold flex items-center justify-center shrink-0"
                            >
                              <Bookmark className="w-4 h-4 fill-current" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Favorite Skills */}
              <div className="space-y-2" data-testid="v5-s8-favorite-skills-section">
                <div className="text-xs font-semibold text-ink px-0.5">
                  收藏的术数 ({favSkillObjects.length})
                </div>
                {favSkillObjects.length === 0 ? (
                  <div className="rounded-2xl bg-panel border border-dashed border-line p-4 text-center text-xs text-inkMuted">
                    暂未收藏常用术数
                  </div>
                ) : (
                  <div className="space-y-2">
                    {favSkillObjects.map((skill) => {
                      const meta = getModuleV5Meta(skill.id);
                      return (
                        <div
                          key={skill.id}
                          className="rounded-2xl bg-panel border border-line p-3.5 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenSkill(skill)}
                            className="flex-1 text-left min-w-0 space-y-1"
                          >
                            <div className="font-cn-serif text-sm font-bold text-ink truncate">
                              {skill.name}
                            </div>
                            <div className="text-xs text-inkMuted truncate">{meta.purpose}</div>
                          </button>
                          <button
                            type="button"
                            aria-label={`移除收藏 ${skill.name}`}
                            onClick={() => onToggleFavorite(skill.id)}
                            className="w-9 h-9 rounded-xl bg-gold/15 border border-gold text-gold flex items-center justify-center shrink-0"
                          >
                            <Star className="w-4 h-4 fill-current" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
