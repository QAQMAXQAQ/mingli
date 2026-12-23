import React, { useEffect, useState } from "react";
import { Check, Copy, Share2, Sparkles, X } from "lucide-react";
import type { TransitScope } from "./DailyTransitBar";
import { buildUnifiedPrompt, type RuleInjectionMode } from "../services/promptBuilder";
import type { ToneMode } from "../types";

interface Props {
  skillId: string;
  skillName: string;
  defaultQuestion: string;
  defaultTone: ToneMode;
  contextJson: Record<string, unknown>;
  transitDate?: string;
  transitScope?: TransitScope;
  onClose: () => void;
}

export const PromptExportSheet: React.FC<Props> = ({
  skillId,
  skillName,
  defaultQuestion,
  defaultTone,
  contextJson,
  transitDate,
  transitScope = "single_day",
  onClose,
}) => {
  const [tone, setTone] = useState<ToneMode>(defaultTone);
  const [ruleMode, setRuleMode] = useState<RuleInjectionMode>("matched");
  const [tScope, setTScope] = useState<TransitScope>(transitScope);
  const [includeClassics, setIncludeClassics] = useState(true);
  const [includeSkillQuotes, setIncludeSkillQuotes] = useState(false);
  const [question, setQuestion] = useState(defaultQuestion);
  const [promptText, setPromptText] = useState("正在离线组装纯中文自包含 AI 提示词...");
  const [counts, setCounts] = useState({ classics: 0, quotes: 0 });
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
      includeClassics,
      includeSkillQuotes,
      transitDate,
      transitScope: tScope,
    }).then((res) => {
      if (!active) return;
      setPromptText(res.fullStandalonePrompt);
      setCounts({ classics: res.classics.length, quotes: res.matchedEntries.length });
    });
    return () => {
      active = false;
    };
  }, [skillId, skillName, question, contextJson, tone, ruleMode, includeClassics, includeSkillQuotes, transitDate, tScope]);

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
        await navigator.share({ title: `${skillName} · AI 解盘提示词`, text: promptText });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border border-line p-5 safe-bottom-sheet shadow-2xl space-y-3 animate-sheet-up"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-gold shrink-0" />
            <h2 className="font-cn-serif text-sm font-bold text-ink truncate">一键生成纯中文 AI 提示词</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭提示词弹窗"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-inkMuted hover:text-ink hover:bg-panelLight shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[11px] text-inkMuted">
          已转为纯中文结构化盘面（自动过滤英文与内部思考指令），附带 {counts.classics} 条古籍原典。直接复制粘贴到 DeepSeek / 豆包 / ChatGPT 即可！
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

        {/* Transit scope selector */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: "single_day", label: "精细到当日流日" },
            { id: "next_7_days", label: "未来 7 日逐日" },
            { id: "natal_only", label: "仅本命/原卦" },
          ].map((sc) => (
            <button
              key={sc.id}
              onClick={() => setTScope(sc.id as TransitScope)}
              className={`py-1.5 rounded-lg text-[11px] border ${
                tScope === sc.id ? "border-gold bg-gold/15 text-gold font-medium" : "bg-obsidian border-line text-inkMuted"
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>

        {/* Citation inclusion checkboxes */}
        <div className="flex flex-wrap gap-2 text-xs">
          <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-obsidian border border-line cursor-pointer">
            <input
              type="checkbox"
              checked={includeClassics}
              onChange={(e) => setIncludeClassics(e.target.checked)}
              className="accent-[#b85a3a]"
            />
            <span className="text-ink">附带古典书籍原典</span>
          </label>
          <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-obsidian border border-line cursor-pointer">
            <input
              type="checkbox"
              checked={includeSkillQuotes}
              onChange={(e) => setIncludeSkillQuotes(e.target.checked)}
              className="accent-[#b85a3a]"
            />
            <span className="text-ink">附带知识库原话</span>
          </label>
          <button
            type="button"
            onClick={() => setRuleMode(ruleMode === "matched" ? "full" : "matched")}
            className="px-2.5 py-1.5 rounded-lg bg-obsidian border border-line text-gold text-[11px]"
          >
            {ruleMode === "matched" ? "模式：精准命中（省字数）" : "模式：完整规则"}
          </button>
        </div>

        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="补充你的具体提问（选填）"
          className="w-full rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
        />

        <div>
          <div className="flex items-center justify-between text-[11px] text-inkMuted mb-1">
            <span>纯中文提示词预览</span>
            <span>约 {promptText.length} 字</span>
          </div>
          <textarea
            readOnly
            rows={8}
            value={promptText}
            className="w-full rounded-xl bg-obsidian border border-line p-2.5 text-[11px] text-ink leading-relaxed outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            onClick={handleCopy}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gold text-btnInk font-semibold text-sm"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "已复制纯中文提示词！" : "一键复制提示词"}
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
