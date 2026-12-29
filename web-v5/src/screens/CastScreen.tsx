import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, Loader2, Zap } from "lucide-react";
import { AdvancedCastOptions } from "../components/AdvancedCastOptions";
import { castDivinationOffline } from "../engines/divinationEngine";
import { interpretChartOrCastDirect } from "../services/llmClient";
import {
  createDefaultCastAdvancedState,
  toEngineCastParams,
  validateCastAdvancedState,
} from "../utils/castAdvancedUtils";
import { loadSkillFormState, saveSkillFormState } from "../utils/viewStateCache";
import type {
  BirthProfile,
  CastAdvancedState,
  ReportGuideContext,
  ReportSession,
  SkillMeta,
  ToneMode,
} from "../types";

interface Props {
  skill: SkillMeta;
  profile?: BirthProfile;
  defaultTone: ToneMode;
  initialQuestion?: string;
  guideContext?: ReportGuideContext;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

export const CastScreen: React.FC<Props> = ({
  skill,
  profile,
  defaultTone,
  initialQuestion = "",
  guideContext,
  onBack,
  onComplete,
}) => {
  const defaultLoc = profile
    ? { city: profile.city, latitude: profile.latitude, longitude: profile.longitude }
    : undefined;
  const cached = loadSkillFormState<{
    question: string;
    subOption: string;
    timingMode: "random" | "time";
    manualInput: string;
    year: string;
    tone: ToneMode;
    castAdvanced?: CastAdvancedState;
  }>(skill.id, initialQuestion);
  const [question, setQuestion] = useState(cached?.question ?? initialQuestion);
  const [subOption, setSubOption] = useState(cached?.subOption ?? (skill.sub_options[0] || ""));
  const [timingMode, setTimingMode] = useState<"random" | "time">(cached?.timingMode ?? "random");
  const [manualInput, setManualInput] = useState(cached?.manualInput ?? "");
  const [year, setYear] = useState(cached?.year ?? String(new Date().getFullYear()));
  const [tone, setTone] = useState<ToneMode>(cached?.tone ?? defaultTone);
  const [castAdvanced, setCastAdvanced] = useState<CastAdvancedState>(
    () => cached?.castAdvanced ?? createDefaultCastAdvancedState(defaultLoc)
  );

  useEffect(() => {
    saveSkillFormState(skill.id, initialQuestion, {
      question,
      subOption,
      timingMode,
      manualInput,
      year,
      tone,
      castAdvanced,
    });
  }, [skill.id, initialQuestion, question, subOption, timingMode, manualInput, year, tone, castAdvanced]);
  const [castingAnim, setCastingAnim] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lockedSummary, setLockedSummary] = useState("");
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  const lockedDraftRef = useRef<{
    key: string;
    reportId: string;
    createdAt: string;
    offline: ReturnType<typeof castDivinationOffline>;
  } | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const hasTimingModeSwitch = ["qimen-forecast", "xiaoliuren-divination", "liuren-skill"].includes(skill.id);
  const supportsCastMoment = skill.id !== "taiyi-skill";

