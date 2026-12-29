import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Sparkles, Upload, Zap } from "lucide-react";
import { DateTimeCityPicker, type BirthTimeCityValue } from "../components/DateTimeCityPicker";
import { calculateWesternAstroOffline } from "../engines/astroEngine";
import { calculateBaziZiweiOffline } from "../engines/baziZiweiEngine";
import { calculateQizhengOffline } from "../engines/qizhengEngine";
import { calculateVedicChartOffline } from "../engines/vedicEngine";
import { compressImageFile } from "../imageCompress";
import { analyzeVedicImageDirect, interpretChartOrCastDirect } from "../services/llmClient";
import { getDeviceToday } from "../utils/dateTime";
import { formatInstantForTimeZone, isValidTimeZone } from "../utils/timezoneUtils";
import { loadSkillFormState, saveSkillFormState } from "../utils/viewStateCache";
import type { BirthProfile, ReportGuideContext, ReportSession, SkillMeta, ToneMode } from "../types";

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

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      resolve(res.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
}

export const ChartFormScreen: React.FC<Props> = ({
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
    subsystem: string;
    gender: "male" | "female";
    birth: BirthTimeCityValue;
    question: string;
    lifeEvents: string;
    partnerId: string;
    tone: ToneMode;
  }>(skill.id, initialQuestion);
  const [subsystem, setSubsystem] = useState(cached?.subsystem ?? (skill.sub_options[0] || "西洋占星"));
  const [gender, setGender] = useState<"male" | "female">(cached?.gender ?? profile.gender);
  const [birth, setBirth] = useState<BirthTimeCityValue>(
    cached?.birth ?? {
      solar_date: profile.solar_date,
      time_str: profile.time_str,
      city: profile.city,
      latitude: profile.latitude,
      longitude: profile.longitude,
      timezone: profile.timezone,
      dst_preference: profile.dst_preference,
      use_true_solar_time: profile.use_true_solar_time !== false,
    }
  );
  const [question, setQuestion] = useState(cached?.question ?? initialQuestion);
  const [lifeEvents, setLifeEvents] = useState(cached?.lifeEvents ?? "");
  const [partnerId, setPartnerId] = useState(
    cached?.partnerId ?? (profiles[Math.min(1, profiles.length - 1)]?.id || profile.id)
  );
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [tone, setTone] = useState<ToneMode>(cached?.tone ?? defaultTone);

  useEffect(() => {
    saveSkillFormState(skill.id, initialQuestion, {
      subsystem,
      gender,
      birth,
      question,
      lifeEvents,
      partnerId,
      tone,
    });
  }, [skill.id, initialQuestion, subsystem, gender, birth, question, lifeEvents, partnerId, tone]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const mountedRef = useRef(true);
  const reqSeqRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isVedic = skill.category === "vedic";
  const isVedicReader = skill.id === "vedic-reader";
  const isSynastry = skill.id === "vedic-synastry";
  const isRectifier = skill.id === "vedic-rectifier";

  const handleRun = async (withAi: boolean) => {
    setError("");
    const reqId = ++reqSeqRef.current;
    setLoading(true);
    try {
      if (isVedicReader) {
        if (!uploadFile) throw new Error("请先选择星盘截图");
        const compressed = await compressImageFile(uploadFile, 1400, 0.85);
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        const b64 = await fileToBase64(compressed);
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        const md = await analyzeVedicImageDirect({
          imageBase64: b64,
          question: question || "请解析这份吠陀星盘",
          tone,
        });
        // S5.1: ChartForm 图片识别退出后，迟到响应严禁调用 onComplete 抢回界面
        if (!mountedRef.current || reqId !== reqSeqRef.current) return;
        onComplete({
          id: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          skillId: skill.id,
          skillName: skill.name,
          tone,
          question: question || "吠陀星盘识图解析",
          contextJson: { source: "uploaded_chart_image" },
          readingMarkdown: md,
          aiInterpreted: true,
          imagesBase64: [],
          guideContext,
          history: [],
        });
        return;
      }

      let contextJson: Record<string, unknown> = {};
      let offlineMd = "";
      let skillName = skill.name;

      if (isVedic) {
        const now = new Date();
        const prashnaTz = isValidTimeZone(profile.timezone) ? profile.timezone : "UTC";
        const castNow = skill.id === "vedic-prashna" ? formatInstantForTimeZone(now, prashnaTz) : null;
        const baseInput =
          skill.id === "vedic-prashna" && castNow
            ? {
                solar_date: castNow.solarDate,
                time_str: castNow.timeStr,
                latitude: profile.latitude,
                longitude: profile.longitude,
                timezone: castNow.timeZone,
                dst_preference: castNow.dstPreference,
              }
            : {
                solar_date: birth.solar_date,
                time_str: birth.time_str,
                latitude: birth.latitude,
                longitude: birth.longitude,
                timezone: birth.timezone,
                dst_preference: birth.dst_preference,
              };
        const resA = calculateVedicChartOffline(baseInput);
        contextJson = { chart_a: resA.chart };
        offlineMd = resA.offlineMarkdown;

        if (isSynastry) {
          const partner = profiles.find((p) => p.id === partnerId);
          // B10: 合盘双方为同一档案时明确提示，不静默默认自己与自己合盘
          if (!partner || partner.id === profile.id) {
            throw new Error("合盘双方当前为同一档案，请先在设置中新增或选择另一位对象的生辰档案，再进行双人合盘。");
          }
          const resB = calculateVedicChartOffline({
            solar_date: partner.solar_date,
            time_str: partner.time_str,
            latitude: partner.latitude,
            longitude: partner.longitude,
            timezone: partner.timezone,
            dst_preference: partner.dst_preference,
          });
          contextJson.chart_b = resB.chart;
          offlineMd += `\n\n### 合盘对象（${partner.name}）\n- 上升：${resB.chart.lagna_ascendant.sign} · 月亮：${resB.chart.planets.moon.sign}（${resB.chart.planets.moon.nakshatra}）`;
        }
        if (isRectifier && lifeEvents.trim()) {
          contextJson.life_events = lifeEvents.trim();
        }
      } else if (skill.id === "qizheng-siyu") {
        const res = calculateQizhengOffline({
          solar_date: birth.solar_date,
          time_str: birth.time_str,
          latitude: birth.latitude,
          longitude: birth.longitude,
          timezone: birth.timezone,
          dst_preference: birth.dst_preference,
        });
        contextJson = res.contextJson;
        offlineMd = res.offlineMarkdown;
      } else if (skill.id === "western-astro") {
        const res = calculateWesternAstroOffline({
          solar_date: birth.solar_date,
          time_str: birth.time_str,
          latitude: birth.latitude,
          longitude: birth.longitude,
          timezone: birth.timezone,
          dst_preference: birth.dst_preference,
        });
        contextJson = res.contextJson;
        offlineMd = res.offlineMarkdown;
      } else if (skill.id === "bazi") {
        const res = calculateBaziZiweiOffline({
          solar_date: birth.solar_date,
          time_str: birth.time_str,
          longitude: birth.longitude,
          timezone: birth.timezone,
          dst_preference: birth.dst_preference,
          gender,
          use_true_solar_time: birth.use_true_solar_time,
        });
        const p = res.contextJson.bazi.pillars;
        const fourStr = `${p.year.gan_zhi} ${p.month.gan_zhi} ${p.day.gan_zhi} ${p.hour.gan_zhi}`;
        contextJson = {
          school: "bazi",
          true_solar_time_info: res.contextJson.true_solar_time_info,
          gender: gender === "male" ? "男" : "女",
          bazi: res.contextJson.bazi,
        };
        offlineMd = `> 已在手机本地离线排出四柱八字（\`${fourStr}\` · 日主 \`${res.contextJson.bazi.day_master}\`）。上方可点选 **大运 → 流年 → 流月 → 流日** 四级时间轴与神煞/刑冲合害查古籍出处；点击上方金色按钮可一键复制纯中文提示词或联网 AI 深度解读。`;
      } else if (skill.id === "ziwei") {
        const res = calculateBaziZiweiOffline({
          solar_date: birth.solar_date,
          time_str: birth.time_str,
          longitude: birth.longitude,
          timezone: birth.timezone,
          dst_preference: birth.dst_preference,
          gender,
          use_true_solar_time: birth.use_true_solar_time,
        });
        contextJson = {
          school: "ziwei",
          true_solar_time_info: res.contextJson.true_solar_time_info,
          ziwei: res.contextJson.ziwei,
        };
        offlineMd = `> 已在手机本地离线排出紫微斗数十二宫（\`${res.contextJson.ziwei.five_elements_class}\` · 命宫 \`${res.contextJson.ziwei.ming_palace}\`）。上方可点选任意宫位查看**三方四正动态连线**、切换**飞星盘/四化盘**与**本命/大限/流年/流日**叠宫；点击上方按钮可一键复制提示词或联网 AI 深度解读。`;
      } else {
        const res = calculateBaziZiweiOffline({
          solar_date: birth.solar_date,
          time_str: birth.time_str,
          longitude: birth.longitude,
          gender,
          use_true_solar_time: birth.use_true_solar_time,
        });
        contextJson = skill.id === "mingyu" ? { subsystem, ...res.contextJson } : res.contextJson;
        offlineMd = res.offlineMarkdown;
        if (skill.id === "mingyu") skillName = `${skill.name} · ${subsystem}`;
      }

      let finalMarkdown = offlineMd;
      let aiDone = false;
      if (withAi) {
        finalMarkdown = await interpretChartOrCastDirect({
          skillId: skill.id,
          question: question.trim() || (skill.id === "mingyu" ? `请按${subsystem}体系详断` : "全面客观解读"),
          contextJson,
          tone,
        });
        aiDone = true;
      }

      if (!mountedRef.current || reqId !== reqSeqRef.current) return;
      onComplete({
        id: `rep_${Date.now()}`,
        createdAt: new Date().toISOString(),
        skillId: skill.id,
        skillName,
        tone,
        question: question.trim() || skillName,
        contextJson,
        readingMarkdown: finalMarkdown,
        aiInterpreted: aiDone,
        imagesBase64: [],
        analysisDate: getDeviceToday(),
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
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/90 backdrop-blur border-b border-line px-4 py-3.5">
        <button type="button" aria-label="返回" onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-semibold text-ink">{skill.name}</h1>
          <p className="text-xs text-inkMuted">{skill.category_label} · 本地离线计算</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        <div className="rounded-2xl bg-panel border border-white/10 p-4 text-xs text-inkMuted leading-relaxed">
          {skill.description}
        </div>

        {!isVedicReader && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gold">生辰与排盘参数（可临时调整）</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setGender("male")}
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    gender === "male" ? "bg-gold text-btnInk border-gold font-medium" : "bg-obsidian border-line text-inkMuted"
                  }`}
                >
                  男命
                </button>
                <button
                  type="button"
                  onClick={() => setGender("female")}
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    gender === "female" ? "bg-gold text-btnInk border-gold font-medium" : "bg-obsidian border-line text-inkMuted"
                  }`}
                >
                  女命
                </button>
              </div>
            </div>
            <DateTimeCityPicker value={birth} onChange={setBirth} />
          </div>
        )}

        {skill.id === "mingyu" && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">选择子体系</label>
            <select
              value={subsystem}
              onChange={(e) => setSubsystem(e.target.value)}
              className="w-full rounded-xl bg-panel border border-white/10 px-3 py-3 text-sm text-ink outline-none focus:border-gold"
            >
              {skill.sub_options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}

        {isSynastry && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">选择合盘对象（B 档案）</label>
            <select
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className="w-full rounded-xl bg-panel border border-white/10 px-3 py-3 text-sm text-ink outline-none focus:border-gold"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}（{p.solar_date} {p.time_str}）
                </option>
              ))}
            </select>
          </div>
        )}

        {isRectifier && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">过往重大人生事件时间线</label>
            <textarea
              rows={3}
              value={lifeEvents}
              onChange={(e) => setLifeEvents(e.target.value)}
              placeholder="例如：2018年毕业、2021年换工作、2024年结婚..."
              className="w-full rounded-xl bg-panel border border-white/10 p-3 text-sm text-ink outline-none focus:border-gold"
            />
          </div>
        )}

        {isVedicReader && (
          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 bg-panel p-6 cursor-pointer hover:border-gold/50">
            <Upload className="w-7 h-7 text-gold" />
            <span className="text-sm text-ink">{uploadFile ? uploadFile.name : "点击选择星盘截图"}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
            />
          </label>
        )}

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">具体想问的问题（选填）</label>
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：未来 1–2 年事业转型方向？"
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

        {isVedicReader ? (
          <button
            onClick={() => handleRun(true)}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {loading ? "正在直连视觉模型解析..." : "上传识图并解读"}
          </button>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleRun(false)}
                disabled={loading}
                className="flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-gold text-btnInk font-bold text-sm shadow-sm btn-press"
              >
                <Zap className="w-4 h-4" />
                仅离线秒出盘
              </button>
              <button
                onClick={() => handleRun(true)}
                disabled={loading}
                className="flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-panel border border-gold/45 text-gold font-semibold text-sm disabled:opacity-60 btn-press"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {loading ? "AI 解读中..." : "排盘 + AI 深解"}
              </button>
            </div>
            <p className="text-[11px] text-inkMuted text-center">
              推荐先「仅离线秒出盘」：免账号免密钥生成可编辑提示词并一键复制；右侧直连仅在已配置个人 API Key 时调用。
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
