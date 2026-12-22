import React, { useEffect, useState } from "react";
import { Check, Copy, Share2, Sparkles, X } from "lucide-react";
import { buildUnifiedPrompt, type RuleInjectionMode } from "../services/promptBuilder";
import type { ToneMode } from "../types";

interface Props {
  skillId: string;
  skillName: string;
  defaultQuestion: string;
  defaultTone: ToneMode;
  contextJson: Record<string, unknown>;
  onClose: () => void;
}

export const PromptExportSheet: React.FC<Props> = ({
  skillId,
  skillName,
  defaultQuestion,
  defaultTone,
  contextJson,
  onClose,
}) => {
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [ruleMode, setRuleMode] = useState<RuleInjectionMode>("matched");
  const [question, setQuestion] = useState(defaultQuestion);
  const [promptText, setPromptText] = useState("正在离线组装自包含 AI 提示词...");
  const [hitCount, setHitCount] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    buildUnifiedPrompt({
      skillId,
      skillName,
      question,
      contextJson,
      tone,
      ruleMode,
    }).then((res) => {
      if (!active) return;
      setPromptText(res.fullStandalonePrompt);
      setHitCount(res.matchedEntries.length);
    });
    return () => {
      active = false;
    };
  }, [skillId, skillName, question, contextJson, tone, ruleMode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = promptText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${skillName} · AI 解盘提示词`,
          text: promptText,
        });
        return;
      } catch {
        // User cancelled or share unsupported, fall back to copy
      }
    }
    await handleCopy();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-panel border border-line p-5 shadow-2xl space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-gold" />
            <h2 className="text-sm font-semibold text-ink">一键生成 AI 提示词（零 API Key 可用）</h2>
          </div>
          <button onClick={onClose} className="p-1 text-inkMuted hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[11px] text-inkMuted">
          已离线打包确定性盘面数据 + 命中的 {hitCount} 条本地知识库原文与出处。复制后可直接发给 DeepSeek / Gemini / ChatGPT / Claude App！
        </p>

        {/* Style selector */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: "balanced", label: "平衡客观" },
            { id: "brutal_honest", label: "纯挑短板" },
            { id: "academic_cited", label: "学术溯源" },
          ].map((s) => (
            <button
              key={s.id}
              onClick={() => setTone(s.id as ToneMode)}
              className={`py-1.5 rounded-lg text-xs border ${
                tone === s.id ? "bg-gold text-btnInk border-gold font-medium" : "bg-obsidian border-line text-inkMuted"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Knowledge injection level */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() => setRuleMode("matched")}
            className={`py-1.5 rounded-lg text-xs border ${
              ruleMode === "matched" ? "border-gold bg-gold/15 text-gold font-medium" : "bg-obsidian border-line text-inkMuted"
            }`}
          >
            精简命中规则 + 出处（推荐）
          </button>
          <button
            onClick={() => setRuleMode("full")}
            className={`py-1.5 rounded-lg text-xs border ${
              ruleMode === "full" ? "border-gold bg-gold/15 text-gold font-medium" : "bg-obsidian border-line text-inkMuted"
            }`}
          >
            完整 Skill 规则
          </button>
        </div>

        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="补充你的具体提问（选填）"
          className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
        />

        {/* Prompt preview */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-inkMuted mb-1">
            <span>提示词预览</span>
            <span>约 {promptText.length} 字</span>
          </div>
          <textarea
            readOnly
            rows={8}
            value={promptText}
            className="w-full rounded-xl bg-obsidian border border-line p-2.5 text-[11px] font-mono text-inkMuted leading-relaxed outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gold text-btnInk font-semibold text-sm"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "已复制到剪贴板！" : "一键复制提示词"}
          </button>
          <button
            onClick={handleShare}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-obsidian border border-line text-ink font-medium text-sm"
          >
            <Share2 className="w-4 h-4 text-gold" />
            分享到外部 App
          </button>
        </div>
      </div>
    </div>
  );
};
