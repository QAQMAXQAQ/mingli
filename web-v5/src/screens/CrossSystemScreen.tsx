import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  User,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { AdvancedCastOptions } from "../components/AdvancedCastOptions";
import { computeDailyTransitInfo } from "../components/DailyTransitBar";
import {
  getPalaceDirectionForMountain,
  TWENTY_FOUR_MOUNTAINS,
  XUANKONG_PERIOD_YEAR_RANGES,
} from "../engines/chinese/xuankongEngine";
import {
  parseStrictCalendarDate,
  ZERI_EVENT_TYPES,
  ZERI_MAX_SCAN_DAYS,
} from "../engines/chinese/zeriEngine";
import { getSkillDisplayName } from "../registry/moduleAliasesV5";
import { executeCrossSystemOffline } from "../services/crossSystemExecutor";
import {
  buildCrossSystemDraftFingerprint,
  createInitialCrossSystemCalcInputs,
  CROSS_SYSTEM_MODULE_CONTRACTS,
  getSelectionInputRequirements,
  validateCrossSystemInputs,
  validateXuankongInput,
  validateZeriInput,
  type CrossSystemCalcInputs,
} from "../services/crossSystemInputValidator";
import {
  removeCrossSystemSlot,
  replaceCrossSystemSlot,
} from "../services/crossSystemRecommender";
import { interpretChartOrCastDirect } from "../services/llmClient";
import type {
  BirthProfile,
  CrossSystemEvidenceCard,
  CrossSystemMode,
  CrossSystemSlotSpec,
  ReportGuideContext,
  ReportSession,
  SmartCrossSystemPlan,
  ToneMode,
} from "../types";

const SYSTEMS = [
  { id: "bazi", label: "四柱八字", tag: "问真细盘" },
  { id: "ziwei", label: "紫微斗数", tag: "吉真飞星" },
  { id: "qizheng-siyu", label: "七政四余", tag: "果老星宗" },
  { id: "western-astro", label: "西洋星座", tag: "行运流日" },
  { id: "vedic-core", label: "印度吠陀", tag: "恒星大运" },
  { id: "vedic-career", label: "吠陀事业十宫", tag: "职业专题" },
  { id: "vedic-love", label: "吠陀婚恋七宫", tag: "情感专题" },
  { id: "vedic-prashna", label: "吠陀即时卜卦", tag: "古典/KP249" },
  { id: "qimen-forecast", label: "奇门遁甲", tag: "时空策断" },
  { id: "liuyao-divination", label: "六爻纳甲", tag: "即时占断" },
  { id: "meihua-yishu", label: "梅花易数", tag: "体用速断" },
  { id: "tarot", label: "塔罗流日牌", tag: "直觉指引" },
  { id: "lenormand", label: "雷诺曼牌", tag: "三/五/九牌" },
  { id: "numerology", label: "生命灵数", tag: "九宫流年" },
  { id: "mayan-tzolkin", label: "玛雅历", tag: "五大神谕" },
  { id: "human-design", label: "人类图", tag: "类型权威" },
  { id: "xiuyao-hehun", label: "宿曜合婚", tag: "双人宿缘" },
  { id: "vedic-synastry", label: "吠陀双人合盘", tag: "双盘对照" },
  { id: "zeri-huangli", label: "传统择日", tag: "实填起止" },
  { id: "xuankong-feixing", label: "玄空飞星", tag: "实测坐向" },
  { id: "heluo-lishu", label: "河洛理数", tag: "前后天卦" },
  { id: "jinkoujue", label: "金口诀", tag: "四位速断" },
  { id: "xiaochengtu", label: "小成图九宫", tag: "阖辟往来" },
  { id: "huangji-jingshi", label: "皇极经世", tag: "元会值年" },
  { id: "yanqin", label: "演禽宿课", tag: "二十八宿" },
];

const PRESETS = [
  { name: "五维命盘全合参", ids: ["bazi", "ziwei", "qizheng-siyu", "western-astro", "vedic-core"] },
  { name: "今日流日全盘扫描", ids: ["bazi", "ziwei", "western-astro", "qizheng-siyu", "tarot"] },
  { name: "重大决策占卜合参", ids: ["bazi", "ziwei", "qimen-forecast", "liuyao-divination", "tarot"] },
];

const CROSS_MODES: ReadonlyArray<{ id: CrossSystemMode; label: string; desc: string }> = [
  { id: "independent_then_compare", label: "先分章再对照", desc: "先逐体系列证据，末尾整理共识与分歧（不造结论）" },
  { id: "independent_only", label: "仅分章不对照", desc: "仅各体系独立分章与古籍，不做末尾对照" },
  { id: "divergence_focus", label: "重点拆解分歧", desc: "先独立推演，再深挖分歧来源与核验条件" },
  { id: "focused_cross", label: "聚焦专题交叉", desc: "紧扣所问专题做逐体系分析与专题对照" },
];

const RESTRICTED_STANDALONE_COUNT = Object.values(CROSS_SYSTEM_MODULE_CONTRACTS).filter(
  (c) => c.supportScope === "restricted_standalone_only"
).length;

function formatProfileCoordSummary(p: BirthProfile, includeTimeAndCoords: boolean): string {
  if (!includeTimeAndCoords) {
    return `${p.name}（公历 ${p.solar_date} · 仅用出生日期）`;
  }
  const latStr = `${Math.abs(p.latitude).toFixed(2)}°${p.latitude >= 0 ? "N" : "S"}`;
  const lonStr = `${Math.abs(p.longitude).toFixed(2)}°${p.longitude >= 0 ? "E" : "W"}`;
  const dstTag =
    p.dst_preference === "earlier"
      ? " · 重叠第一次"
      : p.dst_preference === "later"
      ? " · 重叠第二次"
      : "";
  return `${p.name}（${p.solar_date} ${p.time_str} · ${p.city} · ${latStr}, ${lonStr} · ${p.timezone}${dstTag}）`;
}

