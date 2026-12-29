import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Sparkles, Zap } from "lucide-react";
import { AdvancedCastOptions } from "../components/AdvancedCastOptions";
import { castJinkoujueOffline, type EngineResult } from "../engines/chinese/jinkoujueEngine";
import {
  calculateXuankongOffline,
  getPalaceDirectionForMountain,
  TWENTY_FOUR_MOUNTAINS,
  XUANKONG_PERIOD_YEAR_RANGES,
} from "../engines/chinese/xuankongEngine";
import { castLingqijingOffline } from "../engines/chinese/lingqijingEngine";
import { calculateHeluoOffline } from "../engines/chinese/heluoEngine";
import { calculateXiuyaoHehunOffline } from "../engines/chinese/xiuyaoHehunEngine";
import { calculateZeriOffline, ZERI_EVENT_TYPES, ZERI_MAX_SCAN_DAYS } from "../engines/chinese/zeriEngine";
import {
  validateXuankongInput,
  validateZeriInput,
} from "../services/crossSystemInputValidator";
import { castXiaochengtuOffline } from "../engines/chinese/xiaochengtuEngine";
import { castYapaiOffline } from "../engines/chinese/yapaiEngine";
import { calculateHuangjiJingshiOffline } from "../engines/chinese/huangjiJingshiEngine";
import { calculateHuangjiGuiceOffline } from "../engines/chinese/huangjiGuiceEngine";
import { castYanqinOffline } from "../engines/chinese/yanqinEngine";
import { castCeziOffline } from "../engines/chinese/ceziEngine";
import { drawLenormandOffline } from "../engines/world/lenormandEngine";
import { castRunesOffline } from "../engines/world/runesEngine";
import { castGeomancyOffline } from "../engines/world/geomancyEngine";
import { calculateNumerologyOffline } from "../engines/world/numerologyEngine";
import { calculateMayanTzolkinOffline } from "../engines/world/mayanTzolkinEngine";
import { calculateHumanDesignOffline } from "../engines/world/humanDesignEngine";
import { interpretChartOrCastDirect } from "../services/llmClient";
import type {
  BirthProfile,
  CastAdvancedState,
  ReportGuideContext,
  ReportSession,
  SkillMeta,
  ToneMode,
} from "../types";
import {
  createDefaultCastAdvancedState,
  toEngineCastParams,
  validateCastAdvancedState,
} from "../utils/castAdvancedUtils";
import { getDeviceToday } from "../utils/dateTime";
import { loadSkillFormState, saveSkillFormState } from "../utils/viewStateCache";

const CAST_MOMENT_SKILLS = new Set([
  "jinkoujue",
  "lingqijing",
  "xiaochengtu",
  "yapai-shenshu",
  "yanqin",
  "cezi",
  "lenormand",
  "runes",
  "geomancy",
]);

