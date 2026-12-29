import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, Dices, Loader2, Zap } from "lucide-react";
import { AdvancedCastOptions } from "../components/AdvancedCastOptions";
import { parseKp249Input } from "../engines/vedic/kp249Engine";
import { castVedicPrashnaOffline } from "../engines/vedic/prashnaEngine";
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
  profile: BirthProfile;
  defaultTone: ToneMode;
  initialQuestion?: string;
  guideContext?: ReportGuideContext;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

function randomKpNumber(): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return String((r[0] % 249) + 1);
}

export const VedicPrashnaScreen: React.FC<Props> = ({
  skill,
  profile,
  defaultTone,
  initialQuestion = "",
  guideContext,
  onBack,
  onComplete,
}) => {
  const cached = loadSkillFormState<{
    mode: "prashna" | "kp249";
    question: string;
    kpNum: string;
    tone: ToneMode;
    castAdvanced?: CastAdvancedState;
  }>(skill.id, initialQuestion);
  const [mode, setMode] = useState<"prashna" | "kp249">(cached?.mode ?? "prashna");
  const [question, setQuestion] = useState(cached?.question ?? initialQuestion);
  const [kpNum, setKpNum] = useState<string>(() => cached?.kpNum ?? randomKpNumber());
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

  useEffect(() => {
    saveSkillFormState(skill.id, initialQuestion, { mode, question, kpNum, tone, castAdvanced });
  }, [skill.id, initialQuestion, mode, question, kpNum, tone, castAdvanced]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lockedSummary, setLockedSummary] = useState("");
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  const lockedDraftRef = useRef<{
    key: string;
    reportId: string;
    createdAt: string;
    skillName: string;
    ctx: Record<string, unknown>;
    offlineMd: string;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearLockedDraft = () => {
    lockedDraftRef.current = null;
    setLockedSummary("");
  };

  const randomKp = () => {
    clearLockedDraft();
    setKpNum(randomKpNumber());
  };

  const handleCast = async (withAi: boolean, forceRecast = false) => {
    setError("");
    const numVal = mode === "kp249" ? parseKp249Input(kpNum) : null;
    if (mode === "kp249" && numVal === null) {
      setError("KP 报数须为 1 到 249 之间的整数");
      return;
    }

    const advCheck = validateCastAdvancedState(castAdvanced, { requireValidCoords: true });
    if (!advCheck.ok) {
      setError(advCheck.errors.join("；"));
      return;
    }

    const reqId = ++reqSeqRef.current;
    if (forceRecast) clearLockedDraft();
    setLoading(true);
    try {
      const q = question.trim() || "请分析此事成败与近期流日应期";
      const castParams = toEngineCastParams(castAdvanced);
      const draftKey = JSON.stringify({
        mode,
        kp: mode === "kp249" ? numVal : null,
        castParams,
      });
      let draft = lockedDraftRef.current?.key === draftKey ? lockedDraftRef.current : null;

      if (!draft) {
        const prashnaRes = castVedicPrashnaOffline({
          mode: mode === "kp249" ? "kp249" : "classical",
          kp_number: numVal,
          question: q,
          city: castParams.city,
          latitude: castParams.latitude,
          longitude: castParams.longitude,
          timestamp: castParams.timestamp,
          cast_timezone: castParams.cast_timezone,
          dst_preference: castParams.dst_preference,
        });

        draft = {
          key: draftKey,
          reportId: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          skillName: prashnaRes.skillName,
          ctx: prashnaRes.contextJson,
          offlineMd: prashnaRes.offlineMarkdown,
        };
        lockedDraftRef.current = draft;
        setLockedSummary(`${draft.skillName}（起盘时刻 ${prashnaRes.castTimeLabel}）`);
      }

      let md = draft.offlineMd;
      let aiDone = false;
      if (withAi) {
        md = await interpretChartOrCastDirect({
          skillId: "vedic-prashna",
          skillName: draft.skillName,
          question: q,
          contextJson: draft.ctx,
          tone,
        });
        aiDone = true;
      }

      // S5.1: 退出印度 Prashna 页面后，迟到的响应严禁调用 onComplete 抢回报告界面
      if (!mountedRef.current || reqId !== reqSeqRef.current) return;
      clearLockedDraft();
      onComplete({
        id: draft.reportId,
        createdAt: draft.createdAt,
        skillId: "vedic-prashna",
        skillName: draft.skillName,
        tone,
        question: q,
        contextJson: draft.ctx,
        readingMarkdown: md,
        aiInterpreted: aiDone,
        imagesBase64: [],
        guideContext,
        history: [],
      });
    } catch (e) {
      if (mountedRef.current && reqId === reqSeqRef.current) {
        setError((e as Error).message);
      }
    } finally {
      if (mountedRef.current && reqId === reqSeqRef.current) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-obsidian pb-24 animate-page-enter">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3.5">
        <button type="button" aria-label="返回" onClick={onBack} className="p-2 rounded-xl bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-bold text-ink">{skill.name}</h1>
          <p className="text-xs text-inkMuted">古典 Prashna 即时提问 + KP 1–249 报数卜卦</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setMode("prashna")}
            className={`py-3 rounded-xl text-xs font-semibold border btn-press ${
              mode === "prashna" ? "bg-gold text-btnInk border-gold" : "bg-panel border-line text-inkMuted"
            }`}
          >
            古典即时提问盘 (Tajika)
          </button>
          <button
            onClick={() => setMode("kp249")}
            className={`py-3 rounded-xl text-xs font-semibold border btn-press ${
              mode === "kp249" ? "bg-gold text-btnInk border-gold" : "bg-panel border-line text-inkMuted"
            }`}
          >
            KP 1–249 报数卜卦
          </button>
        </div>

        {mode === "kp249" && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-inkMuted">直觉报数（1–249 之间任意整数）</span>
              <button type="button" onClick={randomKp} className="flex items-center gap-1 text-gold font-medium">
                <Dices className="w-3.5 h-3.5" />
                随机取数
              </button>
            </div>
            <input
              type="number"
              min={1}
              max={249}
              value={kpNum}
              onChange={(e) => setKpNum(e.target.value)}
              className="w-full rounded-xl bg-obsidian border border-line px-4 py-3 text-lg font-bold text-center text-gold outline-none focus:border-gold"
            />
          </div>
        )}

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">具体想占问的事情</label>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：本周的面试/签约能否顺利通过？什么时候会有明确消息？"
            className="w-full rounded-2xl bg-panel border border-line p-3.5 text-sm text-ink outline-none focus:border-gold"
          />
        </div>

        <AdvancedCastOptions
          value={castAdvanced}
          onChange={(next) => {
            clearLockedDraft();
            setCastAdvanced(next);
          }}
          defaultLocation={{
            city: profile.city,
            latitude: profile.latitude,
            longitude: profile.longitude,
          }}
          locationAffectsChart
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setTone("balanced")}
            className={`py-2 rounded-xl text-xs border ${tone === "balanced" ? "border-gold bg-gold/15 text-gold" : "border-line bg-panel text-inkMuted"}`}
          >
            平衡客观
          </button>
          <button
            onClick={() => setTone("brutal_honest")}
            className={`py-2 rounded-xl text-xs border ${tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold" : "border-line bg-panel text-inkMuted"}`}
          >
            纯挑短板不画饼
          </button>
        </div>

        {error && <div className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37]">{error}</div>}

        {lockedSummary && (
          <div className="rounded-xl bg-gold/10 border border-gold/40 p-3 text-xs text-ink space-y-2">
            <div className="font-medium text-gold">已锁定本次起盘与报告 ID（AI 重试沿用同一盘面）</div>
            <div className="text-inkMuted">{lockedSummary}</div>
            <button
              type="button"
              onClick={() => handleCast(false, true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-panel border border-gold/50 text-gold text-xs font-semibold btn-press"
            >
              重新起盘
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
              仅离线起盘
            </button>
            <button
              onClick={() => handleCast(true)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-sm disabled:opacity-60 btn-press shadow-sm"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
              {loading ? "AI 断盘中..." : "起盘 + AI 深解"}
            </button>
          </div>
          <p className="text-[11px] text-inkMuted text-center">
            优先离线起盘预览并复制提示词；古典 Prashna 与 KP 1–249 严格隔离，内置 AI 仅按需手动触发。
          </p>
        </div>
      </div>
    </div>
  );
};
