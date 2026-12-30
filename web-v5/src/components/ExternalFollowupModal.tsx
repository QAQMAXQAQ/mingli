import React, { useMemo, useState } from "react";
import { Check, Copy, MessageSquarePlus, X } from "lucide-react";
import { SheetGrip } from "./SheetGrip";
import {
  buildExternalFollowupPrompt,
  estimatePromptStats,
  EXTERNAL_FOLLOWUP_PRESETS,
} from "../services/promptWorkspaceUtils";
import type { CrossSystemMode, ExternalFollowupKind, PromptAttachedItem } from "../types";

interface Props {
  reportId?: string;
  skillId?: string;
  skillName: string;
  originalQuestion: string;
  contextJson?: Record<string, unknown>;
  transitDate?: string;
  crossSystemMode?: CrossSystemMode;
  attachedItems?: PromptAttachedItem[];
  onClose: () => void;
}

export const ExternalFollowupModal: React.FC<Props> = ({
  reportId,
  skillId,
  skillName,
  originalQuestion,
  contextJson,
  transitDate,
  crossSystemMode,
  attachedItems,
  onClose,
}) => {
  const [kind, setKind] = useState<ExternalFollowupKind>("verify_classics");
  const [pastedAnswer, setPastedAnswer] = useState("");
  const [extraInput, setExtraInput] = useState("");
  const [copied, setCopied] = useState(false);

  const generated = useMemo(
    () =>
      buildExternalFollowupPrompt({
        kind,
        reportId,
        skillId,
        skillName,
        originalQuestion,
        contextJson,
        pastedAnswer,
        extraInput,
        transitDate,
        crossSystemMode,
        attachedItems,
      }),
    [
      kind,
      reportId,
      skillId,
      skillName,
      originalQuestion,
      contextJson,
      pastedAnswer,
      extraInput,
      transitDate,
      crossSystemMode,
      attachedItems,
    ]
  );

  const stats = useMemo(() => estimatePromptStats(generated), [generated]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generated);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = generated;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/65 backdrop-blur-[2px] animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-panel border-t border-line p-4 sm:p-5 safe-bottom-sheet animate-sheet-up space-y-3.5"
      >
        <SheetGrip close={onClose} />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquarePlus className="w-4 h-4 text-gold shrink-0" />
            <h2 className="font-cn-serif text-base font-bold text-ink truncate">
              外部 AI 追问生成器（离线免密钥）
            </h2>
          </div>
          <button
            type="button"
            aria-label="关闭外部追问生成器"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-panelLight border border-line text-inkMuted hover:text-ink shrink-0 btn-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-medium text-inkMuted">选择追问类型（10 种场景）</div>
          <div className="flex flex-wrap gap-1.5">
            {EXTERNAL_FOLLOWUP_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setKind(p.id)}
                className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs border btn-press ${
                  kind === p.id
                    ? "border-gold bg-gold/15 text-gold font-semibold"
                    : "border-line bg-obsidian text-inkMuted"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs text-inkMuted">粘贴外部 AI 上一轮原回答（选填，用于核查/反证）</label>
          <textarea
            rows={3}
            value={pastedAnswer}
            onChange={(e) => setPastedAnswer(e.target.value)}
            placeholder="可选：粘贴外部大模型刚才给你的回答，方便生成「检查依据 / 反向论证 / 纠偏」追问…"
            className="w-full rounded-xl bg-obsidian border border-line p-3 text-xs sm:text-sm text-ink outline-none focus:border-gold"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs text-inkMuted">补充主题、指定年份或自定义问题（选填）</label>
          <input
            value={extraInput}
            onChange={(e) => setExtraInput(e.target.value)}
            placeholder="例如：只核查 2027 年下半年换工作的风险条件"
            className="w-full min-h-[42px] rounded-xl bg-obsidian border border-line px-3 py-2 text-xs sm:text-sm text-ink outline-none focus:border-gold"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-inkMuted">
            <span>追问提示词预览</span>
            <span>
              约 {stats.chars} 字 · 估算 {stats.estimatedTokens} Token
            </span>
          </div>
          <textarea
            readOnly
            rows={7}
            value={generated}
            className="w-full rounded-xl bg-obsidian border border-line p-3 text-xs text-ink leading-relaxed outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="w-full min-h-[46px] flex items-center justify-center gap-1.5 rounded-2xl bg-gold text-btnInk font-semibold text-sm btn-press"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? "已复制追问提示词" : "一键复制外部追问提示词"}</span>
        </button>
      </div>
    </div>
  );
};
