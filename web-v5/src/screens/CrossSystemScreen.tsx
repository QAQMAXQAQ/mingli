import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Layers, Loader2, Sparkles, Zap } from "lucide-react";
import { computeDailyTransitInfo } from "../components/DailyTransitBar";
import { calculateWesternAstroOffline } from "../engines/astroEngine";
import { calculateBaziZiweiOffline } from "../engines/baziZiweiEngine";
import { calculateHeluoOffline } from "../engines/chinese/heluoEngine";
import { castJinkoujueOffline } from "../engines/chinese/jinkoujueEngine";
import { castXiaochengtuOffline } from "../engines/chinese/xiaochengtuEngine";
import { calculateHuangjiJingshiOffline } from "../engines/chinese/huangjiJingshiEngine";
import { castYanqinOffline } from "../engines/chinese/yanqinEngine";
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
import type { BirthProfile, ReportGuideContext, ReportSession, ToneMode } from "../types";
import { getDeviceToday } from "../utils/dateTime";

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
  { id: "xiaochengtu", label: "小成图九宫", tag: "阖辟往来" },
  { id: "huangji-jingshi", label: "皇极经世", tag: "元会值年" },
  { id: "yanqin", label: "演禽宿课", tag: "二十八宿" },
];

const PRESETS = [
  { name: "五维命盘全合参", ids: ["bazi", "ziwei", "qizheng-siyu", "western-astro", "vedic-core"] },
  { name: "今日流日全盘扫描", ids: ["bazi", "ziwei", "western-astro", "qizheng-siyu", "tarot"] },
  { name: "重大决策占卜合参", ids: ["bazi", "ziwei", "qimen-forecast", "liuyao-divination", "tarot"] },
];

interface Props {
  profile: BirthProfile;
  defaultTone: ToneMode;
  initialQuestion?: string;
  guideContext?: ReportGuideContext;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

export const CrossSystemScreen: React.FC<Props> = ({
  profile,
  defaultTone,
  initialQuestion = "",
  guideContext,
  onBack,
  onComplete,
}) => {
  const [selected, setSelected] = useState<string[]>(PRESETS[0].ids);
  const [question, setQuestion] = useState(initialQuestion);
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lockedSummary, setLockedSummary] = useState("");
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
    evidenceCards: Array<{ system_id: string; system_name: string; summary_zh: string }>;
    ctx: Record<string, unknown>;
    offlineMd: string;
  } | null>(null);

  const toggleSystem = (id: string) => {
    lockedDraftRef.current = null;
    setLockedSummary("");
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

  const handleRun = async (withAi: boolean, forceRecast = false) => {
    setError("");
    const reqId = ++reqSeqRef.current;
    if (forceRecast) {
      lockedDraftRef.current = null;
      setLockedSummary("");
    }
    setLoading(true);
    try {
      const q = question.trim() || "请按选中体系分别独立分析我的核心格局与近期关键节点，再做横向对照与可核实建议";
      const draftKey = `${profile.id}|${selected.join(",")}`;
      let draft = lockedDraftRef.current?.key === draftKey ? lockedDraftRef.current : null;

      if (!draft) {
        const today = getDeviceToday();
        const tInfo = computeDailyTransitInfo(today);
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
            if (!mountedRef.current || reqId !== reqSeqRef.current) return;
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
          } else if (sid === "xiaochengtu") {
            const r = castXiaochengtuOffline({ question: q, cast_mode: "time" });
            evidenceCards.push({
              system_id: sid,
              system_name: "周易小成图九宫",
              summary_zh: formatChartDataChinese(sid, r.contextJson),
            });
          } else if (sid === "huangji-jingshi") {
            const r = calculateHuangjiJingshiOffline({ target_year: new Date().getFullYear(), question: q });
            evidenceCards.push({
              system_id: sid,
              system_name: "皇极经世",
              summary_zh: formatChartDataChinese(sid, r.contextJson),
            });
          } else if (sid === "yanqin") {
            const r = castYanqinOffline({ question: q });
            evidenceCards.push({
              system_id: sid,
              system_name: "演禽（二十八宿）",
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

        const offlineMd = [
          `## 跨术数多盘合参证据包（共联动 ${evidenceCards.length} 大体系）`,
          "",
          `- **档案**：${profile.name}（${profile.solar_date} ${profile.time_str} · ${profile.city}）`,
          `- **锁定流日**：\`${tInfo.dateStr} ${tInfo.ganZhiDay}日\``,
          "",
          ...evidenceCards.map((c, i) => `### ${i + 1}. ${c.system_name}\n${c.summary_zh.slice(0, 320)}…`),
          "",
          "> 已在手机本地完成所选体系的离线排盘与证据卡锁定。切到 **「提示词」** 可复制 **分体系独立分析 + 各自古籍溯源 + 横向对照表** 指令，或在 **「AI 解读」** 直接调用已配置模型。",
        ].join("\n");

        draft = {
          key: draftKey,
          reportId: `cross_${Date.now()}`,
          createdAt: new Date().toISOString(),
          today,
          tInfo,
          evidenceCards,
          ctx,
          offlineMd,
        };
        // B04: 锁定本次原盘与报告 ID，若后续 AI 请求失败重试，保持原卦/牌序/报告 ID 不变
        lockedDraftRef.current = draft;
        setLockedSummary(`多盘合参（${evidenceCards.length} 体系 · 报告 ID ${draft.reportId}）`);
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
          transitDate: draft.today,
          transitScope: "single_day",
        });
        aiDone = true;
      }

      // S1-RET-03 / S5.1: 用户中途返回离开页面后，迟到响应严禁抢回报告
      if (!mountedRef.current || reqId !== reqSeqRef.current) return;
      lockedDraftRef.current = null;
      setLockedSummary("");
      onComplete({
        id: draft.reportId,
        createdAt: draft.createdAt,
        skillId: "cross-system",
        skillName: `多盘合参（${draft.evidenceCards.length} 体系联动）`,
        tone,
        question: q,
        contextJson: draft.ctx,
        readingMarkdown: md,
        aiInterpreted: aiDone,
        imagesBase64: [],
        analysisDate: draft.today,
        analysisScope: "single_day",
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
    <div className="min-h-screen bg-obsidian pb-24 animate-page-enter">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3.5">
        <button type="button" aria-label="返回" onClick={onBack} className="p-2 rounded-xl bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-bold text-ink">多盘合参 · 跨术数联动工作台</h1>
          <p className="text-xs text-inkMuted">分体系独立推演 · 各自溯源古籍 · 横向对照印证</p>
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
                onClick={() => {
                  lockedDraftRef.current = null;
                  setLockedSummary("");
                  setSelected(p.ids);
                }}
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
            平衡客观
          </button>
          <button
            onClick={() => setTone("brutal_honest")}
            className={`py-2.5 rounded-xl text-xs border ${tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-panel text-inkMuted"}`}
          >
            纯挑短板不画饼
          </button>
        </div>

        {error && <div className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37]">{error}</div>}

        {lockedSummary && (
          <div className="rounded-xl bg-gold/10 border border-gold/40 p-3 text-xs text-ink space-y-2">
            <div className="font-medium text-gold">已锁定本次合参证据包（AI 重试沿用同一原盘与报告 ID）</div>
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
              onClick={() => handleRun(false)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-gold text-btnInk font-bold text-sm btn-press shadow-md"
            >
              <Zap className="w-4 h-4" />
              离线生成证据包
            </button>
            <button
              onClick={() => handleRun(true)}
              disabled={loading}
              className="flex items-center justify-center gap-1.5 py-4 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-sm disabled:opacity-60 btn-press shadow-sm"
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
