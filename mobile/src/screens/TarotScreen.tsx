import React, { useState } from "react";
import { ArrowLeft, Loader2, Shuffle, Sparkles } from "lucide-react";
import { drawTarot, tarotSelfPrepare, tarotSelfReveal } from "../api";
import type { ReportSession, SkillMeta, ToneMode } from "../types";

interface Props {
  skill: SkillMeta;
  defaultTone: ToneMode;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

const SPREAD_LABELS: Record<string, { name: string; count: number }> = {
  single: { name: "单牌指引", count: 1 },
  three: { name: "三牌阵（过去/现在/未来）", count: 3 },
  diamond: { name: "五牌钻石阵", count: 5 },
  moon: { name: "六牌月亮阵", count: 6 },
  horseshoe: { name: "七牌马蹄阵", count: 7 },
  celtic: { name: "十牌凯尔特十字", count: 10 },
};

export const TarotScreen: React.FC<Props> = ({ skill, defaultTone, onBack, onComplete }) => {
  const [spread, setSpread] = useState("three");
  const [drawMode, setDrawMode] = useState<"auto" | "self">("auto");
  const [question, setQuestion] = useState("");
  const [tone, setTone] = useState<ToneMode>(defaultTone);

  // Self-draw state
  const [commitment, setCommitment] = useState("");
  const [expectedCount, setExpectedCount] = useState(3);
  const [picksText, setPicksText] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleAutoDraw = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await drawTarot({
        spread,
        question: question.trim() || "近期整体指引",
        mode: "uniform",
        tone,
      });
      onComplete({
        id: `rep_${Date.now()}`,
        createdAt: new Date().toISOString(),
        skillId: skill.id,
        skillName: `塔罗 · ${res.spread_name || spread}`,
        tone,
        question: question.trim() || "近期整体指引",
        contextJson: { seed: res.seed, time_factor: res.time_factor, cards: res.cards },
        readingMarkdown: res.reading_markdown,
        imagesBase64: res.spread_image_base64 ? [res.spread_image_base64] : [],
        history: [],
      });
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
      const res = await tarotSelfPrepare(spread);
      setCommitment(res.commitment);
      setExpectedCount(res.count || SPREAD_LABELS[spread]?.count || 3);
      setPicksText("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelfReveal = async () => {
    setError("");
    const picks = picksText
      .split(/[,，\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 78);

    if (picks.length !== expectedCount) {
      setError(`请输入恰好 ${expectedCount} 个 1–78 之间的不重复数字（用逗号或空格分隔）`);
      return;
    }

    setLoading(true);
    try {
      const res = await tarotSelfReveal({
        commitment,
        picks,
        question: question.trim() || "近期整体指引",
        tone,
      });
      onComplete({
        id: `rep_${Date.now()}`,
        createdAt: new Date().toISOString(),
        skillId: skill.id,
        skillName: `塔罗自选 · ${SPREAD_LABELS[spread]?.name || spread}`,
        tone,
        question: question.trim() || "近期整体指引",
        contextJson: { commitment: res.commitment, picks: res.picks, cards: res.cards },
        readingMarkdown: res.reading_markdown,
        imagesBase64: res.spread_image_base64 ? [res.spread_image_base64] : [],
        history: [],
      });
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
          <p className="text-xs text-inkMuted">78 张韦特原图 · 等概率无放回抽牌</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              setDrawMode("auto");
              setCommitment("");
            }}
            className={`py-2.5 rounded-xl text-sm border ${
              drawMode === "auto" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
            }`}
          >
            一键自动抽牌
          </button>
          <button
            onClick={() => setDrawMode("self")}
            className={`py-2.5 rounded-xl text-sm border ${
              drawMode === "self" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
            }`}
          >
            洗牌后自选编号
          </button>
        </div>

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">选择牌阵</label>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(SPREAD_LABELS).map(([key, info]) => (
              <button
                key={key}
                onClick={() => {
                  setSpread(key);
                  setCommitment("");
                }}
                className={`p-2.5 rounded-xl text-left text-xs border ${
                  spread === key ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
                }`}
              >
                <div className="font-medium text-ink">{info.name}</div>
                <div className="mt-0.5 opacity-80">{info.count} 张牌</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">心中默念的问题</label>
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：接下来三个月事业推进的关键点是什么？"
            className="w-full rounded-xl bg-panel border border-white/10 p-3 text-sm text-ink outline-none focus:border-gold"
          />
        </div>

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

        {drawMode === "auto" ? (
          <button
            onClick={handleAutoDraw}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "正在抽牌并合成高清牌阵图..." : "开始抽牌与解读"}
          </button>
        ) : !commitment ? (
          <button
            onClick={handleSelfPrepare}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shuffle className="w-4 h-4" />}
            {loading ? "正在洗牌生成 SHA-256 校验码..." : "第一步：洗牌并锁定牌序"}
          </button>
        ) : (
          <div className="space-y-3 rounded-2xl bg-panel border border-gold/30 p-4">
            <div className="text-xs text-gold font-medium">洗牌完成 · 防篡改校验码（Commitment）</div>
            <div className="text-[11px] font-mono break-all bg-obsidian p-2.5 rounded-lg text-inkMuted">
              {commitment}
            </div>
            <div>
              <label className="block text-xs text-inkMuted mb-1">
                请输入你直觉选中的 {expectedCount} 个编号（1–78，用逗号或空格隔开）
              </label>
              <input
                value={picksText}
                onChange={(e) => setPicksText(e.target.value)}
                placeholder="例如：7, 23, 51"
                className="w-full rounded-xl bg-obsidian border border-white/10 px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
              />
            </div>
            <button
              onClick={handleSelfReveal}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? "正在校验翻牌并合成牌阵..." : "第二步：校验翻牌并解读"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
