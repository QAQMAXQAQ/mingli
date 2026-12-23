import React, { useState } from "react";
import { ArrowLeft, Check, Layers, Loader2, Sparkles, Zap } from "lucide-react";
import { computeDailyTransitInfo } from "../components/DailyTransitBar";
import { calculateWesternAstroOffline } from "../engines/astroEngine";
import { calculateBaziZiweiOffline } from "../engines/baziZiweiEngine";
import { calculateHeluoOffline } from "../engines/chinese/heluoEngine";
import { castJinkoujueOffline } from "../engines/chinese/jinkoujueEngine";
import { castDivinationOffline } from "../engines/divinationEngine";
import { calculateQizhengOffline } from "../engines/qizhengEngine";
import { drawTarotOffline } from "../engines/tarotEngine";
import { calculateVedicChartOffline } from "../engines/vedicEngine";
import { calculateHumanDesignOffline } from "../engines/world/humanDesignEngine";
import { drawLenormandOffline } from "../engines/world/lenormandEngine";
import { calculateMayanTzolkinOffline } from "../engines/world/mayanTzolkinEngine";
import { calculateNumerologyOffline } from "../engines/world/numerologyEngine";
import { interpretChartOrCastDirect } from "../services/llmClient";
import { formatChartDataChinese } from "../services/promptBuilder";
import type { BirthProfile, ReportSession, ToneMode } from "../types";

const SYSTEMS = [
  { id: "bazi", label: "四柱八字", tag: "问真细盘" },
  { id: "ziwei", label: "紫微斗数", tag: "吉真飞星" },
  { id: "qizheng-siyu", label: "七政四余", tag: "果老星宗" },
  { id: "western-astro", label: "西洋星座", tag: "行运流日" },
  { id: "vedic-core", label: "印度吠陀", tag: "恒星大运" },
  { id: "qimen-forecast", label: "奇门遁甲", tag: "时空策断" },
  { id: "liuyao-divination", label: "六爻纳甲", tag: "即时占断" },
  { id: "tarot", label: "塔罗流日牌", tag: "直觉指引" },
  { id: "heluo-lishu", label: "河洛理数", tag: "前后天卦" },
  { id: "jinkoujue", label: "金口诀", tag: "四位速断" },
  { id: "lenormand", label: "雷诺曼牌", tag: "三牌连读" },
  { id: "numerology", label: "生命灵数", tag: "九宫流年" },
  { id: "mayan-tzolkin", label: "玛雅历", tag: "五大神谕" },
  { id: "human-design", label: "人类图", tag: "类型权威" },
];

const PRESETS = [
  { name: "五维命盘全合参", ids: ["bazi", "ziwei", "qizheng-siyu", "western-astro", "vedic-core"] },
  { name: "今日流日全盘扫描", ids: ["bazi", "ziwei", "western-astro", "qizheng-siyu", "tarot"] },
  { name: "重大决策占卜合参", ids: ["bazi", "ziwei", "qimen-forecast", "liuyao-divination", "tarot"] },
];