interface Props {
  profile: BirthProfile;
  profiles?: BirthProfile[];
  defaultTone: ToneMode;
  initialQuestion?: string;
  initialSmartPlan?: SmartCrossSystemPlan | null;
  guideContext?: ReportGuideContext;
  onFallbackSingleSkill?: (skillId: string, question: string) => void;
  onOpenProfilesModal?: () => void;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

export const CrossSystemScreen: React.FC<Props> = ({
  profile,
  profiles = [],
  defaultTone,
  initialQuestion = "",
  initialSmartPlan = null,
  guideContext,
  onFallbackSingleSkill,
  onOpenProfilesModal,
  onBack,
  onComplete,
}) => {
  const allProfiles = useMemo(
    () => (profiles.length > 0 ? profiles : [profile]),
    [profiles, profile]
  );

  const [smartPlan, setSmartPlan] = useState<SmartCrossSystemPlan | null>(initialSmartPlan);
  const [manualOverrideMode, setManualOverrideMode] = useState<boolean>(!initialSmartPlan);
  const [selected, setSelected] = useState<string[]>(() =>
    initialSmartPlan && initialSmartPlan.slots.length >= 2
      ? initialSmartPlan.slots.map((s) => s.skillId)
      : PRESETS[0].ids
  );
  const [crossMode, setCrossMode] = useState<CrossSystemMode>(
    initialSmartPlan?.defaultCrossMode ?? "independent_then_compare"
  );
  const [question, setQuestion] = useState(
    initialQuestion || initialSmartPlan?.confirmedQuestion || ""
  );
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lockedSummary, setLockedSummary] = useState("");
  const [systemsListExpanded, setSystemsListExpanded] = useState(true);

  // 甲方（本人）与乙方（对方）独立选择状态，严格允许自由切换并在同人时明确阻止
  const [profileAId, setProfileAId] = useState<string>(profile.id);
  const [partnerProfileId, setPartnerProfileId] = useState<string>(() => {
    const other = allProfiles.find((p) => p.id !== profile.id);
    return other ? other.id : "";
  });

  // Sync profileAId if active profile changes externally or deleted
  useEffect(() => {
    if (!allProfiles.some((p) => p.id === profileAId)) {
      setProfileAId(profile.id);
    }
  }, [allProfiles, profile.id, profileAId]);

  // If partnerProfileId was empty and a 2nd distinct profile was just added in Archive/Settings, auto-select it cleanly
  useEffect(() => {
    if (partnerProfileId && !allProfiles.some((p) => p.id === partnerProfileId)) {
      const other = allProfiles.find((p) => p.id !== profileAId);
      setPartnerProfileId(other ? other.id : "");
    } else if (!partnerProfileId) {
      const other = allProfiles.find((p) => p.id !== profileAId);
      if (other) setPartnerProfileId(other.id);
    }
  }, [allProfiles, profileAId, partnerProfileId]);

  const [calcInputs, setCalcInputs] = useState<CrossSystemCalcInputs>(() =>
    createInitialCrossSystemCalcInputs(new Date().getFullYear(), {
      city: profile.city,
      latitude: profile.latitude,
      longitude: profile.longitude,
    })
  );

  const profileA = useMemo(
    () => allProfiles.find((p) => p.id === profileAId) || profile,
    [allProfiles, profileAId, profile]
  );
  const partnerProfile = useMemo(
    () => allProfiles.find((p) => p.id === partnerProfileId) || null,
    [allProfiles, partnerProfileId]
  );

  const activeSlots: CrossSystemSlotSpec[] = useMemo(
    () => (!manualOverrideMode && smartPlan ? smartPlan.slots : []),
    [manualOverrideMode, smartPlan]
  );

  const effectiveSelected = useMemo(
    () => (!manualOverrideMode && smartPlan ? smartPlan.slots.map((s) => s.skillId) : selected),
    [manualOverrideMode, smartPlan, selected]
  );

  const reqs = useMemo(
    () => getSelectionInputRequirements(effectiveSelected),
    [effectiveSelected]
  );

  const isSamePersonSelected = Boolean(
    reqs.usesPartner && partnerProfile && partnerProfile.id === profileA.id
  );

  const xuankongLiveCheck = useMemo(
    () => (reqs.needsXuankong ? validateXuankongInput(calcInputs.xuankong, question) : null),
    [reqs.needsXuankong, calcInputs.xuankong, question]
  );

  const zeriLiveCheck = useMemo(
    () => (reqs.needsZeri ? validateZeriInput(calcInputs.zeri) : null),
    [reqs.needsZeri, calcInputs.zeri]
  );

  const zeriSpanDays = useMemo(() => {
    const s = parseStrictCalendarDate(calcInputs.zeri.startDate);
    const e = parseStrictCalendarDate(calcInputs.zeri.endDate);
    if (!s || !e) return null;
    return Math.round((e.utcMs - s.utcMs) / 86400000) + 1;
  }, [calcInputs.zeri.startDate, calcInputs.zeri.endDate]);

  // 完整草稿指纹：问题、双方档案内容、选中体系、合参模式或任意计算输入变动都会立即失效旧锁定盘
  const currentDraftKey = useMemo(
    () =>
      buildCrossSystemDraftFingerprint({
        question:
          question.trim() ||
          "请按选中体系分别独立分析我的核心格局与近期关键节点，再做横向对照与可核实建议",
        selectedIds: effectiveSelected,
        crossMode,
        manualOverrideMode,
        profileA,
        partnerProfile: reqs.usesPartner ? partnerProfile : null,
        calcInputs,
      }),
    [
      question,
      effectiveSelected,
      crossMode,
      manualOverrideMode,
      profileA,
      partnerProfile,
      reqs.usesPartner,
      calcInputs,
    ]
  );

  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const lockedDraftRef = useRef<{
    key: string;
    reportId: string;
    createdAt: string;
    today: string;
    tInfo: ReturnType<typeof computeDailyTransitInfo>;
    evidenceCards: CrossSystemEvidenceCard[];
    ctx: Record<string, unknown>;
    offlineMd: string;
  } | null>(null);

  const resetLockedDraft = () => {
    lockedDraftRef.current = null;
    setLockedSummary("");
  };

  // 一旦问题/档案内容/双方/计算输入变更，立刻撤销旧锁定草稿，杜绝复用旧盘
  useEffect(() => {
    if (lockedDraftRef.current && lockedDraftRef.current.key !== currentDraftKey) {
      resetLockedDraft();
    }
  }, [currentDraftKey]);

  const toggleSystem = (id: string) => {
    resetLockedDraft();
    setSelected((prev) =>
      prev.includes(id)
        ? prev.length > 2
          ? prev.filter((x) => x !== id)
          : prev
        : prev.length < 6
        ? [...prev, id]
        : prev
    );
  };

  const handleSmartReplaceSlot = (slotId: string, nextSkillId: string) => {
    if (!smartPlan) return;
    resetLockedDraft();
    const updated = replaceCrossSystemSlot(smartPlan, slotId, nextSkillId, {
      excludedSkillIds: smartPlan.excludedSkillIds,
      effectiveMaterials: smartPlan.effectiveMaterials,
    });
    setSmartPlan(updated);
    setSelected(updated.slots.map((s) => s.skillId));
  };

