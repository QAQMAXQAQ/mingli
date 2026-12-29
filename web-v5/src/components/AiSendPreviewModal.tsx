import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, KeyRound, Send, ShieldCheck, WifiOff, X } from "lucide-react";
import { SheetGrip } from "./SheetGrip";
import { getBuiltinAiChannelStatus } from "../services/llmClient";
import { computePromptFingerprint } from "../services/promptNineStep";
import { estimatePromptStats } from "../services/promptWorkspaceUtils";
import { useBackHandler } from "../utils/backHandler";

interface Props {
  mode: "interpret" | "followup";
  skillName: string;
  initialPrompt: string;
  isEdited?: boolean;
  allowEdit?: boolean;
  onConfirmSend: (finalPrompt: string) => void;
  onCopyInstead: (text: string) => Promise<void>;
  onOpenAiSettings?: () => void;
  onClose: () => void;
}

export const AiSendPreviewModal: React.FC<Props> = ({
  mode,
  skillName,
  initialPrompt,
  isEdited = false,
  allowEdit = true,
  onConfirmSend,
  onCopyInstead,
  onOpenAiSettings,
  onClose,
}) => {
  const [draftText, setDraftText] = useState(initialPrompt);
  const [copied, setCopied] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === "undefined" ? true : navigator.onLine !== false
  );

  useBackHandler(true, onClose);

  useEffect(() => {
    setDraftText(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setIsOnline(navigator.onLine !== false);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const channel = useMemo(() => getBuiltinAiChannelStatus(), [isOnline]);
  const effectiveOffline = !isOnline || channel.isOffline;
  const stats = useMemo(() => estimatePromptStats(draftText), [draftText]);
  const fingerprint = useMemo(() => computePromptFingerprint(draftText), [draftText]);
  const canSend = !effectiveOffline && channel.configured && draftText.trim().length > 0;

  const handleCopy = async () => {
    if (!draftText.trim()) return;
    await onCopyInstead(draftText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      data-testid="v5-s4-ai-preview-modal"
      onClick={onClose}
      className="fixed inset-0 z-[88] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-[2px] p-0 sm:p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-panel border-t sm:border border-line p-4 sm:p-5 safe-bottom-sheet animate-sheet-up space-y-3.5 shadow-2xl"
      >
        <SheetGrip close={onClose} />

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-cn-serif text-base font-bold text-ink truncate">
              {mode === "interpret" ? "发送前预览 · 内置 AI 解读" : "发送前预览 · 内置 AI 追问"}
            </h2>
            <p className="text-[11px] text-inkMuted truncate mt-0.5">
              {skillName} · 与预览/复制稿逐字一致 · 确认后才会发起请求
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭发送前预览"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-panelLight border border-line text-inkMuted hover:text-ink shrink-0 btn-press"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Channel & Billing Transparency Card */}
        <div
          data-testid="v5-s4-preview-channel-box"
          className={`rounded-2xl border p-3 space-y-1.5 text-xs ${
            effectiveOffline || !channel.configured
              ? "alert-danger border-[var(--danger-border)]"
              : "bg-obsidian border-gold/35 text-ink"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5 min-w-0">
              {effectiveOffline ? (
                <WifiOff className="w-4 h-4 shrink-0" />
              ) : !channel.configured ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-gold shrink-0" />
              )}
              <span className="truncate">
                {effectiveOffline
                  ? "当前处于离线状态（无法直连模型）"
                  : channel.configured
                  ? "将使用你的个人 API Key 直连发送"
                  : "未配置个人 API Key"}
              </span>
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-panel border border-line text-inkMuted shrink-0">
              禁止自动付费请求
            </span>
          </div>

          <div className="text-[11px] leading-relaxed opacity-95">
            {effectiveOffline
              ? "断网状态下不发起外部请求；你可以直接复制下方完整提示词，联网后粘贴到任意外部 AI 使用。"
              : channel.configured
              ? `目标通道：${channel.channelLabel}（直接由浏览器请求你配置的接口，应用不代扣费，不静默切换接收方）。`
              : "未配置个人 API Key 时不会产生任何调用。推荐先「复制给外部 AI」，或前往「设置 → AI 模型」按需填写个人密钥。"}
          </div>

          {!channel.configured && onOpenAiSettings && !effectiveOffline && (
            <div className="pt-1">
              <button
                type="button"
                data-testid="v5-s4-preview-go-settings"
                onClick={() => {
                  onClose();
                  onOpenAiSettings();
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-panel border border-gold/45 text-gold text-xs font-semibold btn-press"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>前往配置个人 API Key</span>
              </button>
            </div>
          )}
        </div>

        {/* Prompt Parity & Exact Content Preview */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-inkMuted">
            <span className="font-medium text-ink">
              即将发送的完整内容{isEdited ? "（含你的手动编辑）" : ""}
            </span>
            <span data-testid="v5-s4-preview-fingerprint" data-fingerprint={fingerprint}>
              约 {stats.chars} 字 · ~{stats.estimatedTokens} Token · #{fingerprint.slice(0, 8)}
            </span>
          </div>
          <textarea
            data-testid="v5-s4-preview-textarea"
            aria-label="发送前提示词预览"
            rows={9}
            readOnly={!allowEdit}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            className="w-full rounded-2xl bg-obsidian border border-line p-3 text-xs sm:text-sm text-ink leading-relaxed outline-none focus:border-gold"
          />
        </div>

        {/* Explicit Dual-Channel Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            data-testid="v5-s4-preview-copy-btn"
            onClick={() => void handleCopy()}
            className="min-h-[46px] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-obsidian border border-gold/45 text-gold font-semibold text-sm btn-press"
          >
            {copied ? <Check className="w-4 h-4 text-[#2e7d47] shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
            <span>{copied ? "已复制，可去外部 AI 粘贴" : "先复制给外部 AI"}</span>
          </button>
          <button
            type="button"
            data-testid="v5-s4-confirm-send-ai"
            disabled={!canSend}
            onClick={() => onConfirmSend(draftText)}
            className="min-h-[46px] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl bg-gold text-btnInk font-semibold text-sm disabled:opacity-45 btn-press shadow-sm"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>
              {effectiveOffline
                ? "离线不可直连"
                : !channel.configured
                ? "需先配置个人 Key"
                : mode === "interpret"
                ? "确认发送给内置 AI"
                : "确认发送此追问"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
