import React, { useMemo, useState } from "react";
import { Check, Copy, RotateCcw, Sparkles, X } from "lucide-react";
import { estimatePromptStats } from "../services/promptWorkspaceUtils";

interface Props {
  title: string;
  value: string;
  isEdited: boolean;
  onChange: (next: string) => void;
  onReset: () => void;
  onCopy: () => Promise<void>;
  onSendToAi?: () => void;
  onClose: () => void;
}

export const PromptFullscreenEditor: React.FC<Props> = ({
  title,
  value,
  isEdited,
  onChange,
  onReset,
  onCopy,
  onSendToAi,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const stats = useMemo(() => estimatePromptStats(value), [value]);

  const handleCopy = async () => {
    await onCopy();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-[85] flex flex-col bg-obsidian text-ink animate-page-enter">
      <header className="flex items-center justify-between gap-2 px-3.5 pb-3 safe-top border-b border-line bg-panel">
        <div className="min-w-0">
          <h2 className="font-cn-serif font-bold text-base text-ink truncate">全屏编辑 · {title}</h2>
          <p className="text-[11px] text-inkMuted">
            约 {stats.chars} 字 · 估算 {stats.estimatedTokens} Token
            {isEdited ? " · 已手动修改" : " · 自动生成稿"}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isEdited && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[38px] px-2.5 rounded-xl bg-obsidian border border-line text-xs text-inkMuted hover:text-ink inline-flex items-center gap-1 btn-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              还原
            </button>
          )}
          <button
            type="button"
            aria-label="关闭全屏编辑"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-obsidian border border-line text-inkMuted hover:text-ink btn-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 p-3.5">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="全屏提示词编辑区"
          className="w-full h-full rounded-2xl bg-panel border border-line p-3.5 text-sm text-ink leading-relaxed outline-none focus:border-gold resize-none"
        />
      </div>

      <div className="report-dock">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gold text-btnInk font-semibold text-sm btn-press"
        >
          {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
          <span>{copied ? "已复制编辑稿" : "复制编辑稿"}</span>
        </button>
        {onSendToAi ? (
          <button
            type="button"
            onClick={() => {
              onSendToAi();
              onClose();
            }}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-panel border border-gold/45 text-gold font-semibold text-sm btn-press"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>发给内置 AI</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-panel border border-line text-ink font-medium text-sm btn-press"
          >
            完成
          </button>
        )}
      </div>
    </div>
  );
};
