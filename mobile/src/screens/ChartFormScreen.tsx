import React, { useState } from "react";
import { ArrowLeft, Loader2, Sparkles, Upload } from "lucide-react";
import { runChart, runVedic, uploadVedicChart } from "../api";
import { compressImageFile } from "../imageCompress";
import type { BirthProfile, ReportSession, SkillMeta, ToneMode } from "../types";

interface Props {
  skill: SkillMeta;
  profile: BirthProfile;
  profiles: BirthProfile[];
  defaultTone: ToneMode;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

export const ChartFormScreen: React.FC<Props> = ({
  skill,
  profile,
  profiles,
  defaultTone,
  onBack,
  onComplete,
}) => {
  const [subsystem, setSubsystem] = useState(skill.sub_options[0] || "西洋占星");
  const [question, setQuestion] = useState("");
  const [lifeEvents, setLifeEvents] = useState("");
  const [partnerId, setPartnerId] = useState(profiles[Math.min(1, profiles.length - 1)]?.id || profile.id);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [error, setError] = useState("");

  const isVedic = skill.category === "vedic";
  const isVedicReader = skill.id === "vedic-reader";
  const isSynastry = skill.id === "vedic-synastry";
  const isRectifier = skill.id === "vedic-rectifier";

  const handleSubmit = async () => {
    setError("");
    setLoading(true);
    try {
      if (isVedicReader) {
        if (!uploadFile) {
          throw new Error("请先选择星盘截图或 PDF 文件");
        }
        setLoadingStep("正在压缩并上传星盘（仅内存解析）...");
        const fileToSend = uploadFile.type.startsWith("image/")
          ? await compressImageFile(uploadFile, 1600, 0.88)
          : uploadFile;
        const res = await uploadVedicChart(fileToSend, question || "请解析这份吠陀星盘", tone);
        onComplete({
          id: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          skillId: skill.id,
          skillName: skill.name,
          tone,
          question: question || "星盘识图解析",
          contextJson: { source: "uploaded_chart_file" },
          readingMarkdown: res.reading_markdown,
          imagesBase64: [],
          history: [],
        });
        return;
      }

      if (isVedic) {
        setLoadingStep("正在计算恒星黄道（Lahiri）星盘与大运 → 生成解读...");
        const partner = profiles.find((p) => p.id === partnerId);
        const res = await runVedic({
          skill_id: skill.id,
          solar_date: profile.solar_date,
          time_str: profile.time_str,
          latitude: profile.latitude,
          longitude: profile.longitude,
          timezone: profile.timezone,
          question,
          life_events: isRectifier ? lifeEvents : undefined,
          person_b: isSynastry && partner
            ? {
                name: partner.name,
                solar_date: partner.solar_date,
                time_str: partner.time_str,
                latitude: partner.latitude,
                longitude: partner.longitude,
                timezone: partner.timezone,
              }
            : undefined,
          tone,
        });
        onComplete({
          id: `rep_${Date.now()}`,
          createdAt: new Date().toISOString(),
          skillId: skill.id,
          skillName: skill.name,
          tone,
          question: question || skill.name,
          contextJson: res.chart_data,
          readingMarkdown: res.reading_markdown,
          imagesBase64: [],
          history: [],
        });
        return;
      }

      // bazi-ziwei or mingyu
      setLoadingStep("正在调用 Node.js 确定性引擎计算真太阳时与盘面 → 生成解读...");
      const res = await runChart({
        skill_id: skill.id as "bazi-ziwei" | "mingyu",
        solar_date: profile.solar_date,
        time_str: profile.time_str,
        longitude: profile.longitude,
        gender: profile.gender,
        subsystem: skill.id === "mingyu" ? subsystem : undefined,
        question,
        tone,
      });

      onComplete({
        id: `rep_${Date.now()}`,
        createdAt: new Date().toISOString(),
        skillId: skill.id,
        skillName: skill.id === "mingyu" ? `${skill.name} · ${subsystem}` : skill.name,
        tone,
        question: question || "综合排盘分析",
        contextJson: {
          true_solar_time_info: res.true_solar_time_info,
          bazi: res.bazi_json,
          ziwei: res.ziwei_json,
        },
        readingMarkdown: res.reading_markdown,
        imagesBase64: [],
        history: [],
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setLoadingStep("");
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
          <p className="text-xs text-inkMuted">{skill.category_label}</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        <div className="rounded-2xl bg-panel border border-white/10 p-4 text-xs text-inkMuted leading-relaxed">
          {skill.description}
        </div>

        {!isVedicReader && (
          <div className="rounded-2xl bg-panel border border-gold/25 p-4">
            <div className="text-xs text-gold mb-1">当前生辰档案</div>
            <div className="text-sm font-medium text-ink">
              {profile.name}（{profile.gender === "male" ? "男" : "女"}）
            </div>
            <div className="text-xs text-inkMuted mt-0.5">
              公历 {profile.solar_date} {profile.time_str} · {profile.city} ({profile.longitude.toFixed(2)}°E)
            </div>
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
            <label className="block text-xs text-inkMuted mb-1.5">过往重大人生事件时间线（用于反推生时）</label>
            <textarea
              rows={3}
              value={lifeEvents}
              onChange={(e) => setLifeEvents(e.target.value)}
              placeholder="例如：2018年7月大学毕业、2021年10月入职大厂、2024年5月结婚..."
              className="w-full rounded-xl bg-panel border border-white/10 p-3 text-sm text-ink outline-none focus:border-gold"
            />
          </div>
        )}

        {isVedicReader && (
          <div>
            <label className="block text-xs text-inkMuted mb-1.5">上传吠陀星盘截图或 PDF</label>
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 bg-panel p-6 cursor-pointer hover:border-gold/50">
              <Upload className="w-7 h-7 text-gold" />
              <span className="text-sm text-ink">
                {uploadFile ? uploadFile.name : "点击选择图片或 PDF 文件"}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
        )}

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">具体想问的问题（选填）</label>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="例如：未来 1–2 年事业转型方向？或者留空做全面分析"
            className="w-full rounded-xl bg-panel border border-white/10 p-3 text-sm text-ink outline-none focus:border-gold"
          />
        </div>

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">解读风格</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setTone("balanced")}
              className={`py-2.5 rounded-xl text-sm border ${
                tone === "balanced" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
              }`}
            >
              平衡客观
            </button>
            <button
              onClick={() => setTone("brutal_honest")}
              className={`py-2.5 rounded-xl text-sm border ${
                tone === "brutal_honest" ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
              }`}
            >
              纯挑短板不画饼
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {loading ? loadingStep || "正在排盘解读..." : "开始确定性排盘并解读"}
        </button>
      </div>
    </div>
  );
};