  const handleSmartRemoveSlot = (slotId: string) => {
    if (!smartPlan) return;
    resetLockedDraft();
    const updated = removeCrossSystemSlot(smartPlan, slotId);
    setSmartPlan(updated);
    if (updated.slots.length >= 2) {
      setSelected(updated.slots.map((s) => s.skillId));
    }
  };

  const handleResetSmartPlan = () => {
    if (!initialSmartPlan) return;
    resetLockedDraft();
    setSmartPlan(initialSmartPlan);
    setManualOverrideMode(false);
    setSelected(initialSmartPlan.slots.map((s) => s.skillId));
    setCrossMode(initialSmartPlan.defaultCrossMode);
  };

  const handleRun = async (withAi: boolean, forceRecast = false) => {
    setError("");
    const q =
      question.trim() ||
      "请按选中体系分别独立分析我的核心格局与近期关键节点，再做横向对照与可核实建议";

    const validation = validateCrossSystemInputs({
      selectedIds: effectiveSelected,
      question: q,
      profileA,
      partnerProfile: reqs.usesPartner ? partnerProfile : null,
      calcInputs,
      minSystems: 2,
    });
    if (!validation.ok) {
      setError(validation.errors.join("；"));
      return;
    }

    const reqId = ++reqSeqRef.current;
    if (forceRecast) {
      resetLockedDraft();
    }
    setLoading(true);
    try {
      let draft = lockedDraftRef.current?.key === currentDraftKey ? lockedDraftRef.current : null;

      if (!draft) {
        const executed = await executeCrossSystemOffline({
          selectedIds: effectiveSelected,
          question: q,
          profileA,
          partnerProfile: reqs.usesPartner ? partnerProfile : null,
          calcInputs,
          crossMode,
          manualOverrideMode,
          smartPlan,
          activeSlots,
        });
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;

        // S0-Baseline immutable safeguard: preserve 1200-char cap on bazi/ziwei summaries
        const guardedCards = executed.evidenceCards.map((c) =>
          c.system_id === "bazi" || c.system_id === "ziwei"
            ? { ...c, summary_zh: c.summary_zh.slice(0, 1200) }
            : c
        );
        const guardedCtx = { ...executed.ctx, evidence_cards: guardedCards };

        draft = {
          key: currentDraftKey,
          reportId: `cross_${Date.now()}`,
          createdAt: new Date().toISOString(),
          today: executed.today,
          tInfo: executed.tInfo,
          evidenceCards: guardedCards,
          ctx: guardedCtx,
          offlineMd: executed.offlineMd,
        };
        // B04 / V5-S5.1: 仅当问题/档案内容/双方/计算输入完全一致时锁定原盘与报告 ID，供 AI 失败重试
        lockedDraftRef.current = draft;
        setLockedSummary(`多盘合参（${guardedCards.length} 体系 · 报告 ID ${draft.reportId}）`);
      }

      let md = draft.offlineMd;
      let aiDone = false;
      if (withAi) {
        md = await interpretChartOrCastDirect({
          skillId: "cross-system",
          skillName: `多盘合参（${draft.evidenceCards.map((c) => c.system_name.split("（")[0]).join("+")}）`,
          question: q,
          contextJson: draft.ctx,
          tone,
          crossSystemMode: crossMode,
          transitDate: draft.today,
          transitScope: "single_day",
        });
        aiDone = true;
      }

      // S1-RET-03 / S5.1: 用户中途返回离开页面后，迟到响应严禁抢回报告
      if (!mountedRef.current || reqId !== reqSeqRef.current) return;
      resetLockedDraft();

      const resolvedGuideContext: ReportGuideContext | undefined =
        !manualOverrideMode && smartPlan
          ? {
              source: "s5_smart_cross",
              originalQuestion: guideContext?.originalQuestion || smartPlan.originalQuestion || q,
              confirmedQuestion: q,
              track: guideContext?.track,
              timeHorizon: guideContext?.timeHorizon,
              subjectType: guideContext?.subjectType,
              recommendationReason: smartPlan.summary,
              missingMaterials: smartPlan.missingMaterials,
              negatedTopics: guideContext?.negatedTopics,
              excludedSkillIds: smartPlan.excludedSkillIds,
              confirmedAt: guideContext?.confirmedAt,
              smartCrossPlanSummary: {
                scenarioType: smartPlan.scenarioType,
                title: smartPlan.title,
                defaultCrossMode: crossMode,
                roles: smartPlan.slots.map((s) => ({
                  skillId: s.skillId,
                  skillName: s.skillName,
                  chapterTitle: s.chapterTitle,
                  responsibility: s.responsibility,
                  timeScaleLabel: s.timeScaleLabel,
                })),
              },
            }
          : guideContext;

      onComplete({
        id: draft.reportId,
        createdAt: draft.createdAt,
        skillId: "cross-system",
        skillName:
          !manualOverrideMode && smartPlan
            ? `智能合参（${draft.evidenceCards.map((c) => c.system_name.split("（")[0]).join("+")}）`
            : `多盘合参（${draft.evidenceCards.length} 体系联动）`,
        tone,
        question: q,
        contextJson: draft.ctx,
        readingMarkdown: md,
        aiInterpreted: aiDone,
        imagesBase64: [],
        analysisDate: draft.today,
        analysisScope: "single_day",
        guideContext: resolvedGuideContext,
        promptWorkspace: {
          tone,
          ruleMode: "matched",
          tScope: "single_day",
          includeClassics: true,
          includeSkillQuotes: false,
          question: q,
          crossSystemMode: crossMode,
        },
        history: [],
      });
    } catch (e) {
      if (mountedRef.current && reqId === reqSeqRef.current) setError((e as Error).message);
    } finally {
      if (mountedRef.current && reqId === reqSeqRef.current) setLoading(false);
    }
  };

  const hasExtraCalcControls =
    reqs.needsLiuyao ||
    reqs.needsQimen ||
    reqs.needsMeihua ||
    reqs.needsTarot ||
    reqs.needsLenormand ||
    reqs.needsJinkoujue ||
    reqs.needsXiaochengtu ||
    reqs.needsHuangjiJingshi ||
    reqs.needsYanqin;

