import React, { useState } from "react";
import { ArrowLeft, Camera, Loader2, ShieldCheck } from "lucide-react";
import { analyzeKanxiang } from "../api";
import { compressImageFile } from "../imageCompress";
import type { ReportSession, SkillMeta, ToneMode } from "../types";

interface Props {
  skill: SkillMeta;
  defaultTone: ToneMode;
  onBack: () => void;
  onComplete: (session: ReportSession) => void;
}

const TYPE_OPTIONS = [
  { id: "face", label: "面相（正面）", guide: "正面平视镜头、光线均匀、尽量露出额头与双耳，避免强美颜滤镜。" },
  { id: "palm_left", label: "左手手相", guide: "自然光下左手掌心摊平、五指微拢、对焦掌纹，避免反光过曝。" },
  { id: "palm_right", label: "右手手相", guide: "自然光下右手掌心摊平、五指微拢、对焦掌纹，避免反光过曝。" },
  { id: "palm_both", label: "左右双手对比", guide: "可同时选择左手和右手共 2 张掌心照片进行先天/后天对比。" },
  { id: "guxiang", label: "骨相", guide: "正面或微侧自然光拍摄，呈现颧骨、下颌线与头型轮廓。" },
  { id: "tixiang", label: "体相", guide: "自然站姿半身/全身照，衣着合身即可，无需暴露隐私部位。" },
];

export const KanxiangScreen: React.FC<Props> = ({ skill, defaultTone, onBack, onComplete }) => {
  const [kxType, setKxType] = useState("face");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [focus, setFocus] = useState("");
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [loading, setLoading] = useState(false);
  const [stepMsg, setStepMsg] = useState("");
  const [error, setError] = useState("");

  const activeOpt = TYPE_OPTIONS.find((o) => o.id === kxType) || TYPE_OPTIONS[0];
  const maxFiles = kxType === "palm_both" ? 2 : 1;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []).slice(0, maxFiles);
    setFiles(picked);
    previews.forEach((url) => URL.revokeObjectURL(url));
    setPreviews(picked.map((f) => URL.createObjectURL(f)));
    setError("");
  };

  const handleAnalyze = async () => {
    if (files.length === 0) {
      setError("请先拍照或从相册选择照片");
      return;
    }
    setError("");
    setLoading(true);
    try {
      setStepMsg("正在端侧压缩图片（长边 1280px）...");
      const compressed = await Promise.all(files.map((f) => compressImageFile(f, 1280, 0.85)));
      setStepMsg("正在进行多模态特征识别与原图引线标注...");
      const res = await analyzeKanxiang(kxType, compressed, focus, tone);

      if (!res.image_valid) {
        setError(`照片质检未通过：${res.retake_advice || "光线或清晰度不足，请按提示重新拍摄。"}`);
        return;
      }

      onComplete({
        id: `rep_${Date.now()}`,
        createdAt: new Date().toISOString(),
        skillId: skill.id,
        skillName: `AI 看相 · ${activeOpt.label}`,
        tone,
        question: focus.trim() || `${activeOpt.label}综合观察`,
        contextJson: { type: kxType, features: res.features },
        readingMarkdown: res.reading_markdown,
        imagesBase64: res.annotated_images_base64,
        features: res.features,
        isPrivatePhoto: true,
        history: [],
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setStepMsg("");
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
          <p className="text-xs text-inkMuted">多模态识别 + Pillow 原图防重叠引线标注</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-xl mx-auto">
        <div className="flex items-start gap-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 text-xs text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          <span>隐私红线：照片仅在服务端内存中完成识别与引线绘制，严禁落盘或入库，本机历史记录默认不保存原图。</span>
        </div>

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">选择看相类型</label>
          <div className="grid grid-cols-3 gap-2">
            {TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setKxType(opt.id);
                  setFiles([]);
                  setPreviews([]);
                }}
                className={`py-2 px-2 rounded-xl text-xs border ${
                  kxType === opt.id ? "border-gold bg-gold/15 text-gold" : "border-white/10 bg-panel text-inkMuted"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-panel border border-gold/25 p-3.5 text-xs text-inkMuted">
          <span className="text-gold font-medium">拍摄指引：</span>
          {activeOpt.guide}
        </div>

        <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/15 bg-panel p-6 cursor-pointer hover:border-gold/50">
          <Camera className="w-8 h-8 text-gold" />
          <span className="text-sm text-ink">
            {files.length > 0 ? `已选 ${files.length} 张照片（点击重选）` : `点击拍照或从相册选择（最多 ${maxFiles} 张）`}
          </span>
          <input
            type="file"
            accept="image/*"
            multiple={maxFiles > 1}
            className="hidden"
            onChange={handleFilePick}
          />
        </label>

        {previews.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {previews.map((src, i) => (
              <img
                key={i}
                src={src}
                alt="预览"
                className="w-full h-44 object-cover rounded-xl border border-white/10"
              />
            ))}
          </div>
        )}

        <div>
          <label className="block text-xs text-inkMuted mb-1.5">重点关注方向（选填）</label>
          <input
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder="例如：性格特质、事业节奏、决策风格"
            className="w-full rounded-xl bg-panel border border-white/10 px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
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

        <button
          onClick={handleAnalyze}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
          {loading ? stepMsg || "正在识别与标注..." : "开始识别并生成引线标注图"}
        </button>
      </div>
    </div>
  );
};