interface Props {
  profile: BirthProfile;
  defaultTone: ToneMode;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

export const CrossSystemScreen: React.FC<Props> = ({
  profile,
  defaultTone,
  onBack,
  onComplete,
}) => {
  const [selected, setSelected] = useState<string[]>(PRESETS[0].ids);
  const [question, setQuestion] = useState("");
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const toggleSystem = (id: string) => {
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

  const handleRun = async (withAi: boolean) => {
    setError("");
    setLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const tInfo = computeDailyTransitInfo(today);
      const q = question.trim() || "请跨体系交叉印证我的核心格局、今日流日触发点与行动建议，并汇总成一大段总话";

      const evidenceCards: Array<{ system_id: string; system_name: string; summary_zh: string }> = [];

      for (const sid of selected) {
        if (sid === "bazi" || sid === "ziwei") {
          const r = calculateBaziZiweiOffline({
            solar_date: profile.solar_date,
            time_str: profile.time_str,
            longitude: profile.longitude,
            gender: profile.gender,
            use_true_solar_time: profile.use_true_solar_time !== false,
          });
          const subCtx =
            sid === "bazi"
              ? { true_solar_time_info: r.contextJson.true_solar_time_info, gender: profile.gender === "male" ? "男" : "女", bazi: r.contextJson.bazi }
              : { true_solar_time_info: r.contextJson.true_solar_time_info, ziwei: r.contextJson.ziwei };
          evidenceCards.push({
            system_id: sid,
            system_name: sid === "bazi" ? "四柱八字" : "紫微斗数",
            summary_zh: formatChartDataChinese(sid, subCtx).slice(0, 1200),
          });
        } else if (sid === "qizheng-siyu") {
          const r = calculateQizhengOffline({
            solar_date: profile.solar_date,
            time_str: profile.time_str,
            longitude: profile.longitude,
          });
          evidenceCards.push({
            system_id: sid,
            system_name: "七政四余（果老星宗）",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "western-astro") {
          const r = calculateWesternAstroOffline({
            solar_date: profile.solar_date,
            time_str: profile.time_str,
            longitude: profile.longitude,
            transit_date: today,
          });
          evidenceCards.push({
            system_id: sid,
            system_name: "西洋占星（本命+流日行运）",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "vedic-core") {
          const r = calculateVedicChartOffline({
            solar_date: profile.solar_date,
            time_str: profile.time_str,
            latitude: profile.latitude,
            longitude: profile.longitude,
            timezone: profile.timezone,
          });
          evidenceCards.push({
            system_id: sid,
            system_name: "印度吠陀占星（Lahiri）",
            summary_zh: formatChartDataChinese(sid, { chart_a: r.chart }),
          });
        } else if (sid === "qimen-forecast" || sid === "liuyao-divination") {
          const r = castDivinationOffline({ skill_id: sid, question: q });
          evidenceCards.push({
            system_id: sid,
            system_name: sid === "qimen-forecast" ? "奇门遁甲" : "六爻纳甲",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "tarot") {
          const r = await drawTarotOffline("single");
          evidenceCards.push({
            system_id: sid,
            system_name: "塔罗流日指引牌",
            summary_zh: formatChartDataChinese("tarot", {
              spread: r.spread_name,
              seed: r.seed,
              cards: r.cards,
            }),
          });
        } else if (sid === "heluo-lishu") {
          const r = calculateHeluoOffline({ profile, question: q });
          evidenceCards.push({
            system_id: sid,
            system_name: "河洛理数",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "jinkoujue") {
          const r = castJinkoujueOffline({ question: q, cast_mode: "random" });
          evidenceCards.push({
            system_id: sid,
            system_name: "大六壬金口诀",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "lenormand") {
          const r = drawLenormandOffline({ question: q, spread: "three" });
          evidenceCards.push({
            system_id: sid,
            system_name: "雷诺曼三牌",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "numerology") {
          const r = calculateNumerologyOffline({ profile, question: q });
          evidenceCards.push({
            system_id: sid,
            system_name: "生命灵数",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "mayan-tzolkin") {
          const r = calculateMayanTzolkinOffline({ profile, question: q });
          evidenceCards.push({
            system_id: sid,
            system_name: "玛雅 13 月亮历",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        } else if (sid === "human-design") {
          const r = calculateHumanDesignOffline({ profile, question: q });
          evidenceCards.push({
            system_id: sid,
            system_name: "人类图（Human Design）",
            summary_zh: formatChartDataChinese(sid, r.contextJson),
          });
        }
      }

      const ctx: Record<string, unknown> = {
        school: "cross-system",
        target_date: `${tInfo.dateStr}（${tInfo.ganZhiYear}年 ${tInfo.ganZhiMonth}月 ${tInfo.ganZhiDay}日）`,
        systems_count: evidenceCards.length,
        evidence_cards: evidenceCards,
      };

      let md = [
        `## 跨术数多盘合参证据包（共联动 ${evidenceCards.length} 大体系）`,
        "",
        `- **档案**：${profile.name}（${profile.solar_date} ${profile.time_str} · ${profile.city}）`,
        `- **锁定流日**：\`${tInfo.dateStr} ${tInfo.ganZhiDay}日\``,
        "",
        ...evidenceCards.map((c, i) => `### ${i + 1}. ${c.system_name}\n${c.summary_zh.slice(0, 320)}…`),
        "",
        "> 已在手机本地并行完成全部体系离线排盘与证据卡压缩。点击上方 **「一键生成 AI 提示词」** 或 **「AI 深度解读」**，即可融合所有体系输出 **「置顶一大段连贯总话 + 共振点 + 分歧裁决」**。",
      ].join("\n");

      let aiDone = false;
      if (withAi) {
        md = await interpretChartOrCastDirect({
          skillId: "cross-system",
          skillName: `多盘合参（${evidenceCards.map((c) => c.system_name.split("（")[0]).join("+")}）`,
          question: q,
          contextJson: ctx,
          tone,
          transitDate: today,
          transitScope: "single_day",
        });
        aiDone = true;
      }

      onComplete({
        id: `cross_${Date.now()}`,
        createdAt: new Date().toISOString(),
        skillId: "cross-system",
        skillName: `多盘合参（${evidenceCards.length} 体系联动）`,
        tone,
        question: q,
        contextJson: ctx,
        readingMarkdown: md,
        aiInterpreted: aiDone,
        imagesBase64: [],
        history: [],
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-obsidian pb-24 animate-page-enter">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3.5">
        <button onClick={onBack} className="p-2 rounded-xl bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-bold text-ink">多盘合参 · 跨术数联动工作台</h1>
          <p className="text-xs text-inkMuted">打破术数隔阂 · 交叉印证 · 汇总成一大段总话</p>
        </div>
      </header>

      <div className="p-4 max-w-xl mx-auto space-y-4">
        {/* 3 One-tap Presets */}
        <div>
          <label className="block text-xs text-inkMuted mb-1.5">一键合参模板</label>
          <div className="grid grid-cols-3 gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setSelected(p.ids)}
                className="py-2.5 px-2 rounded-xl bg-panel border border-line hover:border-gold text-xs font-semibold text-ink btn-press"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {/* Free Multi-select 2-6 Systems */}
        <div className="rounded-2xl bg-panel border border-line p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gold flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              勾选联动体系（已选 {selected.length}/6，至少 2 个）
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SYSTEMS.map((s) => {
              const active = selected.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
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
        </div>

        <textarea
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="输入你最想合参裁决的问题（如：近期适合换工作还是稳守？今年下半年重点防什么坑？）"
          className="w-full rounded-2xl bg-panel border border-line p-3.5 text-sm text-ink outline-none focus:border-gold"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setTone("balanced")}
            className={`py-2.5 rounded-xl text-xs border ${tone === "balanced" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-panel text-inkMuted"}`}
          >
            平衡客观总话
          </button>
          <button
            onClick={() => setTone("brutal_honest")}
            className={`py-2.5 rounded-xl text-xs border ${tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-panel text-inkMuted"}`}
          >
            纯挑短板不画饼总话
          </button>
        </div>

        {error && <div className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37]">{error}</div>}

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={() => handleRun(false)}
            disabled={loading}
            className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border-2 border-gold/50 text-gold font-bold text-sm btn-press"
          >
            <Zap className="w-4 h-4" />
            离线生成证据包
          </button>
          <button
            onClick={() => handleRun(true)}
            disabled={loading}
            className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-gold text-btnInk font-bold text-sm disabled:opacity-60 btn-press shadow-md"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "合参推演中..." : "AI 合参出总话"}
          </button>
        </div>
      </div>
    </div>
  );
};