  return (
    <div data-testid="v5-cross-system-screen" className="min-h-screen bg-obsidian pb-24 animate-page-enter">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3.5 safe-top">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label="返回"
            onClick={onBack}
            className="p-2 rounded-xl bg-panel border border-line text-ink btn-press shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-ink truncate">
              {!manualOverrideMode && smartPlan ? "智能合参 · 分章独立工作台" : "多盘合参 · 跨术数联动工作台"}
            </h1>
            <p className="text-xs text-inkMuted truncate">分体系独立推演 · 实测输入校验 · 可选共识与分歧对照</p>
          </div>
        </div>
        {initialSmartPlan && (
          <button
            type="button"
            data-testid="v5-s5-wb-toggle-manual"
            onClick={() => {
              resetLockedDraft();
              setManualOverrideMode((v) => !v);
            }}
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-panel border border-gold/40 text-[11px] font-semibold text-gold shrink-0 btn-press"
          >
            {manualOverrideMode ? "切回智能方案" : "手动自由勾选"}
          </button>
        )}
      </header>

      <div className="p-4 max-w-xl mx-auto space-y-4">
        {/* V5-S5 Smart Plan Workbench View (supports inline replace, cancel, single-skill fallback) */}
        {!manualOverrideMode && smartPlan ? (
          <section
            data-testid="v5-s5-workbench-plan"
            className="rounded-2xl bg-panel border border-gold/45 p-4 space-y-3 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <span className="text-[11px] font-semibold text-gold">智能合参分章方案（可随时替换或取消）</span>
                <h2 className="font-cn-serif text-sm sm:text-base font-bold text-ink">{smartPlan.title}</h2>
              </div>
              {initialSmartPlan && (
                <button
                  type="button"
                  onClick={handleResetSmartPlan}
                  className="text-[11px] text-inkMuted hover:text-gold inline-flex items-center gap-1 shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>恢复默认</span>
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {smartPlan.slots.map((slot, idx) => {
                const otherIds = new Set(
                  smartPlan.slots.filter((s) => s.slotId !== slot.slotId).map((s) => s.skillId)
                );
                const repls = slot.replacementSkillIds.filter((id) => !otherIds.has(id));
                return (
                  <div
                    key={slot.slotId}
                    data-testid={`v5-s5-wb-slot-${slot.slotId}`}
                    data-skill-id={slot.skillId}
                    className="rounded-xl bg-obsidian border border-line p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-gold">
                          分章 {idx + 1} · {slot.chapterTitle}
                        </div>
                        <div className="font-cn-serif text-sm font-bold text-ink">{slot.skillName}</div>
                      </div>
                      <button
                        type="button"
                        data-testid={`v5-s5-wb-remove-${slot.slotId}`}
                        onClick={() => handleSmartRemoveSlot(slot.slotId)}
                        className="min-h-[30px] px-2 py-0.5 rounded-lg bg-panel border border-line text-[11px] text-inkMuted hover:text-ink shrink-0 btn-press"
                      >
                        取消此分章
                      </button>
                    </div>
                    <p className="text-ink leading-relaxed">
                      <strong className="text-gold font-medium">职责：</strong>
                      {slot.responsibility}
                    </p>
                    <p className="text-inkMuted">
                      <strong className="text-ink font-medium">时间尺度：</strong>
                      {slot.timeScaleLabel}
                    </p>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[11px] text-ink font-medium">输入：</span>
                      {slot.requiredInputs.map((inp) => (
                        <span
                          key={inp}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-panel border border-line/80 text-inkMuted"
                        >
                          {inp}
                        </span>
                      ))}
                    </div>
                    {repls.length > 0 && !smartPlan.exclusiveMode && (
                      <div className="pt-1.5 border-t border-line/70 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-inkMuted inline-flex items-center gap-1">
                          <RefreshCw className="w-3 h-3 text-gold" />
                          <span>替换：</span>
                        </span>
                        {repls.slice(0, 4).map((cid) => (
                          <button
                            key={cid}
                            type="button"
                            data-testid={`v5-s5-wb-replace-${slot.slotId}-${cid}`}
                            onClick={() => handleSmartReplaceSlot(slot.slotId, cid)}
                            className="min-h-[28px] px-2 py-0.5 rounded-lg bg-panel border border-line hover:border-gold text-[11px] text-ink btn-press"
                          >
                            {getSkillDisplayName(cid)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {smartPlan.slots.length < 2 && (
              <div
                data-testid="v5-s5-wb-single-fallback"
                className="rounded-xl bg-obsidian border border-gold/40 p-3 space-y-2 text-xs"
              >
                <p className="text-ink">
                  {smartPlan.slots.length === 1
                    ? `当前仅留 1 项体系「${smartPlan.slots[0].skillName}」，可改以单术数排盘，或恢复合参组合。`
                    : "已取消全部分章，可恢复合参组合或切换手动自选。"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {smartPlan.slots.length === 1 && onFallbackSingleSkill && (
                    <button
                      type="button"
                      data-testid="v5-s5-wb-go-single"
                      onClick={() => onFallbackSingleSkill(smartPlan.slots[0].skillId, question.trim())}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gold text-btnInk font-semibold text-xs inline-flex items-center gap-1 btn-press"
                    >
                      <span>改为单术数「{smartPlan.slots[0].skillName}」</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetSmartPlan}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-panel border border-line text-ink text-xs btn-press"
                  >
                    恢复合参组合
                  </button>
                </div>
              </div>
            )}

            {smartPlan.missingMaterials.length > 0 && (
              <div className="rounded-xl bg-obsidian/70 border border-line p-2.5 text-[11px] text-inkMuted space-y-1">
                <div className="font-semibold text-gold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>资料核对提醒（严禁跨体系补数据）</span>
                </div>
                {smartPlan.missingMaterials.map((m, i) => (
                  <p key={i}>• {m}</p>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* 3 Legacy One-tap Presets (100% preserved) */}
            <div>
              <label className="block text-xs text-inkMuted mb-1.5">一键合参模板</label>
              <div className="grid grid-cols-3 gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      resetLockedDraft();
                      setSelected(p.ids);
                    }}
                    className="py-2.5 px-2 rounded-xl bg-panel border border-line hover:border-gold text-xs font-semibold text-ink btn-press"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Free Multi-select 2-6 Systems (with collapsible fold + selected count summary) */}
            <div className="rounded-2xl bg-panel border border-line p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-gold flex items-center gap-1.5 min-w-0">
                  <Layers className="w-4 h-4 shrink-0" />
                  <span className="truncate">勾选联动体系（已选 {selected.length}/6，至少 2 个）</span>
                </span>
                <button
                  type="button"
                  data-testid="v5-s5-systems-fold-toggle"
                  onClick={() => setSystemsListExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-obsidian border border-line hover:border-gold text-[11px] text-inkMuted hover:text-gold shrink-0 btn-press"
                >
                  <span>{systemsListExpanded ? "收起列表" : `展开全部 ${SYSTEMS.length} 项`}</span>
                  {systemsListExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {!systemsListExpanded && (
                <div
                  data-testid="v5-s5-systems-collapsed-summary"
                  className="flex flex-wrap gap-1.5 pt-0.5"
                >
                  {selected.map((id) => {
                    const meta = SYSTEMS.find((s) => s.id === id);
                    return (
                      <span
                        key={id}
                        className="px-2 py-1 rounded-lg bg-gold/15 border border-gold/40 text-xs font-semibold text-gold"
                      >
                        {meta?.label || id}
                      </span>
                    );
                  })}
                </div>
              )}
              {systemsListExpanded && (
                <div className="grid grid-cols-2 gap-2">
                  {SYSTEMS.map((s) => {
                    const active = selected.includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        data-testid={`v5-s5-sys-chip-${s.id}`}
                        onClick={() => toggleSystem(s.id)}
                        className={`p-2.5 rounded-xl border text-left flex items-center justify-between btn-press ${
                          active ? "border-gold bg-gold/15 text-ink" : "border-line bg-obsidian text-inkMuted"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold">{s.label}</div>
                          <div className="text-[10px] opacity-75">{s.tag}</div>
                        </div>
                        {active && <Check className="w-4 h-4 text-gold shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-inkMuted leading-relaxed pt-1 border-t border-line/60">
                仅展示已通过输入/证据/提示词核验的 {SYSTEMS.length} 项合参术数；其余 {RESTRICTED_STANDALONE_COUNT} 项（含暂缓的命宇综合、视觉识图、生时校准及专项藏经阁术数）不支持占位合参，请前往探索页独立使用。
              </p>
            </div>
          </>
        )}

        {/* 甲方档案选择器（仅在选中体系依赖出生资料或占卜地点时显示） */}
        {(reqs.usesBirthDate || reqs.needsPrashna) && (
          <div
            data-testid="v5-s5-profile-a-box"
            className="rounded-2xl bg-panel border border-line p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-gold flex items-center gap-1.5">
                <User className="w-4 h-4 shrink-0" />
                <span>
                  {reqs.usesPartner
                    ? "甲方档案（本人）"
                    : reqs.usesBirthDate
                    ? "本人出生档案（仅用于本命/生辰分章）"
                    : "当前起问地点参考（仅用于印度即时盘经纬时区，不使用生辰）"}
                </span>
              </span>
              {onOpenProfilesModal && (
                <button
                  type="button"
                  data-testid="v5-s5-open-profiles-btn"
                  onClick={onOpenProfilesModal}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-obsidian border border-gold/40 text-[11px] text-gold font-medium btn-press"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>新增/管理档案</span>
                </button>
              )}
            </div>
            <select
              data-testid="v5-s5-profile-a-select"
              value={profileA.id}
              onChange={(e) => {
                resetLockedDraft();
                setProfileAId(e.target.value);
              }}
              aria-label="选择甲方档案"
              className="w-full min-h-[40px] rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
            >
              {allProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatProfileCoordSummary(p, reqs.usesBirthTime || reqs.usesBirthCoords || reqs.needsPrashna)}
                </option>
              ))}
            </select>
            <div className="text-[11px] text-inkMuted">
              {reqs.usesBirthDate
                ? `实际传入参数：${formatProfileCoordSummary(profileA, reqs.usesBirthTime || reqs.usesBirthCoords)}`
                : `仅传入起问地坐标：${profileA.city}（${profileA.latitude.toFixed(2)}°, ${profileA.longitude.toFixed(2)}° · ${profileA.timezone}）`}
            </div>
          </div>
        )}

        {/* 乙方档案选择器（严格仅双人合盘分章使用；列出全部档案并在同人时明确阻止） */}
        {reqs.usesPartner && (
          <div
            data-testid="v5-s5-partner-profile-box"
            className="rounded-2xl bg-panel border border-gold/40 p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-gold flex items-center gap-1.5">
                <Users className="w-4 h-4 shrink-0" />
                <span>乙方档案（仅限双人合盘分章，绝不泄漏给无关体系）</span>
              </div>
              {onOpenProfilesModal && (
                <button
                  type="button"
                  onClick={onOpenProfilesModal}
                  className="text-[11px] text-gold underline shrink-0"
                >
                  去新增对方
                </button>
              )}
            </div>
            <select
              data-testid="v5-s5-partner-profile-select"
              value={partnerProfileId}
              onChange={(e) => {
                resetLockedDraft();
                setPartnerProfileId(e.target.value);
              }}
              aria-label="选择对方档案"
              className="w-full min-h-[40px] rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
            >
              <option value="">-- 请选择另一位获授权档案 --</option>
              {allProfiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === profileA.id ? "[同甲方·禁止合盘] " : ""}
                  {formatProfileCoordSummary(p, reqs.usesPartnerTimeCoords)}
                </option>
              ))}
            </select>
            {isSamePersonSelected && (
              <div
                data-testid="v5-s5-same-person-error"
                className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-2.5 text-[11px] text-[#c83e37] font-medium"
              >
                双人合盘禁止选择同一档案作为甲乙双方，请切换另一位获授权档案或前往档案页新增对方生辰。
              </div>
            )}
            {!partnerProfile && allProfiles.length < 2 && (
              <p className="text-inkMuted leading-relaxed">
                当前档案列表中仅有本人档案（{profileA.name}）。请点击右上角「去新增对方」添加获授权档案，或取消双人合盘分章。
              </p>
            )}
            {partnerProfile && !isSamePersonSelected && (
              <div className="text-[11px] text-inkMuted">
                乙方独立传入参数：{formatProfileCoordSummary(partnerProfile, reqs.usesPartnerTimeCoords)}
              </div>
            )}
          </div>
        )}

        {/* 玄空飞星实测必填参数区（绝不默认九运或午向，缺失与矛盾立即提示并阻止） */}
        {reqs.needsXuankong && (
          <section
            data-testid="v5-s5-xuankong-inputs"
            className="rounded-2xl bg-panel border border-gold/45 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center gap-1.5 font-semibold text-gold">
              <Compass className="w-4 h-4 shrink-0" />
              <span>玄空飞星实测参数（必填 · 绝不默认九运或午向）</span>
            </div>

            <div>
              <label className="block text-[11px] text-inkMuted mb-1.5">
                1. 建筑落成或大修元运（必填，8运=2004–2023，9运=2024–2043）
              </label>
              <div className="grid grid-cols-9 gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => (
                  <button
                    key={p}
                    type="button"
                    data-testid={`v5-s5-xk-period-${p}`}
                    aria-pressed={calcInputs.xuankong.period === p}
                    onClick={() =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        xuankong: { ...prev.xuankong, period: p },
                      }))
                    }
                    className={`py-2 rounded-lg text-xs font-semibold border btn-press ${
                      calcInputs.xuankong.period === p
                        ? "bg-gold text-btnInk border-gold"
                        : "bg-obsidian border-line text-inkMuted hover:text-ink"
                    }`}
                  >
                    {p}运
                  </button>
                ))}
              </div>
              {calcInputs.xuankong.period !== null && (
                <div className="text-[11px] text-inkMuted mt-1">
                  已选：{XUANKONG_PERIOD_YEAR_RANGES[calcInputs.xuankong.period]?.label}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="v5-s5-xk-facing-select" className="block text-[11px] text-inkMuted mb-1.5">
                2. 实测二十四山坐向（必填 · 坐南朝北对应向首 壬/子/癸，坐北朝南对应向首 丙/午/丁）
              </label>
              <select
                id="v5-s5-xk-facing-select"
                data-testid="v5-s5-xk-facing-select"
                value={calcInputs.xuankong.facingMountain}
                onChange={(e) =>
                  setCalcInputs((prev) => ({
                    ...prev,
                    xuankong: { ...prev.xuankong, facingMountain: e.target.value },
                  }))
                }
                className="w-full min-h-[40px] rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
              >
                <option value="">-- 请选择实测二十四山坐向（未填将阻止排盘） --</option>
                {TWENTY_FOUR_MOUNTAINS.map((m) => {
                  const sitDir = getPalaceDirectionForMountain(m.opposite);
                  const faceDir = getPalaceDirectionForMountain(m.name);
                  return (
                    <option key={m.name} value={m.name}>
                      坐{m.opposite}向{m.name}（坐{sitDir}朝{faceDir} · {m.yuanLong}元龙）
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-inkMuted mb-1">落成年份（选填校验）</label>
                <input
                  type="number"
                  data-testid="v5-s5-xk-build-year"
                  value={calcInputs.xuankong.buildYear}
                  onChange={(e) =>
                    setCalcInputs((prev) => ({
                      ...prev,
                      xuankong: { ...prev.xuankong, buildYear: e.target.value },
                    }))
                  }
                  placeholder="如 2016"
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
              <div>
                <label className="block text-[10px] text-inkMuted mb-1">向首度数（选填校验）</label>
                <input
                  type="number"
                  step="0.5"
                  data-testid="v5-s5-xk-compass-deg"
                  value={calcInputs.xuankong.compassDegree}
                  onChange={(e) =>
                    setCalcInputs((prev) => ({
                      ...prev,
                      xuankong: { ...prev.xuankong, compassDegree: e.target.value },
                    }))
                  }
                  placeholder="0–359.9°"
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
              <div>
                <label className="block text-[10px] text-inkMuted mb-1">流年飞星年份</label>
                <input
                  type="number"
                  data-testid="v5-s5-xk-annual-year"
                  value={calcInputs.xuankong.annualYear}
                  onChange={(e) =>
                    setCalcInputs((prev) => ({
                      ...prev,
                      xuankong: { ...prev.xuankong, annualYear: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
            </div>

            {xuankongLiveCheck && !xuankongLiveCheck.ok && (
              <div
                data-testid="v5-s5-xk-validation-error"
                className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-2.5 text-[11px] text-[#c83e37] space-y-1"
              >
                {xuankongLiveCheck.errors.map((err, i) => (
                  <p key={i}>• {err}</p>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 传统择日必填参数区（绝不默认签约或今天起 30 天，绝不静默截断起止区间） */}
        {reqs.needsZeri && (
          <section
            data-testid="v5-s5-zeri-inputs"
            className="rounded-2xl bg-panel border border-gold/45 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center gap-1.5 font-semibold text-gold">
              <Calendar className="w-4 h-4 shrink-0" />
              <span>传统择日真实参数（必填 · 绝不默认签约或今天 30 天）</span>
            </div>

            <div>
              <label className="block text-[11px] text-inkMuted mb-1.5">1. 选择真实择吉事项（必选）</label>
              <div className="flex flex-wrap gap-1.5">
                {ZERI_EVENT_TYPES.map((ev) => (
                  <button
                    key={ev}
                    type="button"
                    data-testid={`v5-s5-zeri-event-${ev}`}
                    aria-pressed={calcInputs.zeri.eventType === ev}
                    onClick={() =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        zeri: { ...prev.zeri, eventType: ev },
                      }))
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs border btn-press ${
                      calcInputs.zeri.eventType === ev
                        ? "bg-gold text-btnInk border-gold font-semibold"
                        : "bg-obsidian border-line text-inkMuted hover:text-ink"
                    }`}
                  >
                    {ev}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-inkMuted mb-1">2. 起始日期（必填）</label>
                <input
                  type="date"
                  data-testid="v5-s5-zeri-start-date"
                  value={calcInputs.zeri.startDate}
                  onChange={(e) =>
                    setCalcInputs((prev) => ({
                      ...prev,
                      zeri: { ...prev.zeri, startDate: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
              <div>
                <label className="block text-[11px] text-inkMuted mb-1">
                  3. 结束日期（必填 · 含首尾 ≤ {ZERI_MAX_SCAN_DAYS} 天）
                </label>
                <input
                  type="date"
                  data-testid="v5-s5-zeri-end-date"
                  value={calcInputs.zeri.endDate}
                  onChange={(e) =>
                    setCalcInputs((prev) => ({
                      ...prev,
                      zeri: { ...prev.zeri, endDate: e.target.value },
                    }))
                  }
                  className="w-full rounded-xl bg-obsidian border border-line px-2.5 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
            </div>

            {zeriSpanDays !== null && zeriSpanDays >= 1 && zeriSpanDays <= ZERI_MAX_SCAN_DAYS && (
              <div className="text-[11px] text-inkMuted">
                当前扫描范围共 <strong className="text-gold">{zeriSpanDays}</strong> 天（精确按起止日期扫描，绝不静默扩缩或截断）。
              </div>
            )}

            {zeriLiveCheck && !zeriLiveCheck.ok && (
              <div
                data-testid="v5-s5-zeri-validation-error"
                className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-2.5 text-[11px] text-[#c83e37] space-y-1"
              >
                {zeriLiveCheck.errors.map((err, i) => (
                  <p key={i}>• {err}</p>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 印度即时卜卦模式区（古典 Prashna vs KP 1-249 严格隔离） */}
        {reqs.needsPrashna && (
          <section
            data-testid="v5-s5-prashna-inputs"
            className="rounded-2xl bg-panel border border-line p-3.5 space-y-2.5 text-xs"
          >
            <div className="font-semibold text-gold">印度吠陀即时卜卦模式（古典与 KP 1–249 严格隔离）</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="v5-s5-prashna-classical"
                onClick={() =>
                  setCalcInputs((prev) => ({
                    ...prev,
                    vedicPrashna: { ...prev.vedicPrashna, mode: "classical" },
                  }))
                }
                className={`py-2 rounded-xl border text-xs btn-press ${
                  calcInputs.vedicPrashna.mode === "classical"
                    ? "bg-gold/15 border-gold text-gold font-semibold"
                    : "bg-obsidian border-line text-inkMuted"
                }`}
              >
                古典即时提问盘
              </button>
              <button
                type="button"
                data-testid="v5-s5-prashna-kp249"
                onClick={() =>
                  setCalcInputs((prev) => ({
                    ...prev,
                    vedicPrashna: { ...prev.vedicPrashna, mode: "kp249" },
                  }))
                }
                className={`py-2 rounded-xl border text-xs btn-press ${
                  calcInputs.vedicPrashna.mode === "kp249"
                    ? "bg-gold/15 border-gold text-gold font-semibold"
                    : "bg-obsidian border-line text-inkMuted"
                }`}
              >
                KP 1–249 报数卜卦
              </button>
            </div>
            {calcInputs.vedicPrashna.mode === "kp249" && (
              <input
                type="number"
                min={1}
                max={249}
                data-testid="v5-s5-prashna-kp-input"
                value={calcInputs.vedicPrashna.kpNumber}
                onChange={(e) =>
                  setCalcInputs((prev) => ({
                    ...prev,
                    vedicPrashna: { ...prev.vedicPrashna, kpNumber: e.target.value },
                  }))
                }
                placeholder="请输入 1–249 之间的整数报数（如 42）"
                className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
              />
            )}
          </section>
        )}

        {/* 其他起卦/牌阵/年份真实计算参数区（仅展示当前已选术数的可配项） */}
        {hasExtraCalcControls && (
          <section
            data-testid="v5-s5-calc-extras"
            className="rounded-2xl bg-panel border border-line p-3.5 space-y-3 text-xs"
          >
            <div className="font-semibold text-gold">已选术数排盘 / 起卦参数（修改任一项即自动重算新盘）</div>

            {reqs.needsLiuyao && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">六爻纳甲起卦方式</div>
                <div className="flex gap-1.5">
                  {(["random", "manual"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, liuyao: { ...prev.liuyao, mode: m } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.liuyao.mode === m
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {m === "random" ? "三币真随机" : "手动输入 6 爻"}
                    </button>
                  ))}
                </div>
                {calcInputs.liuyao.mode === "manual" && (
                  <input
                    value={calcInputs.liuyao.manualInput}
                    onChange={(e) =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        liuyao: { ...prev.liuyao, manualInput: e.target.value },
                      }))
                    }
                    placeholder="自下而上输入 6 个 6/7/8/9（如 7,8,9,7,8,6）"
                    className="w-full rounded-xl bg-obsidian border border-line px-3 py-1.5 text-xs text-ink outline-none focus:border-gold"
                  />
                )}
              </div>
            )}

            {reqs.needsQimen && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">奇门遁甲起局方式</div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "random", label: "随机活时" },
                      { id: "time", label: "当前正时" },
                      { id: "number", label: "报数活局" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, qimen: { ...prev.qimen, mode: m.id } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.qimen.mode === m.id
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {calcInputs.qimen.mode === "number" && (
                  <input
                    value={calcInputs.qimen.manualInput}
                    onChange={(e) =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        qimen: { ...prev.qimen, manualInput: e.target.value },
                      }))
                    }
                    placeholder="输入报数正整数（如 9 或 9,5,3）"
                    className="w-full rounded-xl bg-obsidian border border-line px-3 py-1.5 text-xs text-ink outline-none focus:border-gold"
                  />
                )}
              </div>
            )}

            {reqs.needsMeihua && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">梅花易数起卦方式</div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "random", label: "随机报数" },
                      { id: "time", label: "当下时间" },
                      { id: "number", label: "手动报数" },
                      { id: "text", label: "汉字起卦" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, meihua: { ...prev.meihua, mode: m.id } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.meihua.mode === m.id
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {(calcInputs.meihua.mode === "number" || calcInputs.meihua.mode === "text") && (
                  <input
                    value={calcInputs.meihua.manualInput}
                    onChange={(e) =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        meihua: { ...prev.meihua, manualInput: e.target.value },
                      }))
                    }
                    placeholder={
                      calcInputs.meihua.mode === "number"
                        ? "输入 2–3 个正整数（如 18, 25）"
                        : "输入起卦汉字（如 顺遂）"
                    }
                    className="w-full rounded-xl bg-obsidian border border-line px-3 py-1.5 text-xs text-ink outline-none focus:border-gold"
                  />
                )}
              </div>
            )}

            {reqs.needsTarot && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">塔罗牌阵</div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "single", label: "单牌指引" },
                      { id: "three", label: "三牌阵" },
                      { id: "diamond", label: "五牌钻石阵" },
                    ] as const
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, tarot: { spread: sp.id } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.tarot.spread === sp.id
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {reqs.needsLenormand && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">雷诺曼牌阵</div>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: "three", label: "三牌连读" },
                      { id: "five", label: "五牌十字" },
                      { id: "nine", label: "九宫格" },
                    ] as const
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, lenormand: { spread: sp.id } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.lenormand.spread === sp.id
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {reqs.needsJinkoujue && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">金口诀立课方式</div>
                <div className="flex gap-1.5">
                  {(["random", "time", "number"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, jinkoujue: { ...prev.jinkoujue, mode: m } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.jinkoujue.mode === m
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {m === "random" ? "随机活时" : m === "time" ? "当前正时" : "报数立课"}
                    </button>
                  ))}
                </div>
                {calcInputs.jinkoujue.mode === "number" && (
                  <input
                    value={calcInputs.jinkoujue.manualInput}
                    onChange={(e) =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        jinkoujue: { ...prev.jinkoujue, manualInput: e.target.value },
                      }))
                    }
                    placeholder="输入正整数（如 18）"
                    className="w-full rounded-xl bg-obsidian border border-line px-3 py-1.5 text-xs text-ink outline-none focus:border-gold"
                  />
                )}
              </div>
            )}

            {reqs.needsXiaochengtu && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-inkMuted">小成图九宫起卦方式</div>
                <div className="flex gap-1.5">
                  {(["random", "time", "manual"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setCalcInputs((prev) => ({ ...prev, xiaochengtu: { ...prev.xiaochengtu, mode: m } }))
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                        calcInputs.xiaochengtu.mode === m
                          ? "bg-gold/15 border-gold text-gold font-semibold"
                          : "bg-obsidian border-line text-inkMuted"
                      }`}
                    >
                      {m === "random" ? "三币随机" : m === "time" ? "当下时辰" : "手动输入"}
                    </button>
                  ))}
                </div>
                {calcInputs.xiaochengtu.mode === "manual" && (
                  <input
                    value={calcInputs.xiaochengtu.manualInput}
                    onChange={(e) =>
                      setCalcInputs((prev) => ({
                        ...prev,
                        xiaochengtu: { ...prev.xiaochengtu, manualInput: e.target.value },
                      }))
                    }
                    placeholder="输入 6 位 6/7/8/9 或 上卦,下卦,动爻"
                    className="w-full rounded-xl bg-obsidian border border-line px-3 py-1.5 text-xs text-ink outline-none focus:border-gold"
                  />
                )}
              </div>
            )}

            {reqs.needsHuangjiJingshi && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-inkMuted">皇极经世推演年份（公元 1–3000 年）</span>
                <input
                  type="number"
                  data-testid="v5-s5-huangji-year-input"
                  value={calcInputs.huangjiJingshi.targetYear}
                  onChange={(e) =>
                    setCalcInputs((prev) => ({
                      ...prev,
                      huangjiJingshi: { targetYear: e.target.value },
                    }))
                  }
                  className="w-24 text-center rounded-xl bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
            )}

            {reqs.needsYanqin && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-inkMuted mb-0.5">演禽占断日期（留空沿用高级起课/今日）</label>
                    <input
                      type="date"
                      value={calcInputs.yanqin.targetDate}
                      onChange={(e) =>
                        setCalcInputs((prev) => ({
                          ...prev,
                          yanqin: { ...prev.yanqin, targetDate: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-inkMuted mb-0.5">演禽占断时刻（留空沿用高级起课/当前）</label>
                    <input
                      type="time"
                      value={calcInputs.yanqin.timeStr}
                      onChange={(e) =>
                        setCalcInputs((prev) => ({
                          ...prev,
                          yanqin: { ...prev.yanqin, timeStr: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl bg-obsidian border border-line px-2 py-1.5 text-xs text-ink outline-none focus:border-gold"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Default-collapsed Advanced Cast Options shared across all divination / cast chapters */}
        {reqs.needsCastMoment && (
          <AdvancedCastOptions
            value={calcInputs.castAdvanced}
            onChange={(next) => {
              resetLockedDraft();
              setCalcInputs((prev) => ({ ...prev, castAdvanced: next }));
            }}
            defaultLocation={{
              city: profileA.city,
              latitude: profileA.latitude,
              longitude: profileA.longitude,
            }}
            locationAffectsChart={reqs.needsPrashna}
            title="高级起课设置（合参起课分章统一地点 / 日期时间 / 时区）"
          />
        )}

        {/* Consensus / Divergence Mode Selector */}
        <div className="rounded-2xl bg-panel border border-line p-3.5 space-y-2">
          <div className="text-xs font-semibold text-gold">合参对照模式（末尾共识/分歧可选，绝不强造结论）</div>
          <div className="grid grid-cols-2 gap-1.5">
            {CROSS_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`v5-s5-wb-mode-${m.id}`}
                aria-pressed={crossMode === m.id}
                onClick={() => {
                  resetLockedDraft();
                  setCrossMode(m.id);
                }}
                className={`p-2 rounded-xl border text-left btn-press ${
                  crossMode === m.id
                    ? "border-gold bg-gold/15 text-ink"
                    : "border-line bg-obsidian text-inkMuted hover:text-ink"
                }`}
              >
                <div className="text-xs font-semibold">{m.label}</div>
                <div className="text-[10px] opacity-80 leading-snug mt-0.5">{m.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={3}
          data-testid="v5-s5-question-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="输入你最想合参裁决的问题（如：近期适合换工作还是稳守？今年下半年重点防什么坑？）"
          className="w-full rounded-2xl bg-panel border border-line p-3.5 text-sm text-ink outline-none focus:border-gold"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTone("balanced")}
            className={`py-2.5 rounded-xl text-xs border ${tone === "balanced" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-panel text-inkMuted"}`}
          >
            平衡客观
          </button>
          <button
            type="button"
            onClick={() => setTone("brutal_honest")}
            className={`py-2.5 rounded-xl text-xs border ${tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-panel text-inkMuted"}`}
          >
            纯挑短板不画饼
          </button>
        </div>

        {error && (
          <div
            data-testid="v5-s5-error-banner"
            role="alert"
            className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37]"
          >
            {error}
          </div>
        )}

        {lockedSummary && (
          <div
            data-testid="v5-s5-locked-banner"
            className="rounded-xl bg-gold/10 border border-gold/40 p-3 text-xs text-ink space-y-2"
          >
            <div className="font-medium text-gold">已锁定本次合参证据包（同问题/同档案/同输入下 AI 重试不换盘）</div>
            <div className="text-inkMuted">{lockedSummary}</div>
            <button
              type="button"
              onClick={() => handleRun(false, true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-panel border border-gold/50 text-gold text-xs font-semibold btn-press"
            >
              重新生成合参盘
            </button>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleRun(false)}
              disabled={loading || effectiveSelected.length < 2}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-gold text-btnInk font-bold text-sm disabled:opacity-50 btn-press shadow-md"
            >
              <Zap className="w-4 h-4" />
              离线生成证据包
            </button>
            <button
              type="button"
              onClick={() => handleRun(true)}
              disabled={loading || effectiveSelected.length < 2}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-sm disabled:opacity-50 btn-press shadow-sm"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? "合参推演中..." : "AI 深度合参解读"}
            </button>
          </div>
          <p className="text-[11px] text-inkMuted text-center">
            推荐先离线生成分体系证据包，在报告页按模式预览并复制或预览后发送内置 AI。
          </p>
        </div>
      </div>
    </div>
  );
};