  const handleCast = async (withAi: boolean, forceRecast = false) => {
    setError("");
    if (supportsCastMoment) {
      const advCheck = validateCastAdvancedState(castAdvanced, { requireValidCoords: true });
      if (!advCheck.ok) {
        setError(advCheck.errors.join("；"));
        return;
      }
    }
    const reqId = ++reqSeqRef.current;
    const castParams = supportsCastMoment ? toEngineCastParams(castAdvanced) : null;
    const draftKey = JSON.stringify({
      skillId: skill.id,
      subOption,
      timingMode,
      manualInput,
      year,
      castParams,
    });
    if (forceRecast) {
      lockedDraftRef.current = null;
      setLockedSummary("");
    }
    const existing = lockedDraftRef.current?.key === draftKey ? lockedDraftRef.current : null;
    if (!existing) {
      setCastingAnim(true);
    }
    setLoading(true);
    try {
      const q = question.trim() || "请分析此事当前趋势与建议";
      let draft = existing;
      if (!draft) {
        await new Promise((r) => setTimeout(r, 850));
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        setCastingAnim(false);
        draft = {
          key: draftKey,
          reportId: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          offline: castDivinationOffline({
            skill_id: skill.id,
            question: q,
            intent: skill.id === "liuyao-divination" ? subOption : undefined,
            purpose: skill.id === "qimen-forecast" ? subOption : undefined,
            cast_mode:
              skill.id === "meihua-yishu"
                ? subOption
                : hasTimingModeSwitch
                ? timingMode
                : "auto",
            manual_input: manualInput.trim() || undefined,
            year: skill.id === "taiyi-skill" ? Number(year) || new Date().getFullYear() : undefined,
            timestamp: castParams?.timestamp,
            cast_timezone: castParams?.cast_timezone,
            dst_preference: castParams?.dst_preference,
          }),
        };
        lockedDraftRef.current = draft;
        setLockedSummary(`${skill.name}（报告 ID ${draft.reportId}）`);
      }

      let md = draft.offline.offlineMarkdown;
      let aiDone = false;
      if (withAi) {
        md = await interpretChartOrCastDirect({
          skillId: skill.id,
          question: q,
          contextJson: draft.offline.contextJson,
          tone,
        });
        aiDone = true;
      }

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
        readingMarkdown: md,
        aiInterpreted: aiDone,
        imagesBase64: [],
        guideContext,
        history: [],
      });
    } catch (e) {
      if (mountedRef.current && reqId === reqSeqRef.current) setError((e as Error).message);
    } finally {
      if (mountedRef.current && reqId === reqSeqRef.current) {
        setCastingAnim(false);
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-obsidian pb-24 animate-page-enter">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/90 backdrop-blur border-b border-line px-4 py-3.5">
        <button type="button" aria-label="返回" onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-ink">{skill.name}</h1>
          <p className="text-xs text-inkMuted">{skill.category_label} · 本地离线起卦</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto animate-fade-up">
        {castingAnim && (
          <div className="rounded-3xl bg-panel border-2 border-gold/40 p-6 flex flex-col items-center justify-center shadow-lg">
            <div className="flex items-center gap-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  style={{ animationDelay: `${i * 0.12}s` }}
                  className="w-12 h-12 rounded-full bg-gradient-to-br from-[#e2c275] to-[#a67532] border-2 border-[#7a521d] shadow-md flex items-center justify-center animate-coin-spin"
                >
                  <div className="w-3.5 h-3.5 border-2 border-[#5c3d13] bg-panel" />
                </div>
              ))}
            </div>
            <div className="text-xs font-medium text-gold mt-3">铜钱摇卦起局中，凝神片刻…</div>
          </div>
        )}

        <div className="rounded-2xl bg-panel border border-line p-4 text-xs text-inkMuted leading-relaxed">
          {skill.description}
        </div>

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">所占之事（越具体越准确）</label>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：下个月这个新合作项目是否适合推进？"
            className="w-full rounded-xl bg-panel border border-white/10 p-3 text-sm text-ink outline-none focus:border-gold"
          />
        </div>

        {hasTimingModeSwitch && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">起局 / 起课方式</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTimingMode("random")}
                className={`py-2 px-3 rounded-xl text-xs border btn-press ${
                  timingMode === "random"
                    ? "border-gold bg-gold/15 text-gold font-medium"
                    : "border-white/10 bg-panel text-inkMuted"
                }`}
              >
                随机活时（每次刷新）
              </button>
              <button
                type="button"
                onClick={() => setTimingMode("time")}
                className={`py-2 px-3 rounded-xl text-xs border btn-press ${
                  timingMode === "time"
                    ? "border-gold bg-gold/15 text-gold font-medium"
                    : "border-white/10 bg-panel text-inkMuted"
                }`}
              >
                严格按当前时辰
              </button>
            </div>
          </div>
        )}

        {skill.sub_options.length > 0 && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">
              {skill.id === "meihua-yishu" ? "起卦方式" : "占断分类"}
            </label>
            <div className="flex flex-wrap gap-2">
              {skill.sub_options.map((opt) => {
                const meihuaLabels: Record<string, string> = {
                  random: "真随机起卦",
                  time: "当前时间起卦",
                  num: "手动报数起卦",
                  text: "汉字测字起卦",
                };
                const label = skill.id === "meihua-yishu" ? meihuaLabels[opt] || opt : opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSubOption(opt)}
                    className={`px-3 py-1.5 rounded-xl text-xs border ${
                      subOption === opt
                        ? "border-gold bg-gold/15 text-gold font-medium"
                        : "border-white/10 bg-panel text-inkMuted"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {skill.id === "taiyi-skill" && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">推演年份</label>
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full rounded-xl bg-panel border border-white/10 px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
          </div>
        )}

        {skill.form_fields.includes("manual_input") && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">
              手动报数 / 汉字 / 六爻值（选填，留空则由本机密码学真随机起卦）
            </label>
            <input
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder={
                skill.id === "meihua-yishu" && subOption === "text"
                  ? "输入 1–4 个汉字，如：顺遂"
                  : "可选数字，如：6,8,9 或六爻值 7,8,9,7,8,6"
              }
              className="w-full rounded-xl bg-panel border border-white/10 px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
          </div>
        )}

        {supportsCastMoment && (
          <AdvancedCastOptions
            value={castAdvanced}
            onChange={(next) => {
              lockedDraftRef.current = null;
              setLockedSummary("");
              setCastAdvanced(next);
            }}
            defaultLocation={defaultLoc}
          />
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setTone("balanced")}
            className={`py-2 rounded-xl text-xs border ${
              tone === "balanced" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
            }`}
          >
            平衡客观
          </button>
          <button
            onClick={() => setTone("brutal_honest")}
            className={`py-2 rounded-xl text-xs border ${
              tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
            }`}
          >
            纯挑短板不画饼
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {lockedSummary && (
          <div className="rounded-xl bg-gold/10 border border-gold/40 p-3 text-xs text-ink space-y-2">
            <div className="font-medium text-gold">已锁定本次起卦结果（AI 重试将沿用同一卦象与报告 ID）</div>
            <div className="text-inkMuted">{lockedSummary}</div>
            <button
              type="button"
              onClick={() => handleCast(false, true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-panel border border-gold/50 text-gold text-xs font-semibold btn-press"
            >
              重新起卦（更换卦象）
            </button>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => handleCast(false)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-gold text-btnInk font-bold text-sm btn-press shadow-md"
            >
              <Zap className="w-4 h-4" />
              仅离线起卦
            </button>
            <button
              onClick={() => handleCast(true)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-sm disabled:opacity-60 btn-press shadow-sm"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
              {loading ? "起卦断语中..." : "起卦 + AI 深解"}
            </button>
          </div>
          <p className="text-[11px] text-inkMuted text-center">
            优先离线起卦：本地锁定卦象并生成可编辑提示词，零密钥可复制；内置 AI 仅在手动点击且配置个人 Key 时触发。
          </p>
        </div>
      </div>
    </div>
  );
};
