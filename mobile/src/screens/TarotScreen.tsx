import React, { useState } from "react";
import { ArrowLeft, Loader2, Shuffle, Sparkles, Zap } from "lucide-react";
import {
  drawTarotOffline,
  prepareSelfDrawOffline,
  revealSelfDrawOffline,
  SPREAD_CONFIG,
} from "../engines/tarotEngine";
import { interpretChartOrCastDirect } from "../services/llmClient";
import type { ReportSession, SkillMeta, ToneMode } from "../types";

interface Props {
  skill: SkillMeta;
  defaultTone: ToneMode;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

const TAROT_DECKS = [
  { id: "rws_1909", name: "莱德·韦特（1909 公版）", desc: "现代通用基准 · 联动《塔罗图钥》" },
  { id: "marseille", name: "马赛古典体系", desc: "欧洲古典木刻构图与数字牌义" },
  { id: "visconti", name: "维斯康蒂古典体系", desc: "文艺复兴原型象征与宫廷视角" },
];

export const TarotScreen: React.FC<Props> = ({ skill, defaultTone, onBack, onComplete }) => {
  const [deckId, setDeckId] = useState("rws_1909");
  const [spread, setSpread] = useState("three");
  const [drawMode, setDrawMode] = useState<"auto" | "self">("auto");
  const [question, setQuestion] = useState("");
  const [tone, setTone] = useState<ToneMode>(defaultTone);

  const [commitment, setCommitment] = useState("");
  const [expectedCount, setExpectedCount] = useState(3);
  const [picksText, setPicksText] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const finishDraw = async (
    res: { spread: string; spread_name: string; seed: string; cards: Array<{ position: string; name_zh: string; name_en: string; orientation: string }>; imageBase64: string },
    withAi: boolean
  ) => {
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

    onComplete({
      id: `rep_${Date.now()}`,
      createdAt: new Date().toISOString(),
      skillId: "tarot",
      skillName: `塔罗 · ${res.spread_name}`,
      tone,
      question: q,
      contextJson: ctx,
      readingMarkdown: md,
      aiInterpreted: aiDone,
      imagesBase64: res.imageBase64 ? [res.imageBase64] : [],
      history: [],
    });
  };

  const handleAutoDraw = async (withAi: boolean) => {
    setError("");
    setLoading(true);
    try {
      const res = await drawTarotOffline(spread);
      await finishDraw(res, withAi);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelfPrepare = async () => {
    setError("");
    setLoading(true);
    try {
      const sess = await prepareSelfDrawOffline(spread);
      setCommitment(sess.commitment);
      setExpectedCount(sess.count);
      setPicksText("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelfReveal = async (withAi: boolean) => {
    setError("");
    const picks = picksText
      .split(/[,，\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 78);

    if (picks.length !== expectedCount) {
      setError(`请输入恰好 ${expectedCount} 个 1–78 之间的数字（逗号或空格分隔）`);
      return;
    }
    setLoading(true);
    try {
      const res = await revealSelfDrawOffline(commitment, picks);
      await finishDraw(res, withAi);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-obsidian pb-24">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/90 backdrop-blur border-b border-white/10 px-4 py-3.5">
        <button onClick={onBack} className="p-1.5 rounded-lg bg-panel text-ink">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-ink">{skill.name}</h1>
          <p className="text-xs text-inkMuted">内置 78 张韦特原图 · 离线抽牌合图</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        {/* Multi-deck selector */}
        <div>
          <label className="block text-xs text-inkMuted mb-1.5">选择塔罗牌组与解牌体系</label>
          <div className="grid grid-cols-3 gap-1.5">
            {TAROT_DECKS.map((d) => (
              <button
                key={d.id}
                onClick={() => setDeckId(d.id)}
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
            onClick={() => { setDrawMode("auto"); setCommitment(""); }}
            className={`py-2.5 rounded-xl text-sm border ${drawMode === "auto" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}
          >
            一键自动抽牌
          </button>
          <button
            onClick={() => setDrawMode("self")}
            className={`py-2.5 rounded-xl text-sm border ${drawMode === "self" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}
          >
            洗牌后自选编号
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {Object.entries(SPREAD_CONFIG).map(([key, info]) => (
            <button
              key={key}
              onClick={() => { setSpread(key); setCommitment(""); }}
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

        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setTone("balanced")} className={`py-2 rounded-xl text-xs border ${tone === "balanced" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}>
            平衡客观
          </button>
          <button onClick={() => setTone("brutal_honest")} className={`py-2 rounded-xl text-xs border ${tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"}`}>
            纯挑短板不画饼
          </button>
        </div>

        {error && <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs text-red-300">{error}</div>}

        {drawMode === "auto" ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => handleAutoDraw(false)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-panel border border-gold/40 text-gold font-semibold text-sm"
            >
              <Zap className="w-4 h-4" />
              离线抽牌出图
            </button>
            <button
              onClick={() => handleAutoDraw(true)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? "AI 解牌中..." : "抽牌 + AI 深解"}
            </button>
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
