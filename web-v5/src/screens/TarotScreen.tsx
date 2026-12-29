import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Shuffle, Sparkles, Zap } from "lucide-react";
import { AdvancedCastOptions } from "../components/AdvancedCastOptions";
import {
  drawTarotOffline,
  prepareSelfDrawOffline,
  revealSelfDrawOffline,
  SPREAD_CONFIG,
} from "../engines/tarotEngine";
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

const TAROT_DECKS = [
  { id: "rws_1909", name: "莱德·韦特（1909 公版）", desc: "现代通用基准 · 联动《塔罗图钥》" },
  { id: "marseille", name: "马赛古典体系", desc: "欧洲古典木刻构图与数字牌义" },
  { id: "visconti", name: "维斯康蒂古典体系", desc: "文艺复兴原型象征与宫廷视角" },
];

export const TarotScreen: React.FC<Props> = ({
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
    deckId: string;
    spread: string;
    drawMode: "auto" | "self";
    question: string;
    tone: ToneMode;
    castAdvanced?: CastAdvancedState;
  }>(skill.id, initialQuestion);
  const [deckId, setDeckId] = useState(cached?.deckId ?? "rws_1909");
  const [spread, setSpread] = useState(cached?.spread ?? "three");
  const [drawMode, setDrawMode] = useState<"auto" | "self">(cached?.drawMode ?? "auto");
  const [question, setQuestion] = useState(cached?.question ?? initialQuestion);
  const [tone, setTone] = useState<ToneMode>(cached?.tone ?? defaultTone);
  const [castAdvanced, setCastAdvanced] = useState<CastAdvancedState>(
    () => cached?.castAdvanced ?? createDefaultCastAdvancedState(defaultLoc)
  );

  useEffect(() => {
    saveSkillFormState(skill.id, initialQuestion, {
      deckId,
      spread,
      drawMode,
      question,
      tone,
      castAdvanced,
    });
  }, [skill.id, initialQuestion, deckId, spread, drawMode, question, tone, castAdvanced]);

  const [commitment, setCommitment] = useState("");
  const [expectedCount, setExpectedCount] = useState(3);
  const [picksText, setPicksText] = useState("");

  const [loading, setLoading] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const [error, setError] = useState("");
  const [lockedSummary, setLockedSummary] = useState<string>("");
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  const lockedAutoDraftRef = useRef<{
    key: string;
    reportId: string;
    createdAt: string;
    res: {
      spread: string;
      spread_name: string;
      seed: string;
      cards: Array<{ position: string; name_zh: string; name_en: string; orientation: string }>;
      imageBase64: string;
    };
  } | null>(null);
  const lockedSelfDraftRef = useRef<{
    key: string;
    reportId: string;
    createdAt: string;
    res: {
      spread: string;
      spread_name: string;
      seed: string;
      cards: Array<{ position: string; name_zh: string; name_en: string; orientation: string }>;
      imageBase64: string;
    };
  } | null>(null);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearLockedDraw = () => {
    lockedAutoDraftRef.current = null;
    lockedSelfDraftRef.current = null;
    setLockedSummary("");
  };

  const finishDraw = async (
    draft: {
      reportId: string;
      createdAt: string;
      res: {
        spread: string;
        spread_name: string;
        seed: string;
        cards: Array<{ position: string; name_zh: string; name_en: string; orientation: string }>;
        imageBase64: string;
      };
    },
    withAi: boolean,
    reqId: number
  ) => {
    const { res } = draft;
    const q = question.trim() || "近期整体指引";
    const activeDeck = TAROT_DECKS.find((d) => d.id === deckId) || TAROT_DECKS[0];
    const ctx = { deck_id: activeDeck.id, deck_name: activeDeck.name, seed: res.seed, spread: res.spread_name, cards: res.cards };
    let md = [
      `## 离线塔罗抽牌 · ${res.spread_name}`,
      "",
      `- **所选牌组体系**：${activeDeck.name}`,
      `- **防篡改随机码**：\`${res.seed}\``,
      ...res.cards.map((c, i) => `- **${i + 1}. ${c.position}**：${c.name_zh}（${c.orientation}）`),
      "",
      "> 已在手机本地离线合图。下方可点击任意单牌查阅《塔罗图钥》典籍解析，或点击「一键生成 AI 提示词」/「AI 深解」。",
    ].join("\n");

    let aiDone = false;
    if (withAi) {
      md = await interpretChartOrCastDirect({ skillId: "tarot", question: q, contextJson: ctx, tone });
      aiDone = true;
    }

    if (!mountedRef.current || reqId !== reqSeqRef.current) return;
    clearLockedDraw();
    onComplete({
      id: draft.reportId,
      createdAt: draft.createdAt,
      skillId: "tarot",
      skillName: `塔罗 · ${res.spread_name}`,
      tone,
      question: q,
      contextJson: ctx,
      readingMarkdown: md,
      aiInterpreted: aiDone,
      imagesBase64: res.imageBase64 ? [res.imageBase64] : [],
      guideContext,
      history: [],
    });
  };

  const handleAutoDraw = async (withAi: boolean, overrideSpread?: string, forceRedraw = false) => {
    setError("");
    const advCheck = validateCastAdvancedState(castAdvanced, { requireValidCoords: true });
    if (!advCheck.ok) {
      setError(advCheck.errors.join("；"));
      return;
    }
    const castParams = toEngineCastParams(castAdvanced);
    const reqId = ++reqSeqRef.current;
    const targetSpread = overrideSpread || spread;
    const draftKey = JSON.stringify({ mode: "auto", deckId, targetSpread, castParams });
    if (forceRedraw) {
      lockedAutoDraftRef.current = null;
      setLockedSummary("");
    }
    const existingDraft = lockedAutoDraftRef.current?.key === draftKey ? lockedAutoDraftRef.current : null;
    if (!existingDraft) {
      setShuffling(true);
    }
    setLoading(true);
    try {
      let draft = existingDraft;
      if (!draft) {
        await new Promise((r) => setTimeout(r, 950));
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        const activeDeck = TAROT_DECKS.find((d) => d.id === deckId) || TAROT_DECKS[0];
        const res = await drawTarotOffline(targetSpread, activeDeck.name, {
          timestamp: castParams.timestamp,
          castTimezone: castParams.cast_timezone,
          dstPreference: castParams.dst_preference,
        });
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        draft = {
          key: draftKey,
          reportId: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          res,
        };
        // S5.1: 锁定本次自动抽牌的牌面、随机码与报告 ID，AI 失败重试沿用同一结果，明确重抽才改变
        lockedAutoDraftRef.current = draft;
        setLockedSummary(
          `${res.spread_name}（随机码 ${res.seed}：${res.cards.map((c) => `${c.name_zh}·${c.orientation}`).join(" / ")}）`
        );
      }
      if (mountedRef.current && reqId === reqSeqRef.current) setShuffling(false);
      await finishDraw(draft, withAi, reqId);
    } catch (e) {
      if (mountedRef.current && reqId === reqSeqRef.current) {
        setError((e as Error).message);
      }
    } finally {
      if (mountedRef.current && reqId === reqSeqRef.current) {
        setShuffling(false);
        setLoading(false);
      }
    }
  };

  const handleSelfPrepare = async () => {
    setError("");
    clearLockedDraw();
    const reqId = ++reqSeqRef.current;
    setLoading(true);
    try {
      const sess = await prepareSelfDrawOffline(spread);
      if (!mountedRef.current || reqId !== reqSeqRef.current) return;
      setCommitment(sess.commitment);
      setExpectedCount(sess.count);
      setPicksText("");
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

  const handleSelfReveal = async (withAi: boolean) => {
    setError("");
    const advCheck = validateCastAdvancedState(castAdvanced, { requireValidCoords: true });
    if (!advCheck.ok) {
      setError(advCheck.errors.join("；"));
      return;
    }
    const picks = picksText
      .split(/[,，\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 78);

    if (picks.length !== expectedCount) {
      setError(`请输入恰好 ${expectedCount} 个 1–78 之间的数字（逗号或空格分隔）`);
      return;
    }
    const reqId = ++reqSeqRef.current;
    setLoading(true);
    try {
      const draftKey = `self|${deckId}|${spread}|${commitment}|${picks.join(",")}`;
      let draft = lockedSelfDraftRef.current?.key === draftKey ? lockedSelfDraftRef.current : null;
      if (!draft) {
        const activeDeck = TAROT_DECKS.find((d) => d.id === deckId) || TAROT_DECKS[0];
        const res = await revealSelfDrawOffline(commitment, picks, activeDeck.name);
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        draft = {
          key: draftKey,
          reportId: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          res,
        };
        lockedSelfDraftRef.current = draft;
      }
      await finishDraw(draft, withAi, reqId);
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
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/90 backdrop-blur border-b border-line px-4 py-3.5">
        <button type="button" aria-label="返回" onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-ink">{skill.name}</h1>
          <p className="text-xs text-inkMuted">内置 78 张韦特原图 · 离线抽牌合图</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto animate-fade-up">
        {/* Shuffle Animation Stage */}
        {shuffling && (
          <div className="rounded-3xl bg-panel border-2 border-gold/40 p-6 flex flex-col items-center justify-center shadow-lg">
            <div className="relative h-28 w-44 flex items-center justify-center">
              {[-14, 0, 14].map((deg, idx) => (
                <div
                  key={idx}
                  style={{ transform: `rotate(${deg}deg)` }}
                  className="absolute w-16 h-24 rounded-xl bg-gradient-to-br from-[#2a2342] via-[#1b1f36] to-[#121420] border-2 border-[#d4b483] shadow-lg flex items-center justify-center animate-tarot-fan"
                >
                  <span className="text-[#d4b483] text-lg">✦</span>
                </div>
              ))}
            </div>
            <div className="text-xs font-medium text-gold mt-3">正在凝神洗牌并抽取牌阵…</div>
          </div>
        )}

        {/* Quick Today's 1-Card Hero CTA */}
        <button
          onClick={() => handleAutoDraw(false, "single")}
          disabled={loading}
          className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#b85a3a] to-[#c9921a] text-white font-bold text-sm shadow-md flex items-center justify-between btn-press"
        >
          <span>✨ 抽一张「今日流日指引牌」</span>
          <span className="text-xs opacity-90">秒出原图 →</span>
        </button>

        {/* Multi-deck selector */}
        <div>
          <label className="block text-xs text-inkMuted mb-1.5">选择塔罗牌组与解牌体系</label>
          <div className="grid grid-cols-3 gap-1.5">
            {TAROT_DECKS.map((d) => (
              <button
                key={d.id}
                onClick={() => { setDeckId(d.id); clearLockedDraw(); }}
                className={`p-2 rounded-xl text-left text-[11px] border ${
                  deckId === d.id ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-panel text-inkMuted"
                }`}
              >
                <div className="text-ink font-medium truncate">{d.name}</div>
                <div className="text-[10px] opacity-75 truncate mt-0.5">{d.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => { setDrawMode("auto"); setCommitment(""); clearLockedDraw(); }}
            className={`py-2.5 rounded-xl text-sm border ${drawMode === "auto" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}
          >
            一键自动抽牌
          </button>
          <button
            onClick={() => { setDrawMode("self"); clearLockedDraw(); }}
            className={`py-2.5 rounded-xl text-sm border ${drawMode === "self" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}
          >
            洗牌后自选编号
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {Object.entries(SPREAD_CONFIG).map(([key, info]) => (
            <button
              key={key}
              onClick={() => { setSpread(key); setCommitment(""); clearLockedDraw(); }}
              className={`p-2.5 rounded-xl text-left text-xs border ${spread === key ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}
            >
              <div className="font-medium text-ink">{info.name}</div>
              <div className="mt-0.5 opacity-80">{info.positions.length} 张牌</div>
            </button>
          ))}
        </div>

        <textarea
          rows={2}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="心中默念的问题（选填）"
          className="w-full rounded-xl bg-panel border border-white/10 p-3 text-sm text-ink outline-none focus:border-gold"
        />

        <AdvancedCastOptions
          value={castAdvanced}
          onChange={(next) => {
            clearLockedDraw();
            setCastAdvanced(next);
          }}
          defaultLocation={defaultLoc}
        />

        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setTone("balanced")} className={`py-2 rounded-xl text-xs border ${tone === "balanced" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}>
            平衡客观
          </button>
          <button onClick={() => setTone("brutal_honest")} className={`py-2 rounded-xl text-xs border ${tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}>
            纯挑短板不画饼
          </button>
        </div>

        {error && <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs text-red-300">{error}</div>}

        {drawMode === "auto" && lockedSummary && (
          <div className="rounded-xl bg-gold/10 border border-gold/40 p-3 text-xs text-ink space-y-2">
            <div className="font-medium text-gold">已锁定本次抽牌结果（AI 重试将沿用同一牌面与报告 ID）</div>
            <div className="text-inkMuted break-words">{lockedSummary}</div>
            <button
              type="button"
              onClick={() => handleAutoDraw(false, undefined, true)}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-panel border border-gold/50 text-gold text-xs font-semibold btn-press"
            >
              重新抽牌（更换牌面）
            </button>
          </div>
        )}

        {drawMode === "auto" ? (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleAutoDraw(false)}
                disabled={loading}
                className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-gold text-btnInk font-bold text-sm btn-press shadow-md"
              >
                <Zap className="w-4 h-4" />
                离线抽牌出图
              </button>
              <button
                onClick={() => handleAutoDraw(true)}
                disabled={loading}
                className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-sm disabled:opacity-60 btn-press shadow-sm"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {loading ? "洗牌解牌中..." : "抽牌 + AI 深解"}
              </button>
            </div>
            <p className="text-[11px] text-inkMuted text-center">
              推荐先离线抽牌并复制提示词；内置 AI 仅在手动点击且配置个人 API Key 时发起请求。
            </p>
          </div>
        ) : !commitment ? (
          <button
            onClick={handleSelfPrepare}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm"
          >
            <Shuffle className="w-4 h-4" />
            第一步：本地洗牌并生成 SHA-256 校验码
          </button>
        ) : (
          <div className="space-y-3 rounded-2xl bg-panel border border-gold/30 p-4">
            <div className="text-xs text-gold font-medium">本地洗牌完成 · SHA-256 防篡改校验码</div>
            <div className="text-[11px] font-mono break-all bg-obsidian p-2.5 rounded-lg text-inkMuted">{commitment}</div>
            <input
              value={picksText}
              onChange={(e) => setPicksText(e.target.value)}
              placeholder={`输入 ${expectedCount} 个 1–78 编号，如：7, 23, 51`}
              className="w-full rounded-xl bg-obsidian border border-white/10 px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => handleSelfReveal(false)} disabled={loading} className="py-3 rounded-xl bg-obsidian border border-gold/40 text-gold text-xs font-semibold">
                仅离线翻牌
              </button>
              <button onClick={() => handleSelfReveal(true)} disabled={loading} className="py-3 rounded-xl bg-gold text-obsidian text-xs font-semibold">
                {loading ? "解牌中..." : "翻牌 + AI 深解"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
