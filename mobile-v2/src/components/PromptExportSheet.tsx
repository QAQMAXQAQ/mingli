import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, RotateCcw, Share2 } from "lucide-react";
import type { TransitScope } from "./DailyTransitBar";
import { buildUnifiedPrompt, type RuleInjectionMode } from "../services/promptBuilder";
import type { ToneMode } from "../types";

export interface PromptDraftState {
  tone: ToneMode;
  ruleMode: RuleInjectionMode;
  tScope: TransitScope;
  includeClassics: boolean;
  includeSkillQuotes: boolean;
  question: string;
}

interface Props {
  skillId: string;
  skillName: string;
  defaultQuestion: string;
  defaultTone: ToneMode;
  contextJson: Record<string, unknown>;
  transitDate?: string;
  transitScope?: TransitScope;
  initialState?: Partial<PromptDraftState>;
  onStateChange?: (state: PromptDraftState) => void;
}

export const PromptExportSheet: React.FC<Props> = ({
  skillId,
  skillName,
  defaultQuestion,
  defaultTone,
  contextJson,
  transitDate,
  transitScope = "single_day",
  initialState,
  onStateChange,
}) => {
  const [tone, setTone] = useState<ToneMode>(initialState?.tone ?? defaultTone);
  const [ruleMode, setRuleMode] = useState<RuleInjectionMode>(initialState?.ruleMode ?? "matched");
  const [tScope, setTScope] = useState<TransitScope>(initialState?.tScope ?? transitScope);
  const [includeClassics, setIncludeClassics] = useState(initialState?.includeClassics ?? true);
  const [includeSkillQuotes, setIncludeSkillQuotes] = useState(initialState?.includeSkillQuotes ?? false);
  const [question, setQuestion] = useState(initialState?.question ?? defaultQuestion);
  const [promptText, setPromptText] = useState("");
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ classics: 0, quotes: 0 });
  const [copied, setCopied] = useState(false);

  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const prevTransitScopeRef = useRef(transitScope);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (prevTransitScopeRef.current !== transitScope) {
      prevTransitScopeRef.current = transitScope;
      setTScope(transitScope);
    }
  }, [transitScope]);

  useEffect(() => {
    onStateChange?.({
      tone,
      ruleMode,
      tScope,
      includeClassics,
      includeSkillQuotes,
      question,
    });
  }, [tone, ruleMode, tScope, includeClassics, includeSkillQuotes, question, onStateChange]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setLoading(true);
    setCopied(false);
    setNotice("");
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
    })
      .then((res) => {
        if (!active) return;
        setPromptText(res.fullStandalonePrompt);
        setCounts({ classics: res.classics.length, quotes: res.matchedEntries.length });
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setPromptText("");
        setLoading(false);
        setNotice("提示词生成失败，点击重试");
      });
    return () => {
      active = false;
    };
  }, [retry, skillId, skillName, question, contextJson, tone, ruleMode, includeClassics, includeSkillQuotes, transitDate, tScope]);

  const handleCopy = async () => {
    if (!promptText) return;
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = promptText;
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        // ignore
      } finally {
        ta.remove();
      }
      if (!ok) {
        setNotice("剪贴板受限，请长按上方预览文字手动复制");
        return;
      }
    }
    setNotice("");
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    if (!promptText) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${skillName} · AI 解盘提示词`, text: promptText });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    await handleCopy();
  };

  return (
    <div className="prompt-layout">
      <div className="report-scroll space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-cn-serif font-bold text-lg text-ink">定制提示词</h2>
          <span className="text-xs font-medium text-gold bg-gold/10 border border-gold/25 px-2.5 py-1 rounded-full shrink-0">
            本地生成 · 无需密钥
          </span>
        </div>

        <p className="text-xs text-inkMuted leading-relaxed">
          按需选择解盘风格、流运范围与典籍出处，点击底部按钮即可复制到任意 AI 应用。
        </p>

        {/* Style selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-inkMuted">解盘风格</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "balanced", label: "平衡客观" },
              { id: "brutal_honest", label: "纯挑短板" },
              { id: "academic_cited", label: "学术溯源" },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setTone(s.id as ToneMode)}
                className={`min-h-[42px] px-2 py-2 rounded-xl text-xs sm:text-sm border transition btn-press ${
                  tone === s.id
                    ? "bg-gold text-btnInk border-gold font-semibold shadow-sm"
                    : "bg-panel border-line text-inkMuted hover:text-ink"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Transit scope selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-inkMuted">流运时间范围</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "single_day", label: "当日流日" },
              { id: "next_7_days", label: "未来 7 日" },
              { id: "natal_only", label: "本命 / 原卦" },
            ].map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setTScope(sc.id as TransitScope)}
                className={`min-h-[40px] px-2 py-2 rounded-xl text-xs border transition btn-press ${
                  tScope === sc.id
                    ? "border-gold bg-gold/15 text-gold font-semibold"
                    : "bg-panel border-line text-inkMuted hover:text-ink"
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Citation inclusion checkboxes */}
        <div className="flex flex-wrap gap-2 text-xs">
          <label className="min-h-[40px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-panel border border-line cursor-pointer">
            <input
              type="checkbox"
              checked={includeClassics}
              onChange={(e) => setIncludeClassics(e.target.checked)}
              className="w-4 h-4 accent-[#b85a3a]"
            />
            <span className="text-ink">附带古籍原典</span>
          </label>
          <label className="min-h-[40px] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-panel border border-line cursor-pointer">
            <input
              type="checkbox"
              checked={includeSkillQuotes}
              onChange={(e) => setIncludeSkillQuotes(e.target.checked)}
              className="w-4 h-4 accent-[#b85a3a]"
            />
            <span className="text-ink">附带知识库原话</span>
          </label>
          <button
            type="button"
            onClick={() => setRuleMode(ruleMode === "matched" ? "full" : "matched")}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-panel border border-gold/35 text-gold text-xs font-medium btn-press"
          >
            {ruleMode === "matched" ? "模式：精准命中（省字数）" : "模式：完整规则"}
          </button>
        </div>

        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="补充你的具体提问（选填）"
          className="w-full min-h-[44px] rounded-xl bg-panel border border-line px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold"
        />

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-inkMuted mb-1.5">
            <span>提示词预览</span>
            <span className="flex items-center gap-2">
              {counts.classics > 0 && <span className="text-gold">古籍 {counts.classics} 条</span>}
              {counts.quotes > 0 && <span className="text-gold">知识库 {counts.quotes} 条</span>}
              <span>{loading ? "生成中…" : `约 ${promptText.length} 字`}</span>
            </span>
          </div>
          <textarea
            readOnly
            rows={11}
            placeholder="正在生成提示词…"
            aria-label="提示词预览"
            value={promptText}
            className="w-full rounded-2xl bg-panel border border-line p-3 text-xs sm:text-sm text-ink leading-relaxed outline-none"
          />
        </div>
      </div>

      <div className="report-dock">
        {notice && (
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="col-span-2 min-h-[40px] flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium border alert-danger btn-press"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>{notice}</span>
          </button>
        )}
        <button
          type="button"
          disabled={!promptText || loading}
          onClick={handleCopy}
          className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gold text-btnInk font-semibold text-sm disabled:opacity-50 btn-press"
        >
          {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
          <span>{copied ? "已复制" : "复制完整提示词"}</span>
        </button>
        <button
          type="button"
          disabled={!promptText || loading}
          onClick={handleShare}
          className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-panel border border-line text-ink font-medium text-sm disabled:opacity-50 btn-press"
        >
          <Share2 className="w-4 h-4 text-gold shrink-0" />
          <span>分享</span>
        </button>
      </div>
    </div>
  );
};
