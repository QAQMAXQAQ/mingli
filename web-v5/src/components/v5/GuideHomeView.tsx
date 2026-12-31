import React from "react";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Compass,
  History,
  Layers,
  MessageSquareText,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { DailyTransitInfo } from "../DailyTransitBar";
import {
  GUIDE_QUESTION_CATEGORIES,
  HOME_COMMON_SHORTCUTS,
} from "../../registry/moduleMetadataV5";
import { CLARIFY_TRACK_LABELS } from "../../services/questionClarifier";
import type {
  GuideQuestionCategoryId,
  QuestionDraft,
  ReportSession,
  ReviewReminderRecord,
} from "../../types";

interface Props {
  todayInfo: DailyTransitInfo;
  draft: QuestionDraft;
  history: ReportSession[];
  dueReminders?: Array<{ reminder: ReviewReminderRecord; report: ReportSession }>;
  onChangeDraftText: (text: string) => void;
  onSelectCategory: (categoryId: GuideQuestionCategoryId | null, applySampleIfEmpty?: boolean) => void;
  onClearDraft: () => void;
  onStartClarify: () => void;
  onViewRecommendation: () => void;
  onGoExploreWithDraft: () => void;
  onOpenShortcutSkill: (skillId: string) => void;
  onOpenReport: (session: ReportSession) => void;
  onOpenReviewForReport?: (session: ReportSession) => void;
  onRevokeReminder?: (reportId: string) => void;
  onGoArchive: () => void;
  onSwitchToPro: () => void;
}

