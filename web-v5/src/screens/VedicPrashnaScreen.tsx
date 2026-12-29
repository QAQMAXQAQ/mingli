import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, Dices, Loader2, Sparkles, Zap } from "lucide-react";
import { calculateVedicChartOffline } from "../engines/vedicEngine";
import { buildKp249Ascendant, lookupKp249, parseKp249Input } from "../engines/vedic/kp249Engine";
import { interpretChartOrCastDirect } from "../services/llmClient";
import { formatLocalDate } from "../utils/dateTime";
import { formatInstantForTimeZone, isValidTimeZone } from "../utils/timezoneUtils";
import { loadSkillFormState, saveSkillFormState } from "../utils/viewStateCache";
import type { BirthProfile, ReportGuideContext, ReportSession, SkillMeta, ToneMode } from "../types";

const SIGNS_ZH = [
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];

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
  }>(skill.id, initialQuestion);
  const [mode, setMode] = useState<"prashna" | "kp249">(cached?.mode ?? "prashna");
  const [question, setQuestion] = useState(cached?.question ?? initialQuestion);
  const [kpNum, setKpNum] = useState<string>(() => cached?.kpNum ?? randomKpNumber());
  const [tone, setTone] = useState<ToneMode>(cached?.tone ?? defaultTone);

  useEffect(() => {
    saveSkillFormState(skill.id, initialQuestion, { mode, question, kpNum, tone });
  }, [skill.id, initialQuestion, mode, question, kpNum, tone]);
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

    const reqId = ++reqSeqRef.current;
    if (forceRecast) clearLockedDraft();
    setLoading(true);
    try {
      const q = question.trim() || "请分析此事成败与近期流日应期";
      const draftKey = `${mode}|${mode === "kp249" ? numVal : "prashna"}|${profile.latitude}|${profile.longitude}|${profile.timezone}`;
      let draft = lockedDraftRef.current?.key === draftKey ? lockedDraftRef.current : null;

      if (!draft) {
        const now = new Date();
        // Use the SAME validated timezone to format `now` and calculate the chart so device TZ never mismatches profile TZ
        const prashnaTz = isValidTimeZone(profile.timezone)
          ? profile.timezone
          : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
        const castNow = formatInstantForTimeZone(now, prashnaTz);
        const nowDate = castNow.solarDate;
        const nowTime = castNow.timeStr;

        const res = calculateVedicChartOffline({
          solar_date: nowDate,
          time_str: nowTime,
          latitude: profile.latitude,
          longitude: profile.longitude,
          timezone: castNow.timeZone,
          dst_preference: castNow.dstPreference,
        });

        // Deterministic Tajika aspect check between Moon & Lagna/Jupiter
        const moonLon = res.chart.planets.moon.longitude;
        const jupLon = res.chart.planets.jupiter.longitude;
        const sep = Math.abs(moonLon - jupLon);
        const ang = sep > 180 ? 360 - sep : sep;
        const tajikaContact =
          ang < 15 || Math.abs(ang - 60) < 10 || Math.abs(ang - 120) < 10
            ? "Ithasala（入相吉合 · 成事信号强）"
            : Math.abs(ang - 90) < 10 || Math.abs(ang - 180) < 10
            ? "Mutthashila 紧张接触（需克服阻力与延迟）"
            : "Easarapha（相位分离 · 宜转守或另择时机）";

        // KP 1-249 独立离线引擎（整数角秒 · 27 宿 · Vimshottari 不等比例子分区 · 星座边界切分）
        const kpEntry = mode === "kp249" && numVal !== null ? lookupKp249(numVal) : null;
        const kpAscendant = kpEntry ? buildKp249Ascendant(kpEntry) : null;

        // 7-day Moon Gochara transit window (formatted in the exact cast timezone)
        const timing7Days = Array.from({ length: 7 }, (_, i) => {
          const dt = new Date(now.getTime() + i * 86400000);
          const dStr = formatLocalDate(dt, castNow.timeZone);
          const mSignIdx = Math.floor(((moonLon + i * 13.18) % 360) / 30) % 12;
          return {
            date: dStr,
            moon_sign: SIGNS_ZH[mSignIdx] + "座",
            hint: i === 0 ? "起问当日" : i === 2 || i === 5 ? "关键推进窗口" : "平稳过渡",
          };
        });

        const horaryChart = {
          ...res.chart,
          // KP 报数模式：第一宫上升必须使用报数上升（禁止把起盘时刻即时上升误作报数上升）
          lagna_ascendant: kpAscendant ?? res.chart.lagna_ascendant,
          // 即时卜卦盘不混入本命 120 年 Vimshottari 大运，避免误触发大运类释义
          vimshottari_dasha: [],
        };

        const ctx: Record<string, unknown> = {
          school: "vedic-prashna",
          prashna_mode: mode === "kp249" ? "KP 1-249 报数卜卦" : "古典即时提问盘 (Shatpanchasika + Tajika)",
          cast_time: `${nowDate} ${nowTime}`,
          cast_timezone: castNow.timeZone,
          cast_offset_label: castNow.offsetLabel,
          cast_utc_iso: castNow.utcIso,
          kp_number: kpEntry ? kpEntry.number : null,
          kp_mapping: kpEntry,
          instant_ascendant: mode === "kp249" ? res.chart.lagna_ascendant : null,
          tajika_contact: mode === "prashna" ? tajikaContact : null,
          chart_a: horaryChart,
          timing_7_days: timing7Days,
        };

        const offlineMd = [
          `## 离线印度占卜 · ${kpEntry ? `KP 第 ${kpEntry.number} 号卜卦` : "Prashna 即时提问盘"}`,
          "",
          `- **起盘时刻**：\`${nowDate} ${nowTime}\`（${castNow.timeZone} ${castNow.offsetLabel} · ${profile.city} ${Math.abs(profile.longitude).toFixed(1)}°${profile.longitude >= 0 ? "E" : "W"}）`,
          kpEntry
            ? `- **KP 报数上升（第 ${kpEntry.number} 号）**：**${kpEntry.sign_zh} ${kpEntry.start_dms}**（子分区 \`${kpEntry.start_dms}–${kpEntry.end_dms}\`，取值：${kpEntry.chosen_rule}）`
            : `- **提问上升（Prashna Lagna）**：**${res.chart.lagna_ascendant.sign}** ${res.chart.lagna_ascendant.degree_in_sign}°（${res.chart.lagna_ascendant.nakshatra}）`,
          kpEntry
            ? `- **KP 三级主星**：星座主 **${kpEntry.sign_lord}** ｜ 宿主 **${kpEntry.star_lord}**（${kpEntry.nakshatra}） ｜ 子主 **${kpEntry.sub_lord}**`
            : "",
          kpEntry
            ? `- **起盘时刻即时上升（仅作时刻参考，非 KP 报数上升）**：${res.chart.lagna_ascendant.sign} ${res.chart.lagna_ascendant.degree_in_sign}°（${res.chart.lagna_ascendant.nakshatra}）`
            : "",
          `- **月亮状态（Chandra）**：**${res.chart.planets.moon.sign}** ${res.chart.planets.moon.degree_in_sign}°（${res.chart.planets.moon.nakshatra}）`,
          mode === "prashna" ? `- **Tajika 接触相位**：**${tajikaContact}**` : "",
          `- **未来 7 日月亮过境应期**：${timing7Days.map((t) => `${t.date.slice(5)}(${t.moon_sign}·${t.hint})`).join(" → ")}`,
          "",
          kpEntry
            ? "> 已在手机本地完成 KP 1–249 整数角秒离线起盘（报数上升与起盘即时上升严格分离），点击上方「提示词」或「AI 解读」可按 KP 报数规则展开推演。"
            : "> 已在手机本地离线起盘，点击上方「提示词」或「AI 解读」可按《五十六颂》《提问之道》展开因果推演。",
        ]
          .filter(Boolean)
          .join("\n");

        draft = {
          key: draftKey,
          reportId: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          skillName: mode === "kp249" ? `印度 KP 卜卦 (#${numVal})` : "印度 Prashna 即时提问盘",
          ctx,
          offlineMd,
        };
        lockedDraftRef.current = draft;
        setLockedSummary(`${draft.skillName}（起盘时刻 ${nowDate} ${nowTime}）`);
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
