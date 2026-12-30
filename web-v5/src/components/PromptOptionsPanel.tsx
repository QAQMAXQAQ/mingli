import React, { useMemo, useState } from "react";
import { AlertTriangle, BookmarkPlus, Check, ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import {
  CITATION_MODE_OPTIONS,
  DEPTH_OPTIONS,
  detectPromptOptionConflict,
  EXPRESSION_OPTIONS,
  STANCE_OPTIONS,
} from "../services/promptWorkspaceUtils";
import {
  ALL_LIFE_DOMAIN_KEYS,
  LIFE_DOMAIN_SPECS,
  type PromptCapabilityResolution,
} from "../services/promptEnhancements";
import { rankDirectionsDynamically } from "../services/promptDirectionRanker";
export { rankDirectionsDynamically } from "../services/promptDirectionRanker";
import type {
  ClassicCitationMode,
  LifeDomainKey,
  PromptDepth,
  PromptExpression,
  PromptStance,
  UserPromptTemplate,
} from "../types";

interface Props {
  stance: PromptStance;
  expression: PromptExpression;
  depth: PromptDepth;
  citationMode: ClassicCitationMode;
  availableDirections: string[];
  selectedDirections: string[];
  capabilities: PromptCapabilityResolution;
  selectedDomains: LifeDomainKey[];
  isAutoDomains: boolean;
  includeFiveYearTrend: boolean;
  includeCoreAdvice: boolean;
  templates: UserPromptTemplate[];
  question?: string;
  skillId?: string;
  contextJson?: Record<string, unknown>;
  onChangeStance: (v: PromptStance) => void;
  onChangeExpression: (v: PromptExpression) => void;
  onChangeDepth: (v: PromptDepth) => void;
  onChangeCitationMode: (v: ClassicCitationMode) => void;
  onChangeDirections: (next: string[]) => void;
  onResetDirections: () => void;
  onChangeDomains: (next: LifeDomainKey[]) => void;
  onResetAutoDomains: () => void;
  onChangeIncludeFiveYearTrend: (v: boolean) => void;
  onChangeIncludeCoreAdvice: (v: boolean) => void;
  onSaveTemplate: (name: string) => void;
  onApplyTemplate: (tpl: UserPromptTemplate) => void;
  onDeleteTemplate: (id: string) => void;
}

export const PromptOptionsPanel: React.FC<Props> = ({
  stance,
  expression,
  depth,
  citationMode,
  availableDirections,
  selectedDirections,
  capabilities,
  selectedDomains,
  isAutoDomains,
  includeFiveYearTrend,
  includeCoreAdvice,
  templates,
  question,
  skillId,
  contextJson,
  onChangeStance,
  onChangeExpression,
  onChangeDepth,
  onChangeCitationMode,
  onChangeDirections,
  onResetDirections,
  onChangeDomains,
  onResetAutoDomains,
  onChangeIncludeFiveYearTrend,
  onChangeIncludeCoreAdvice,
  onSaveTemplate,
  onApplyTemplate,
  onDeleteTemplate,
}) => {
  const [tplName, setTplName] = useState("");
  const [styleExpanded, setStyleExpanded] = useState(false);
  const [directionsExpanded, setDirectionsExpanded] = useState(false);
  const [templatesExpanded, setTemplatesExpanded] = useState(false);
  const conflictMsg = detectPromptOptionConflict(expression, citationMode);

  const {
    ordered: rankedDirections,
    recommendedSet,
    ineligibleReasons,
    hasValidChartEvidence,
  } = useMemo(
    () =>
      rankDirectionsDynamically(
        availableDirections,
        question,
        contextJson,
        capabilities,
        skillId
      ),
    [availableDirections, question, contextJson, capabilities, skillId]
  );

  const compactDirectionsLimit = 4;
  const hiddenDirectionsCount = Math.max(0, rankedDirections.length - compactDirectionsLimit);
  const visibleDirections = directionsExpanded
    ? rankedDirections
    : rankedDirections.slice(0, compactDirectionsLimit);

  const stanceLabel = STANCE_OPTIONS.find((o) => o.id === stance)?.label || stance;
  const exprLabel = EXPRESSION_OPTIONS.find((o) => o.id === expression)?.label || expression;
  const depthLabel = DEPTH_OPTIONS.find((o) => o.id === depth)?.label || depth;
  const citeLabel = CITATION_MODE_OPTIONS.find((o) => o.id === citationMode)?.label || citationMode;

  const isHardBlockedDirection = (dir: string): boolean =>
    Boolean(ineligibleReasons[dir]) &&
    (skillId === "dayan-yijing" || skillId === "liuyao-divination") &&
    /动爻|变爻|变象|动变|变卦|之卦/.test(dir);

  const toggleDir = (dir: string) => {
    if (isHardBlockedDirection(dir) && !selectedDirections.includes(dir)) {
      return;
    }
    onChangeDirections(
      selectedDirections.includes(dir)
        ? selectedDirections.filter((d) => d !== dir)
        : [...selectedDirections, dir]
    );
  };

  const toggleDomain = (key: LifeDomainKey) => {
    const next = selectedDomains.includes(key)
      ? selectedDomains.filter((k) => k !== key)
      : [...selectedDomains, key];
    onChangeDomains(next);
  };

  return (
    <div className="space-y-3">
      {/* U04 / U06: 折叠收纳风格、表达、深度与古籍引用策略，默认展示已选摘要降低选择负担 */}
      <div className="rounded-2xl bg-panel border border-line p-3 space-y-2.5">
        <button
          type="button"
          data-testid="v5-prompt-style-fold-toggle"
          onClick={() => setStyleExpanded((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-ink">
              解读风格与引用设置
            </div>
            <div className="text-[11px] text-inkMuted truncate mt-0.5">
              已选：{stanceLabel} · {exprLabel} · {depthLabel} · {citeLabel}
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-gold font-medium shrink-0">
            <span>{styleExpanded ? "收起" : "调整"}</span>
            {styleExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </button>

        {conflictMsg && (
          <div role="alert" className="rounded-xl border p-2.5 text-xs alert-danger flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{conflictMsg}</span>
          </div>
        )}

        {styleExpanded && (
          <div data-testid="v5-prompt-style-fold-body" className="space-y-3 pt-2 border-t border-line/70">
            {/* U04: 独立解读立场 */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-inkMuted">解读立场（单选）</div>
              <div className="grid grid-cols-3 gap-1.5">
                {STANCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeStance(opt.id)}
                    className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs border btn-press ${
                      stance === opt.id
                        ? "border-gold bg-gold/15 text-gold font-semibold"
                        : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* U04: 独立表达方式 */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-inkMuted">表达方式（与立场独立生效）</div>
              <div className="flex flex-wrap gap-1.5">
                {EXPRESSION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeExpression(opt.id)}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs border btn-press ${
                      expression === opt.id
                        ? "border-gold bg-gold/15 text-gold font-semibold"
                        : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* U06: 四档详细程度 */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-inkMuted">详细程度（四档）</div>
              <div className="grid grid-cols-4 gap-1.5">
                {DEPTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDepth(opt.id)}
                    className={`min-h-[38px] px-1.5 py-1.5 rounded-xl text-xs border btn-press ${
                      depth === opt.id
                        ? "border-gold bg-gold/15 text-gold font-semibold"
                        : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 古籍引用模式 */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-inkMuted">古籍引用策略</div>
              <div className="grid grid-cols-3 gap-1.5">
                {CITATION_MODE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeCitationMode(opt.id)}
                    className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs border btn-press ${
                      citationMode === opt.id
                        ? "border-gold bg-gold/15 text-gold font-semibold"
                        : "border-line bg-obsidian text-inkMuted"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* V3: 仅本人出生本命综合盘面显示领域深度解析、运限前后5年走势与核心建议 */}
      {(capabilities.allowLifeDomains || capabilities.allowFiveYearTrend || capabilities.allowCoreAdvice) && (
        <div className="space-y-2.5 rounded-2xl bg-panel border border-gold/30 p-3">
          {capabilities.allowLifeDomains && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-ink">
                    领域深度解析（已选 {selectedDomains.length}/6）
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gold/10 text-gold border border-gold/25 shrink-0">
                    {isAutoDomains ? "随提问自动匹配" : "手动定制"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeDomains([...ALL_LIFE_DOMAIN_KEYS])}
                    className="text-gold underline"
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={onResetAutoDomains}
                    className="text-inkMuted underline"
                  >
                    自动匹配
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDomains([])}
                    className="text-inkMuted underline"
                  >
                    清空
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {LIFE_DOMAIN_SPECS.map((d) => {
                  const active = selectedDomains.includes(d.key);
                  return (
                    <button
                      key={d.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleDomain(d.key)}
                      className={`min-h-[38px] px-2 py-1 rounded-xl text-xs border btn-press ${
                        active
                          ? "border-gold bg-gold/15 text-gold font-semibold"
                          : "border-line bg-obsidian text-inkMuted"
                      }`}
                    >
                      {active ? `✓ ${d.label}` : d.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {(capabilities.allowFiveYearTrend || capabilities.allowCoreAdvice) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 border-t border-line/60">
              {capabilities.allowFiveYearTrend && (
                <label className="min-h-[38px] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-obsidian border border-line cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={includeFiveYearTrend}
                    onChange={(e) => onChangeIncludeFiveYearTrend(e.target.checked)}
                    className="w-4 h-4 accent-[#b85a3a] shrink-0"
                  />
                  <span className="text-ink">距今前后 5 年走势解读</span>
                </label>
              )}
              {capabilities.allowCoreAdvice && (
                <label className="min-h-[38px] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-obsidian border border-line cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={includeCoreAdvice}
                    onChange={(e) => onChangeIncludeCoreAdvice(e.target.checked)}
                    className="w-4 h-4 accent-[#b85a3a] shrink-0"
                  />
                  <span className="text-ink">核心建议与风险规避</span>
                </label>
              )}
            </div>
          )}
          {capabilities.timingUnavailableReason && (
            <div className="text-[11px] text-inkMuted leading-relaxed">
              {capabilities.timingUnavailableReason}
            </div>
          )}
          {capabilities.allowFiveYearTrend && capabilities.shortTermQuestionDetected && !includeFiveYearTrend && (
            <div className="text-[11px] text-inkMuted leading-relaxed">
              当前提问偏向单一短期事件，已默认聚焦当下；如需扩展前后 5 年走势可手动勾选。
            </div>
          )}
        </div>
      )}

      {/* U05: 专属分析方向多选（按问题+真实盘面动态排序，加粗少量推荐，推荐与已选清晰区分，用户取消不自动选回） */}
      {rankedDirections.length > 0 && (
        <div
          data-testid="v5-prompt-directions-box"
          className="space-y-2 rounded-2xl bg-panel border border-line p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink">
              分析方向（已选 {selectedDirections.length}/{rankedDirections.length}）
            </span>
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeDirections(rankedDirections.filter((d) => !isHardBlockedDirection(d)))}
                className="text-gold underline"
              >
                全选
              </button>
              <button type="button" onClick={() => onChangeDirections([])} className="text-inkMuted underline">
                清空
              </button>
              <button type="button" onClick={onResetDirections} className="text-inkMuted underline">
                恢复默认
              </button>
            </div>
          </div>
          <div className="text-[10px] text-inkMuted">
            {hasValidChartEvidence && recommendedSet.size > 0
              ? "加粗「推荐」按当前问题与实盘字段动态排序；勾选状态由你控制，取消后不会自动选回。"
              : "当前盘面缺少足够结构化依据，暂不自动标出推荐方向；你仍可按需手动勾选。"}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {visibleDirections.map((dir, idx) => {
              const active = selectedDirections.includes(dir);
              const isRec = recommendedSet.has(dir);
              const ineligibleReason = ineligibleReasons[dir];
              const hardBlocked = isHardBlockedDirection(dir) && !active;
              return (
                <button
                  key={dir}
                  type="button"
                  data-testid={`v5-prompt-dir-chip-${idx}`}
                  data-direction={dir}
                  data-recommended={isRec ? "true" : "false"}
                  data-ineligible={ineligibleReason ? "true" : "false"}
                  disabled={hardBlocked}
                  title={ineligibleReason || undefined}
                  aria-pressed={active}
                  onClick={() => toggleDir(dir)}
                  className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs border btn-press ${
                    hardBlocked
                      ? "border-line/60 bg-obsidian/50 text-inkMuted/60 opacity-60 cursor-not-allowed"
                      : active
                      ? "border-gold bg-gold/15 text-ink"
                      : isRec
                      ? "border-gold/40 bg-obsidian text-ink"
                      : "border-line bg-obsidian text-inkMuted"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                      active ? "bg-gold border-gold text-btnInk" : "border-line bg-panel"
                    }`}
                  >
                    {active && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className={isRec ? "font-bold text-ink" : active ? "font-medium text-ink" : ""}>
                    {dir}
                  </span>
                  {isRec && (
                    <span className="text-[9px] px-1 py-0.5 rounded bg-gold/20 text-gold font-bold leading-none shrink-0">
                      推荐
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {hiddenDirectionsCount > 0 && (
            <button
              type="button"
              data-testid="v5-prompt-directions-more-toggle"
              onClick={() => setDirectionsExpanded((v) => !v)}
              className="w-full min-h-[34px] rounded-xl bg-obsidian border border-line hover:border-gold/50 px-2.5 py-1 text-[11px] text-inkMuted hover:text-ink inline-flex items-center justify-center gap-1 btn-press"
            >
              {directionsExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5 text-gold" />
                  <span>收起其余 {hiddenDirectionsCount} 项方向</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5 text-gold" />
                  <span>展开全部 {rankedDirections.length} 项分析方向（还有 {hiddenDirectionsCount} 项）</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* U08: 个人模板（折叠收纳，显示已存数） */}
      <div className="rounded-2xl bg-panel border border-line p-3 space-y-2">
        <button
          type="button"
          data-testid="v5-prompt-templates-fold-toggle"
          onClick={() => setTemplatesExpanded((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left text-xs"
        >
          <span className="font-medium text-ink">
            个人偏好模板（已存 {templates.length} 个）
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-gold font-medium shrink-0">
            <span>{templatesExpanded ? "收起" : "管理"}</span>
            {templatesExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </button>
        {templatesExpanded && (
          <div data-testid="v5-prompt-templates-fold-body" className="space-y-2 pt-2 border-t border-line/70">
            <div className="flex items-center gap-1.5">
              <input
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="模板名（如：只讲缺点+古籍溯源）"
                className="flex-1 min-w-0 min-h-[38px] rounded-xl bg-obsidian border border-line px-2.5 py-1.5 text-xs text-ink outline-none focus:border-gold"
              />
              <button
                type="button"
                disabled={!tplName.trim()}
                onClick={() => {
                  if (!tplName.trim()) return;
                  onSaveTemplate(tplName.trim());
                  setTplName("");
                }}
                className="min-h-[38px] px-2.5 rounded-xl bg-gold text-btnInk text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-45 shrink-0 btn-press"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                存模板
              </button>
            </div>
            {templates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <div key={tpl.id} className="inline-flex items-center rounded-xl bg-obsidian border border-line overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onApplyTemplate(tpl)}
                      className="px-2.5 py-1.5 text-xs text-ink hover:text-gold"
                    >
                      {tpl.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`删除模板 ${tpl.name}`}
                      onClick={() => onDeleteTemplate(tpl.id)}
                      className="px-1.5 py-1.5 text-inkMuted hover:text-[var(--danger)] border-l border-line"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