export const GuideHomeView: React.FC<Props> = ({
  todayInfo,
  draft,
  history,
  dueReminders = [],
  onChangeDraftText,
  onSelectCategory,
  onClearDraft,
  onStartClarify,
  onViewRecommendation,
  onGoExploreWithDraft,
  onOpenShortcutSkill,
  onOpenReport,
  onOpenReviewForReport,
  onRevokeReminder,
  onGoArchive,
  onSwitchToPro,
}) => {
  const activeCategory = draft.categoryId
    ? GUIDE_QUESTION_CATEGORIES.find((c) => c.id === draft.categoryId) || null
    : null;
  const hasDraft = Boolean(draft.text.trim() || draft.categoryId);
  const latestReport = history.length > 0 ? history[0] : null;

  return (
    <div className="space-y-6 animate-fade-up" data-testid="v5-guide-home">
      {/* Gentle opt-in local due-review reminders */}
      {dueReminders.length > 0 && (
        <section
          data-testid="v5-s8-home-due-reminders"
          className="rounded-2xl bg-panel border border-gold/45 p-3.5 space-y-2 shadow-sm"
          aria-label="已到期的本地复盘提醒"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-gold">
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span>本地复盘提醒已到期（{dueReminders.length} 条）</span>
            </div>
            <button
              type="button"
              onClick={onGoArchive}
              className="text-[11px] text-inkMuted hover:text-gold underline"
            >
              查看事件档案
            </button>
          </div>
          <div className="space-y-1.5">
            {dueReminders.slice(0, 2).map(({ reminder, report }) => (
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
                      onClick={() => onOpenReviewForReport(report)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-gold text-btnInk text-[11px] font-semibold btn-press"
                    >
                      去复盘
                    </button>
                  )}
                  {onRevokeReminder && (
                    <button
                      type="button"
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

      {/* Neo-Chinese Guide Hero Card */}
      <section className="relative overflow-hidden rounded-3xl bg-panel border border-line p-4 sm:p-6 shadow-sm space-y-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 -right-10 w-40 h-40 rounded-full bg-gold/10 blur-3xl"
        />

        {/* Subtle daily calendar & edition strip */}
        <div className="relative flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line/70">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-md bg-gold/15 border border-gold/40 text-gold font-cn-serif font-bold text-xs flex items-center justify-center shrink-0"
            >
              问
            </span>
            <span className="text-xs text-inkMuted truncate">
              {todayInfo.ganZhiDay}日 · 农历{todayInfo.lunarLabel} · {todayInfo.dateStr}
            </span>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-obsidian border border-line text-inkMuted shrink-0">
            41 项本地离线术数
          </span>
        </div>

        {/* Main Prompt Heading */}
        <div className="relative space-y-1.5">
          <h2 className="font-cn-serif text-xl sm:text-2xl font-bold tracking-[0.06em] text-ink leading-snug">
            今天想了解什么？
          </h2>
          <p className="text-xs sm:text-sm text-inkMuted leading-relaxed">
            写下你关心的具体问题，经 1–2 轮离线梳理后获得术数推荐与资料清单；也可直接去探索页按用途手动挑选。
          </p>
        </div>

        {/* Question Input Box with Persistent Local Draft */}
        <div className="relative space-y-2.5">
          <label htmlFor="v5-guide-question" className="sr-only">
            输入你想了解的问题
          </label>
          <textarea
            id="v5-guide-question"
            data-testid="v5-question-input"
            value={draft.text}
            onChange={(e) => onChangeDraftText(e.target.value)}
            rows={3}
            placeholder="例如：下周有一场重要面试，想看当下准备重点；或想了解自己近年的长期发展节奏…"
            className="w-full rounded-2xl bg-obsidian border border-line focus:border-gold px-3.5 py-3 text-sm sm:text-base text-ink placeholder:text-inkMuted/70 leading-relaxed resize-y min-h-[96px]"
          />

          {/* Draft status & selected category hint */}
          {hasDraft && (
            <div
              data-testid="v5-draft-status"
              className="rounded-2xl bg-obsidian/80 border border-gold/30 px-3 py-2.5 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-medium text-gold">草稿已本地保存</span>
                  {activeCategory && (
                    <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-gold/15 text-gold border border-gold/30">
                      <span>分类：{activeCategory.label}</span>
                      <button
                        type="button"
                        onClick={() => onSelectCategory(null, false)}
                        className="hover:underline ml-0.5"
                        aria-label="取消已选问题分类"
                      >
                        ×
                      </button>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="v5-clear-draft"
                  onClick={onClearDraft}
                  className="inline-flex items-center gap-1 text-[11px] text-inkMuted hover:text-ink px-2 py-1 rounded-lg hover:bg-panel"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>清空草稿</span>
                </button>
              </div>
              {draft.clarified && (
                <div
                  data-testid="v5-home-clarified-badge"
                  className="rounded-xl bg-panel border border-gold/35 px-3 py-2 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-gold shrink-0" />
                      <span className="font-semibold text-gold">已确认结构化问题</span>
                      <span className="px-1.5 py-0.5 rounded bg-gold/12 text-gold border border-gold/25">
                        {CLARIFY_TRACK_LABELS[draft.clarified.track]}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="v5-home-view-recommend"
                      onClick={onViewRecommendation}
                      className="text-[11px] font-semibold text-gold hover:underline shrink-0"
                    >
                      查看推荐术数 →
                    </button>
                  </div>
                  <p className="text-xs text-ink leading-relaxed break-words">
                    {draft.clarified.confirmedQuestion}
                  </p>
                </div>
              )}
              <p className="text-[11px] text-inkMuted leading-relaxed">
                {activeCategory
                  ? `${activeCategory.manualHint}（可点击下方获取纯离线推荐，也可直接手选。）`
                  : "提示：可先花 1–2 轮离线理清问题并获取 1 首选 + 最多 2 备选推荐，也可直接带草稿去探索页手动选术数。"}
              </p>
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              data-testid="v5-start-clarify"
              onClick={onStartClarify}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-gold text-btnInk font-semibold text-sm shadow-sm flex items-center justify-center gap-2 btn-press hover:shadow-md"
            >
              <MessageSquareText className="w-4 h-4 shrink-0" />
              <span>{draft.clarified ? "重新梳理并更新推荐（最多 2 轮）" : "理清问题并获取推荐（最多 2 轮）"}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <button
              type="button"
              data-testid="v5-go-explore-with-draft"
              onClick={onGoExploreWithDraft}
              className="sm:w-auto min-h-[46px] px-4 py-2.5 rounded-2xl bg-obsidian border border-gold/45 hover:border-gold text-gold text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 btn-press"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>{hasDraft ? "带问题去探索 · 手动选术数" : "去探索页手动选术数"}</span>
            </button>
            <button
              type="button"
              data-testid="v5-enter-pro-from-hero"
              onClick={onSwitchToPro}
              className="sm:w-auto min-h-[46px] px-4 py-2.5 rounded-2xl bg-obsidian border border-line hover:border-gold/60 text-ink text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 btn-press"
            >
              <Layers className="w-4 h-4 text-gold shrink-0" />
              <span>直接进专业模式</span>
            </button>
          </div>
        </div>
      </section>

      {/* Six Question Categories */}
      <section className="space-y-3" aria-label="六类问题入口">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <span className="w-1 h-4 rounded-full bg-gold" aria-hidden="true" />
            <h3 className="font-cn-serif text-sm sm:text-base font-bold tracking-wider text-ink">
              六类常见问事
            </h3>
          </div>
          <span className="text-[11px] text-inkMuted">点选带入草稿 · 手动择术</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {GUIDE_QUESTION_CATEGORIES.map((cat) => {
            const selected = draft.categoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`v5-category-${cat.id}`}
                aria-pressed={selected}
                onClick={() => onSelectCategory(cat.id, true)}
                className={`text-left rounded-2xl border p-3.5 transition-colors btn-press min-w-0 ${
                  selected
                    ? "bg-gold/12 border-gold shadow-sm"
                    : "bg-panel border-line hover:border-gold/55"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-7 h-7 rounded-lg font-cn-serif font-bold text-xs flex items-center justify-center shrink-0 border ${
                      selected
                        ? "bg-gold text-btnInk border-gold"
                        : "bg-obsidian text-gold border-gold/30"
                    }`}
                  >
                    {cat.sealChar}
                  </span>
                  <span className="font-cn-serif text-sm font-bold text-ink truncate">
                    {cat.label}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-inkMuted leading-relaxed line-clamp-2">
                  {cat.shortDesc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Common Shortcuts (4 core entry tools) */}
      <section className="space-y-3" aria-label="常用术数入口">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <span className="w-1 h-4 rounded-full bg-gold" aria-hidden="true" />
            <h3 className="font-cn-serif text-sm sm:text-base font-bold tracking-wider text-ink">
              常用入口
            </h3>
          </div>
          <button
            type="button"
            onClick={onGoExploreWithDraft}
            className="text-xs text-gold hover:underline font-medium"
          >
            查看全部 41 项 →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {HOME_COMMON_SHORTCUTS.map((item) => (
            <button
              key={item.skillId}
              type="button"
              data-testid={`v5-shortcut-${item.skillId}`}
              onClick={() => onOpenShortcutSkill(item.skillId)}
              className="group text-left rounded-2xl bg-panel border border-line hover:border-gold/60 p-3.5 shadow-sm btn-press min-w-0 space-y-2"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-8 h-8 rounded-xl bg-obsidian border border-gold/35 text-gold font-cn-serif font-bold text-sm flex items-center justify-center shrink-0"
                >
                  {item.sealChar}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-obsidian border border-line text-inkMuted truncate">
                  {item.tag}
                </span>
              </div>
              <div className="min-w-0">
                <div className="font-cn-serif text-sm font-bold text-ink truncate group-hover:text-gold transition-colors">
                  {item.shortTitle}
                </div>
                <div className="text-[11px] text-inkMuted truncate mt-0.5">{item.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Continue Last Exploration (Honest real history only) */}
      <section className="space-y-3" aria-label="继续上次探索">
        <div className="flex items-baseline justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <span className="w-1 h-4 rounded-full bg-gold" aria-hidden="true" />
            <h3 className="font-cn-serif text-sm sm:text-base font-bold tracking-wider text-ink">
              继续上次探索
            </h3>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onGoArchive}
              className="text-xs text-gold hover:underline font-medium"
            >
              全部档案 ({history.length})
            </button>
          )}
        </div>

        {latestReport ? (
          <div
            data-testid="v5-continue-card"
            className="rounded-2xl bg-panel border border-line p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-cn-serif text-sm font-bold text-gold truncate">
                  {latestReport.skillName}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-obsidian border border-line text-inkMuted">
                  {latestReport.aiInterpreted ? "已 AI 解读" : "已生成盘面与提示词"}
                </span>
              </div>
              <p className="text-xs text-ink truncate">
                {latestReport.question?.trim() ? `所问：${latestReport.question}` : "未填写具体问题"}
              </p>
              <div className="text-[11px] text-inkMuted">
                {new Date(latestReport.createdAt).toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              data-testid="v5-continue-resume-btn"
              onClick={() => onOpenReport(latestReport)}
              className="shrink-0 min-h-[42px] px-4 py-2 rounded-xl bg-gold text-btnInk text-xs font-semibold flex items-center justify-center gap-1.5 btn-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>继续查看</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="v5-continue-empty"
            className="rounded-2xl bg-panel/70 border border-dashed border-line p-4 flex items-start gap-3 text-xs text-inkMuted leading-relaxed"
          >
            <History className="w-4 h-4 text-gold shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="font-medium text-ink">暂无历史探索记录</div>
              <p>
                完成一次离线排盘或占卜后，系统会仅在当前浏览器本地保存原盘、问题与提示词，方便下次继续查看与追问。
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Calm Offline Reassurance Footer */}
      <div className="rounded-2xl bg-panel/60 border border-line/80 px-4 py-3 flex items-start gap-2.5 text-xs text-inkMuted leading-relaxed">
        <Sparkles className="w-4 h-4 text-gold shrink-0 mt-0.5" />
        <p>
          无需账号与 API Key，即可离线完成全部 41 项排盘、查核古籍出处与复制提示词；如需内置 AI 解读，可在「我的 → AI 模型」中按需配置个人密钥。
        </p>
      </div>
    </div>
  );
};