interface Props {
  skill: SkillMeta;
  profile: BirthProfile;
  profiles: BirthProfile[];
  defaultTone: ToneMode;
  initialQuestion?: string;
  guideContext?: ReportGuideContext;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

const LENORMAND_SPREAD_LABELS: Record<string, string> = {
  three: "三牌连读（因果脉络）",
  five: "五牌十字（全维剖析）",
  nine: "九宫格牌阵（全景推演）",
};

const RUNE_SPREAD_LABELS: Record<string, string> = {
  single: "单符神谕（当下核心）",
  three: "诺恩三女神（过/现/未）",
  five: "奥丁五符十字阵",
};

export const NewSystemsScreen: React.FC<Props> = ({
  skill,
  profile,
  profiles,
  defaultTone,
  initialQuestion = "",
  guideContext,
  onBack,
  onComplete,
}) => {
  const cached = loadSkillFormState<{
    question: string;
    tone: ToneMode;
    jkMode: "random" | "time" | "number";
    jkNum: string;
    xctMode: "random" | "time" | "manual";
    xctManual: string;
    ceziChars: string;
    period: number | null;
    facingMountain: string;
    buildYear: string;
    compassDegree: string;
    targetYear: number;
    zeriEvent: string;
    zeriStartDate: string;
    zeriEndDate: string;
    spread: string;
    castAdvanced?: CastAdvancedState;
  }>(skill.id, initialQuestion);
  const [question, setQuestion] = useState(cached?.question ?? initialQuestion);
  const [tone, setTone] = useState<ToneMode>(cached?.tone ?? defaultTone);
  const [castAdvanced, setCastAdvanced] = useState<CastAdvancedState>(
    () =>
      cached?.castAdvanced ??
      createDefaultCastAdvancedState({
        city: profile.city,
        latitude: profile.latitude,
        longitude: profile.longitude,
      })
  );
  const supportsCastMoment = CAST_MOMENT_SKILLS.has(skill.id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lockedSummary, setLockedSummary] = useState("");
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  const lockedDraftRef = useRef<{
    key: string;
    reportId: string;
    createdAt: string;
    offline: EngineResult;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Jinkoujue state
  const [jkMode, setJkMode] = useState<"random" | "time" | "number">(cached?.jkMode ?? "random");
  const [jkNum, setJkNum] = useState(cached?.jkNum ?? "");

  // Xiaochengtu & Cezi state (V4 Rare Shushu Treasury)
  const [xctMode, setXctMode] = useState<"random" | "time" | "manual">(cached?.xctMode ?? "random");
  const [xctManual, setXctManual] = useState(cached?.xctManual ?? "");
  const [ceziChars, setCeziChars] = useState(cached?.ceziChars ?? "明");

  // Xuankong state（严格要求：绝不默认九运或午向）
  const [period, setPeriod] = useState<number | null>(cached?.period ?? null);
  const [facingMountain, setFacingMountain] = useState<string>(cached?.facingMountain ?? "");
  const [buildYear, setBuildYear] = useState<string>(cached?.buildYear ?? "");
  const [compassDegree, setCompassDegree] = useState<string>(cached?.compassDegree ?? "");
  const [targetYear, setTargetYear] = useState(cached?.targetYear ?? new Date().getFullYear());

  // Zeri state（严格要求：绝不默认签约或今天起 30 天）
  const [zeriEvent, setZeriEvent] = useState<string>(cached?.zeriEvent ?? "");
  const [zeriStartDate, setZeriStartDate] = useState<string>(() => cached?.zeriStartDate ?? "");
  const [zeriEndDate, setZeriEndDate] = useState<string>(() => cached?.zeriEndDate ?? "");

  // Lenormand / Runes spread
  const [spread, setSpread] = useState<string>(cached?.spread ?? (skill.sub_options[0] || "three"));

  useEffect(() => {
    saveSkillFormState(skill.id, initialQuestion, {
      question,
      tone,
      jkMode,
      jkNum,
      xctMode,
      xctManual,
      ceziChars,
      period,
      facingMountain,
      buildYear,
      compassDegree,
      targetYear,
      zeriEvent,
      zeriStartDate,
      zeriEndDate,
      spread,
      castAdvanced,
    });
  }, [
    skill.id,
    initialQuestion,
    question,
    tone,
    jkMode,
    jkNum,
    xctMode,
    xctManual,
    ceziChars,
    period,
    facingMountain,
    buildYear,
    compassDegree,
    targetYear,
    zeriEvent,
    zeriStartDate,
    zeriEndDate,
    spread,
    castAdvanced,
  ]);

  // Profile A / B (for Heluo, Xiuyao, Numerology, Mayan, Human Design)
  const [profileAId, setProfileAId] = useState(profile.id);
  const [profileBId, setProfileBId] = useState(profiles[1]?.id || profile.id);
  const [customDateB, setCustomDateB] = useState("1996-08-18");
  const [customNameB, setCustomNameB] = useState("对方");
  const [useCustomB, setUseCustomB] = useState(profiles.length < 2);

  const selectedProfileA = profiles.find((p) => p.id === profileAId) || profile;
  const selectedProfileB: BirthProfile = useCustomB
    ? {
        ...profile,
        id: "temp_b",
        name: customNameB.trim() || "对方",
        solar_date: customDateB || "1996-08-18",
      }
    : profiles.find((p) => p.id === profileBId) || profile;

  const needsSingleProfile = ["heluo-lishu", "numerology", "mayan-tzolkin", "human-design", "huangji-guice"].includes(skill.id);
  const needsYear = ["xuankong-feixing", "heluo-lishu", "numerology", "huangji-jingshi"].includes(skill.id);

  const runEngine = (q: string): EngineResult => {
    const castParams = supportsCastMoment ? toEngineCastParams(castAdvanced) : null;
    const optionalOracleTime =
      castParams && castAdvanced.useCustomDateTime
        ? {
            timestamp: castParams.timestamp,
            cast_timezone: castParams.cast_timezone,
            dst_preference: castParams.dst_preference,
          }
        : {};
    switch (skill.id) {
      case "jinkoujue":
        return castJinkoujueOffline({
          question: q,
          cast_mode: jkMode,
          manual_input: jkNum,
          timestamp: castParams?.timestamp,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
      case "xuankong-feixing":
        return calculateXuankongOffline({
          question: q,
          period: period ?? undefined,
          facing_mountain: facingMountain || undefined,
          year: targetYear,
          strict: true,
        });
      case "lingqijing":
        return castLingqijingOffline({
          question: q,
          timestamp: castParams?.timestamp,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
      case "heluo-lishu":
        return calculateHeluoOffline({ profile: selectedProfileA, question: q, target_year: targetYear });
      case "xiuyao-hehun":
        return calculateXiuyaoHehunOffline({ profileA: selectedProfileA, profileB: selectedProfileB, question: q });
      case "zeri-huangli":
        return calculateZeriOffline({
          question: q,
          event_type: zeriEvent,
          start_date: zeriStartDate,
          end_date: zeriEndDate,
          strict: true,
        });
      case "lenormand":
        return drawLenormandOffline({
          question: q,
          spread: spread as "three" | "five" | "nine",
          ...optionalOracleTime,
        });
      case "runes":
        return castRunesOffline({
          question: q,
          spread: spread as "single" | "three" | "five",
          ...optionalOracleTime,
        });
      case "geomancy":
        return castGeomancyOffline({
          question: q,
          ...optionalOracleTime,
        });
      case "numerology":
        return calculateNumerologyOffline({ profile: selectedProfileA, question: q, target_year: targetYear });
      case "mayan-tzolkin":
        return calculateMayanTzolkinOffline({ profile: selectedProfileA, question: q });
      case "human-design":
        return calculateHumanDesignOffline({ profile: selectedProfileA, question: q });
      case "xiaochengtu":
        return castXiaochengtuOffline({
          question: q,
          cast_mode: xctMode,
          manual_input: xctManual,
          timestamp: castParams?.timestamp,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
      case "yapai-shenshu":
        return castYapaiOffline({
          question: q,
          timestamp: castParams?.timestamp,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
      case "huangji-jingshi":
        return calculateHuangjiJingshiOffline({ target_year: targetYear, question: q });
      case "huangji-guice":
        return calculateHuangjiGuiceOffline({ profile: selectedProfileA, question: q });
      case "yanqin":
        return castYanqinOffline({
          question: q,
          target_date: castParams?.castDate,
          time_str: castParams?.castTime,
          timestamp: !castParams?.castDate && !castParams?.castTime ? castParams?.timestamp : undefined,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
      case "cezi":
        return castCeziOffline({
          characters: ceziChars,
          question: q,
          timestamp: castParams?.timestamp,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
      default:
        return castLingqijingOffline({
          question: q,
          timestamp: castParams?.timestamp,
          cast_timezone: castParams?.cast_timezone,
          dst_preference: castParams?.dst_preference,
        });
    }
  };

  const currentDraftKey = JSON.stringify({
    skillId: skill.id,
    q: question.trim(),
    spread,
    jkMode,
    jkNum,
    xctMode,
    xctManual,
    ceziChars,
    period,
    facingMountain,
    buildYear,
    compassDegree,
    targetYear,
    zeriEvent,
    zeriStartDate,
    zeriEndDate,
    castAdvanced: supportsCastMoment ? castAdvanced : null,
    profileA: {
      id: selectedProfileA.id,
      name: selectedProfileA.name,
      gender: selectedProfileA.gender,
      solar_date: selectedProfileA.solar_date,
      time_str: selectedProfileA.time_str,
      latitude: selectedProfileA.latitude,
      longitude: selectedProfileA.longitude,
      timezone: selectedProfileA.timezone,
      dst_preference: selectedProfileA.dst_preference ?? null,
    },
    profileB: skill.id === "xiuyao-hehun" ? { id: selectedProfileB.id, name: selectedProfileB.name, solar_date: selectedProfileB.solar_date } : null,
    useCustomB,
  });

  useEffect(() => {
    if (lockedDraftRef.current && lockedDraftRef.current.key !== currentDraftKey) {
      lockedDraftRef.current = null;
      setLockedSummary("");
    }
  }, [currentDraftKey]);

  const handleSubmit = async (withAi: boolean, forceRecast = false) => {
    setError("");
    const q = question.trim() || `请为我做一份专业的${skill.name}分析与建议`;
    // B10: 宿曜合婚双方为同一档案时明确提示，不静默默认自己与自己
    if (skill.id === "xiuyao-hehun" && !useCustomB && selectedProfileA.id === selectedProfileB.id) {
      setError("合婚双方当前为同一档案，请切换对方档案或勾选手动填写对方生辰后再推演。");
      return;
    }
    if (skill.id === "xuankong-feixing") {
      const xkCheck = validateXuankongInput(
        {
          period,
          facingMountain,
          buildYear,
          compassDegree,
          annualYear: String(targetYear),
        },
        q
      );
      if (!xkCheck.ok) {
        setError(xkCheck.errors.join("；"));
        return;
      }
    }
    if (skill.id === "zeri-huangli") {
      const zrCheck = validateZeriInput({
        eventType: zeriEvent,
        startDate: zeriStartDate,
        endDate: zeriEndDate,
      });
      if (!zrCheck.ok) {
        setError(zrCheck.errors.join("；"));
        return;
      }
    }
    if (supportsCastMoment) {
      const advCheck = validateCastAdvancedState(castAdvanced, { requireValidCoords: true });
      if (!advCheck.ok) {
        setError(advCheck.errors.join("；"));
        return;
      }
    }
    const reqId = ++reqSeqRef.current;
    if (forceRecast) {
      lockedDraftRef.current = null;
      setLockedSummary("");
    }
    setLoading(true);
    try {
      let draft = lockedDraftRef.current?.key === currentDraftKey ? lockedDraftRef.current : null;
      if (!draft) {
        draft = {
          key: currentDraftKey,
          reportId: `sess_${Date.now()}`,
          createdAt: new Date().toISOString(),
          offline: runEngine(q),
        };
        // S1-RET-02 / S5.1: 锁定本次雷诺曼等随机起盘结果与报告 ID，AI 失败重试绝不重抽
        lockedDraftRef.current = draft;
        setLockedSummary(`${skill.name}（报告 ID ${draft.reportId}）`);
      }

      let readingMarkdown = draft.offline.offlineMarkdown;
      let aiInterpreted = false;

      if (withAi) {
        readingMarkdown = await interpretChartOrCastDirect({
          skillId: skill.id,
          skillName: skill.name,
          question: q,
          contextJson: draft.offline.contextJson,
          tone,
        });
        aiInterpreted = true;
      }

      // S1-RET-03 / S5.1: 若用户在首次请求途中返回卸载了页面，迟到响应严禁调用 onComplete 抢回报告
      if (!mountedRef.current || reqId !== reqSeqRef.current) return;
      lockedDraftRef.current = null;
      setLockedSummary("");
      onComplete({
        id: draft.reportId,
        createdAt: draft.createdAt,
        skillId: skill.id,
        skillName: skill.name,
        tone,
        question: q,
        contextJson: draft.offline.contextJson,
        readingMarkdown,
        aiInterpreted,
        imagesBase64: [],
        analysisDate: getDeviceToday(),
        analysisScope: "natal_only",
        guideContext,
        history: [],
      });
    } catch (e) {
      if (mountedRef.current && reqId === reqSeqRef.current) setError((e as Error).message);
    } finally {
      if (mountedRef.current && reqId === reqSeqRef.current) setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-obsidian pb-10 animate-page-enter">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3">
        <button type="button" aria-label="返回" onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-ink truncate">{skill.name}</h1>
          <p className="text-xs text-inkMuted truncate">{skill.description}</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        {/* Jinkoujue Mode */}
        {skill.id === "jinkoujue" && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
            <label className="text-xs font-medium text-gold block">立课方式</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "random", label: "随机活时" },
                { id: "time", label: "当前正时" },
                { id: "number", label: "报数立课" },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setJkMode(m.id)}
                  className={`py-2 rounded-xl text-xs border btn-press ${
                    jkMode === m.id ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {jkMode === "number" && (
              <input
                value={jkNum}
                onChange={(e) => setJkNum(e.target.value)}
                placeholder="输入任意正整数（如 18、66）"
                className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
              />
            )}
          </div>
        )}

        {/* Xiaochengtu Mode (V4) */}
        {skill.id === "xiaochengtu" && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
            <label className="text-xs font-medium text-gold block">小成图起卦方式</label>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: "random", label: "三币真随机" },
                { id: "time", label: "当下时辰卦" },
                { id: "manual", label: "手动输入" },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setXctMode(m.id)}
                  className={`py-2 rounded-xl text-xs border btn-press ${
                    xctMode === m.id ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {xctMode === "manual" && (
              <input
                value={xctManual}
                onChange={(e) => setXctManual(e.target.value)}
                placeholder="输入6位6/7/8/9爻数（如 789786）或上卦/下卦/动爻数字（如 1,8,3）"
                className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
              />
            )}
          </div>
        )}

        {/* Cezi Characters Input (V4) */}
        {skill.id === "cezi" && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
            <label className="text-xs font-medium text-gold block">请输入所测汉字（1–4 个汉字）</label>
            <input
              value={ceziChars}
              onChange={(e) => setCeziChars(e.target.value)}
              maxLength={8}
              placeholder="输入心中第一念汉字（如：明、通、安、进）"
              className="w-full rounded-xl bg-obsidian border border-line px-3 py-2.5 text-base font-cn-serif tracking-widest text-ink outline-none focus:border-gold"
            />
            <div className="flex flex-wrap gap-1.5">
              {["明", "通", "安", "成", "转机", "明德"].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setCeziChars(sample)}
                  className="px-2.5 py-1 rounded-lg bg-obsidian border border-line text-xs text-inkMuted hover:border-gold hover:text-gold"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Xuankong Feixing */}
        {skill.id === "xuankong-feixing" && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
            <div>
              <label className="text-xs font-medium text-gold block mb-2">
                建宅或大修元运（必填 · 8运=2004–2023，9运=2024–2043，绝不默认九运）
              </label>
              <div className="grid grid-cols-9 gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`py-2 rounded-lg text-xs font-semibold border ${
                      period === p ? "bg-gold text-btnInk border-gold" : "bg-obsidian border-line text-inkMuted"
                    }`}
                  >
                    {p}运
                  </button>
                ))}
              </div>
              {period !== null && (
                <div className="text-[11px] text-inkMuted mt-1">{XUANKONG_PERIOD_YEAR_RANGES[period]?.label}</div>
              )}
            </div>
            <div>
              <label className="text-xs font-medium text-gold block mb-2">
                选择实测二十四山向首（必填 · 绝不默认午向；坐南朝北对应向首 壬/子/癸）
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {TWENTY_FOUR_MOUNTAINS.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setFacingMountain(m.name)}
                    className={`py-1.5 px-1 rounded-lg text-xs border ${
                      facingMountain === m.name
                        ? "bg-gold/20 border-gold text-gold font-bold"
                        : "bg-obsidian border-line text-inkMuted"
                    }`}
                  >
                    坐{m.opposite}向{m.name}（朝{getPalaceDirectionForMountain(m.name)}）
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-inkMuted block mb-1">落成/大修年份（选填校验）</label>
                <input
                  type="number"
                  value={buildYear}
                  onChange={(e) => setBuildYear(e.target.value)}
                  placeholder="如 2016"
                  className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
              <div>
                <label className="text-[11px] text-inkMuted block mb-1">罗盘向首度数（选填校验）</label>
                <input
                  type="number"
                  step="0.5"
                  value={compassDegree}
                  onChange={(e) => setCompassDegree(e.target.value)}
                  placeholder="0–359.9°"
                  className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
                />
              </div>
            </div>
          </div>
        )}

        {/* Zeri Event Picker */}
        {skill.id === "zeri-huangli" && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
            <div>
              <label className="text-xs font-medium text-gold block mb-2">
                选择真实择吉事项（必选 · 绝不默认签约或开市）
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ZERI_EVENT_TYPES.map((ev) => (
                  <button
                    key={ev}
                    type="button"
                    onClick={() => setZeriEvent(ev)}
                    className={`px-3 py-1.5 rounded-xl text-xs border ${
                      zeriEvent === ev ? "bg-gold text-btnInk border-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                    }`}
                  >
                    {ev}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium text-gold block mb-1.5">起始日期（必填）</label>
                <input
                  type="date"
                  value={zeriStartDate}
                  onChange={(e) => setZeriStartDate(e.target.value)}
                  className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gold block mb-1.5">
                  结束日期（必填 · ≤ {ZERI_MAX_SCAN_DAYS} 天）
                </label>
                <input
                  type="date"
                  value={zeriEndDate}
                  onChange={(e) => setZeriEndDate(e.target.value)}
                  className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                />
              </div>
            </div>
          </div>
        )}

        {/* Lenormand / Runes Spread */}
        {(skill.id === "lenormand" || skill.id === "runes") && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-2.5">
            <label className="text-xs font-medium text-gold block">选择牌阵 / 符阵</label>
            <div className="space-y-1.5">
              {skill.sub_options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setSpread(opt)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs border btn-press ${
                    spread === opt ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                  }`}
                >
                  {skill.id === "lenormand" ? LENORMAND_SPREAD_LABELS[opt] || opt : RUNE_SPREAD_LABELS[opt] || opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Single Profile Picker */}
        {(needsSingleProfile || skill.id === "xiuyao-hehun") && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
            <label className="text-xs font-medium text-gold block">
              {skill.id === "xiuyao-hehun" ? "甲方生辰档案" : "选择命主档案"}
            </label>
            <select
              value={profileAId}
              onChange={(e) => setProfileAId(e.target.value)}
              className="w-full rounded-xl bg-obsidian border border-line px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.solar_date} {p.time_str} · {p.gender === "male" ? "男" : "女"}）
                </option>
              ))}
            </select>

            {skill.id === "xiuyao-hehun" && (
              <div className="pt-2 border-t border-line space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-gold">乙方生辰信息</label>
                  {profiles.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setUseCustomB((v) => !v)}
                      className="text-[11px] text-gold underline"
                    >
                      {useCustomB ? "改从已有档案选择" : "改为手动输入生日"}
                    </button>
                  )}
                </div>
                {useCustomB ? (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={customNameB}
                      onChange={(e) => setCustomNameB(e.target.value)}
                      placeholder="对方称呼"
                      className="rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                    />
                    <input
                      type="date"
                      value={customDateB}
                      onChange={(e) => setCustomDateB(e.target.value)}
                      className="rounded-xl bg-obsidian border border-line px-3 py-2 text-sm text-ink outline-none focus:border-gold"
                    />
                  </div>
                ) : (
                  <select
                    value={profileBId}
                    onChange={(e) => setProfileBId(e.target.value)}
                    className="w-full rounded-xl bg-obsidian border border-line px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}（{p.solar_date} · {p.gender === "male" ? "男" : "女"}）
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        )}

        {/* Target Year */}
        {needsYear && (
          <div className="rounded-2xl bg-panel border border-line p-4 flex items-center justify-between gap-3">
            <label className="text-xs font-medium text-gold">流年推演年份</label>
            <input
              type="number"
              value={targetYear}
              onChange={(e) => setTargetYear(Number(e.target.value) || new Date().getFullYear())}
              className="w-28 text-center rounded-xl bg-obsidian border border-line px-3 py-1.5 text-sm text-ink outline-none focus:border-gold"
            />
          </div>
        )}

        {/* Question */}
        <div className="rounded-2xl bg-panel border border-line p-4 space-y-2">
          <label className="text-xs font-medium text-gold block">占问 / 关注事项（选填）</label>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：近期事业合作是否顺利？下半年财务与感情如何把握？"
            className="w-full rounded-xl bg-obsidian border border-line p-3 text-sm text-ink outline-none focus:border-gold resize-none"
          />
        </div>

        {/* Default-collapsed Advanced Cast Settings for divination/cast systems */}
        {supportsCastMoment && (
          <AdvancedCastOptions
            value={castAdvanced}
            onChange={(next) => setCastAdvanced(next)}
            defaultLocation={{
              city: profile.city,
              latitude: profile.latitude,
              longitude: profile.longitude,
            }}
          />
        )}

        {/* Tone */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTone("balanced")}
            className={`py-2.5 rounded-xl text-xs border ${
              tone === "balanced" ? "border-gold bg-gold/15 text-gold font-semibold" : "border-line bg-panel text-inkMuted"
            }`}
          >
            平衡客观
          </button>
          <button
            type="button"
            onClick={() => setTone("brutal_honest")}
            className={`py-2.5 rounded-xl text-xs border ${
              tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold font-semibold" : "border-line bg-panel text-inkMuted"
            }`}
          >
            纯挑短板不画饼
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37]">{error}</div>
        )}

        {lockedSummary && (
          <div className="rounded-xl bg-gold/10 border border-gold/40 p-3 text-xs text-ink space-y-2">
            <div className="font-medium text-gold">已锁定本次起盘结果（AI 重试将沿用同一盘面与报告 ID）</div>
            <div className="text-inkMuted">{lockedSummary}</div>
            <button
              type="button"
              onClick={() => handleSubmit(false, true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-panel border border-gold/50 text-gold text-xs font-semibold btn-press"
            >
              重新起盘 / 抽牌
            </button>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-gold text-btnInk font-bold text-sm btn-press shadow-md"
            >
              <Zap className="w-4 h-4" />
              仅离线秒出盘
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-sm disabled:opacity-60 btn-press shadow-sm"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? "推演中..." : "起盘 + AI 深解"}
            </button>
          </div>
          <p className="text-[11px] text-inkMuted text-center">
            优先离线秒出盘并复制提示词；内置 AI 仅在手动点击且配置个人 API Key 时发起请求。
          </p>
        </div>
      </div>
    </div>
  );
};
