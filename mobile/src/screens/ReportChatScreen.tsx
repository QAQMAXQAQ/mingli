import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Download,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { DailyTransitBar, type TransitScope } from "../components/DailyTransitBar";
import { KnowledgeCitationSheet } from "../components/KnowledgeCitationSheet";
import { PromptExportSheet } from "../components/PromptExportSheet";
import { AstroChartView } from "../components/charts/AstroChartView";
import { BaziChartView } from "../components/charts/BaziChartView";
import { LiuyaoChartView } from "../components/charts/LiuyaoChartView";
import { QimenGridView } from "../components/charts/QimenGridView";
import { QizhengChartView } from "../components/charts/QizhengChartView";
import { VedicChartView } from "../components/charts/VedicChartView";
import { ZiweiChartView } from "../components/charts/ZiweiChartView";
import {
  extractChartTerms,
  lookupCitation,
  searchDualCitations,
  type ClassicEntry,
  type KnowledgeEntry,
} from "../services/knowledgeIndex";
import { interpretChartOrCastDirect, sendFollowupDirect } from "../services/llmClient";
import { buildOneClickSummaryCopy } from "../services/promptBuilder";
import type { ChatMessage, ReportSession, ToneMode } from "../types";

interface Props {
  session: ReportSession;
  onUpdateSession: (next: ReportSession) => void;
  onBack: () => void;
}

const CITATION_REGEX = /\[(古籍|知识库|出处)[:：]\s*([^\]]+)\]/g;

export const ReportChatScreen: React.FC<Props> = ({ session, onUpdateSession, onBack }) => {
  const [showRaw, setShowRaw] = useState(false);
  const [chartTab, setChartTab] = useState<"bazi" | "ziwei">("bazi");
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [tone, setTone] = useState<ToneMode>(session.tone);
  const [sending, setSending] = useState(false);
  const [interpreting, setInterpreting] = useState(false);
  const [err, setErr] = useState("");
  const [localImages, setLocalImages] = useState<string[]>(session.imagesBase64);

  const [showPromptSheet, setShowPromptSheet] = useState(false);
  const [transitDate, setTransitDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [transitScope, setTransitScope] = useState<TransitScope>("single_day");
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [citationModal, setCitationModal] = useState<{
    title: string;
    classics: ClassicEntry[];
    skillQuotes: KnowledgeEntry[];
    initialTab?: "classics" | "quotes";
  } | null>(null);

  // Extract unique [古籍: ...] & [知识库: ...] tags from AI reading
  const extractedCitations = useMemo(() => {
    const found: Array<{ kind: string; label: string }> = [];
    const seen = new Set<string>();
    const allText = [session.readingMarkdown, ...session.history.map((h) => h.content)].join("\n");
    let m: RegExpExecArray | null;
    CITATION_REGEX.lastIndex = 0;
    while ((m = CITATION_REGEX.exec(allText)) !== null) {
      const kind = m[1].trim();
      const label = m[2].trim();
      const key = `${kind}:${label}`;
      if (label && !seen.has(key)) {
        seen.add(key);
        found.push({ kind, label });
      }
    }
    return found.slice(0, 12);
  }, [session.readingMarkdown, session.history]);

  const handleLookupTerms = async (title: string, terms: string[]) => {
    const res = await searchDualCitations(session.skillId, terms);
    setCitationModal({ title, classics: res.classics, skillQuotes: res.skillQuotes });
  };

  const handleLookupCitationTag = async (kind: string, label: string) => {
    const res = await lookupCitation(label, session.skillId);
    setCitationModal({
      title: `${kind} · ${label}`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      initialTab: kind === "知识库" ? "quotes" : "classics",
    });
  };

  const handleOpenChartKnowledge = async () => {
    const terms = extractChartTerms(session.skillId, session.contextJson);
    const res = await searchDualCitations(session.skillId, terms);
    setCitationModal({
      title: `${session.skillName} · 古籍原典与知识库出处`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
    });
  };

  const handleCopyCoreSummary = async () => {
    const text = await buildOneClickSummaryCopy({
      skillId: session.skillId,
      skillName: session.skillName,
      question: session.question,
      contextJson: session.contextJson,
      readingMarkdown: session.readingMarkdown,
      history: session.history,
      transitDate,
    });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleDownloadImage = (b64: string, idx: number) => {
    const a = document.createElement("a");
    a.href = `data:image/jpeg;base64,${b64}`;
    a.download = `shushu_${session.skillId}_${idx + 1}.jpg`;
    a.click();
  };

  const handleClearPhotos = () => {
    setLocalImages([]);
    onUpdateSession({ ...session, imagesBase64: [] });
  };

  const handleOneClickAiInterpret = async () => {
    if (interpreting) return;
    setErr("");
    setInterpreting(true);
    try {
      const md = await interpretChartOrCastDirect({
        skillId: session.skillId,
        skillName: session.skillName,
        question: session.question,
        contextJson: session.contextJson,
        tone,
        transitDate,
        transitScope,
      });
      onUpdateSession({
        ...session,
        tone,
        readingMarkdown: md,
        aiInterpreted: true,
      });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setInterpreting(false);
    }
  };

  const handleSend = async () => {
    const msg = input.trim();
    if (!msg || sending) return;
    setErr("");
    setSending(true);
    const optimisticHistory: ChatMessage[] = [...session.history, { role: "user", content: msg }];
    setInput("");
    try {
      const reply = await sendFollowupDirect({
        skillId: session.skillId,
        contextJson: session.contextJson,
        history: session.history,
        message: msg,
        tone,
      });
      onUpdateSession({
        ...session,
        history: [...optimisticHistory, { role: "assistant", content: reply }],
      });
    } catch (e) {
      setErr((e as Error).message);
      setInput(msg);
    } finally {
      setSending(false);
    }
  };

  const cycleTone = () => {
    const order: ToneMode[] = ["balanced", "brutal_honest", "academic_cited"];
    const next = order[(order.indexOf(tone) + 1) % order.length];
    setTone(next);
  };

  const toneLabel =
    tone === "brutal_honest" ? "挑短板模式" : tone === "academic_cited" ? "学术溯源" : "平衡客观";

  return (
    <div className="min-h-screen bg-obsidian flex flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-ink truncate">{session.skillName}</h1>
            <p className="text-xs text-inkMuted truncate">{session.question}</p>
          </div>
        </div>
        <button
          onClick={() => setShowPromptSheet(true)}
          className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-gold/15 text-gold border border-gold/30 shrink-0 font-medium"
        >
          <Copy className="w-3 h-3" />
          提示词
        </button>
      </header>

      <main className="flex-1 p-4 space-y-4 max-w-2xl w-full mx-auto pb-36">
        {/* Global Daily Transit Bar (精细到流日 / 未来 7 日) */}
        <DailyTransitBar
          dateStr={transitDate}
          scope={transitScope}
          onChangeDate={setTransitDate}
          onChangeScope={setTransitScope}
        />

        {/* Vedic North / South Indian Chart */}
        {session.skillId.startsWith("vedic") && Boolean((session.contextJson as any)?.chart_a) && (
          <VedicChartView chart={(session.contextJson as any).chart_a} onLookup={handleLookupTerms} />
        )}

        {/* Qizheng Siyu Concentric Chart (果老星宗) */}
        {session.skillId === "qizheng-siyu" && Boolean((session.contextJson as any)?.eleven_bodies) && (
          <QizhengChartView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {/* Western Astro Circular Chart (测测风格) */}
        {session.skillId === "western-astro" && Boolean((session.contextJson as any)?.natal_planets) && (
          <AstroChartView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {/* Visual Professional Charts */}
        {(session.skillId === "bazi-ziwei" || session.skillId === "mingyu") &&
          Boolean((session.contextJson as any)?.bazi) &&
          Boolean((session.contextJson as any)?.ziwei) && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setChartTab("bazi")}
                  className={`py-2 rounded-xl text-xs font-semibold border transition ${
                    chartTab === "bazi"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-panel text-inkMuted border-line"
                  }`}
                >
                  问真八字专业细盘
                </button>
                <button
                  onClick={() => setChartTab("ziwei")}
                  className={`py-2 rounded-xl text-xs font-semibold border transition ${
                    chartTab === "ziwei"
                      ? "bg-gold text-btnInk border-gold"
                      : "bg-panel text-inkMuted border-line"
                  }`}
                >
                  吉真紫微 4×4 方盘
                </button>
              </div>
              {chartTab === "bazi" ? (
                <BaziChartView
                  tstInfo={(session.contextJson as any).true_solar_time_info}
                  bazi={(session.contextJson as any).bazi}
                  onLookup={handleLookupTerms}
                />
              ) : (
                <ZiweiChartView
                  ziwei={(session.contextJson as any).ziwei}
                  tstInfo={(session.contextJson as any).true_solar_time_info}
                  onLookup={handleLookupTerms}
                />
              )}
            </div>
          )}

        {session.skillId === "qimen-forecast" && Boolean((session.contextJson as any)?.palaces) && (
          <QimenGridView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {session.skillId === "liuyao-divination" && Boolean((session.contextJson as any)?.yao_rows) && (
          <LiuyaoChartView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {/* Triple Action Bar: Copy Core Summary + Copy AI Prompt + Direct AI Interpret */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={handleCopyCoreSummary}
            className="flex items-center justify-center gap-1 py-3 rounded-2xl bg-panel border border-line text-ink font-semibold text-[11px] shadow-sm hover:border-gold"
          >
            {copiedSummary ? <Check className="w-3.5 h-3.5 text-[#2e7d47]" /> : <ClipboardCheck className="w-3.5 h-3.5 text-gold" />}
            {copiedSummary ? "已复制核心内容" : "一键复制内容"}
          </button>
          <button
            onClick={() => setShowPromptSheet(true)}
            className="flex items-center justify-center gap-1 py-3 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-[11px] shadow-sm"
          >
            <Copy className="w-3.5 h-3.5" />
            生成 AI 提示词
          </button>
          <button
            onClick={handleOneClickAiInterpret}
            disabled={interpreting}
            className="flex items-center justify-center gap-1 py-3 rounded-2xl bg-gold text-btnInk font-semibold text-[11px] disabled:opacity-60 shadow-sm"
          >
            {interpreting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {interpreting ? "解读中..." : "AI 深度解读"}
          </button>
        </div>

        {/* Offline Knowledge Base Lookup Entry */}
        <button
          onClick={handleOpenChartKnowledge}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-panelLight/70 border border-line text-xs text-ink hover:border-gold/50"
        >
          <BookOpen className="w-3.5 h-3.5 text-gold" />
          离线查阅本盘命中的本地知识库规则与典籍出处
        </button>

        {localImages.length > 0 && (
          <div className="space-y-3">
            {localImages.map((b64, idx) => (
              <div key={idx} className="rounded-2xl bg-panel border border-line overflow-hidden">
                <div className="relative cursor-zoom-in" onClick={() => setZoomImg(b64)}>
                  <img src={`data:image/jpeg;base64,${b64}`} alt={`结果图 ${idx + 1}`} className="w-full h-auto block" />
                  <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-xs text-white">
                    <ZoomIn className="w-3.5 h-3.5 text-[#d4b483]" />
                    点击放大
                  </div>
                </div>
                <div className="flex items-center justify-between px-3 py-2 border-t border-line text-xs">
                  <button onClick={() => handleDownloadImage(b64, idx)} className="flex items-center gap-1 text-gold hover:underline">
                    <Download className="w-3.5 h-3.5" />
                    保存图片
                  </button>
                  {session.isPrivatePhoto && (
                    <button onClick={handleClearPhotos} className="flex items-center gap-1 text-[#c83e37]">
                      <Trash2 className="w-3.5 h-3.5" />
                      阅后清除标注图
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tarot clickable single-card classics strip */}
        {session.skillId === "tarot" && Array.isArray((session.contextJson as any)?.cards) && (
          <div className="rounded-2xl bg-panel border border-line p-3 space-y-2">
            <div className="text-xs font-medium text-gold">单牌典籍解析（点击任意牌查阅《塔罗图钥》出处）</div>
            <div className="flex flex-wrap gap-1.5">
              {((session.contextJson as any).cards as any[]).map((c, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    handleLookupTerms(`单牌典籍 · ${c.name_zh || c.card}（${c.orientation || "正位"}）`, [
                      c.name_zh || c.card || "",
                      c.orientation || "",
                      "塔罗",
                    ])
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-obsidian border border-line text-xs text-ink hover:border-gold transition"
                >
                  {idx + 1}. {c.name_zh || c.card}（{c.orientation || "正位"}）
                </button>
              ))}
            </div>
          </div>
        )}

        {session.features && session.features.length > 0 && (
          <div className="rounded-2xl bg-panel border border-line p-4 space-y-2">
            <div className="text-xs font-medium text-gold">部位特征定位明细</div>
            {session.features.map((f, i) => (
              <div key={i} className="text-xs bg-obsidian rounded-xl p-2.5 border border-line">
                <span className="font-semibold text-gold mr-2">
                  {i + 1}. {f.label}
                </span>
                <span className="text-inkMuted">{f.detail}</span>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-panel border border-line overflow-hidden">
          <button
            onClick={() => setShowRaw(!showRaw)}
            className="w-full flex items-center justify-between px-4 py-3 text-xs text-inkMuted hover:text-ink"
          >
            <span>查看底层确定性排盘 / 起卦原始数据（已锁定，追问不重排）</span>
            {showRaw ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRaw && (
            <pre className="p-3 pt-0 text-[11px] font-mono text-inkMuted overflow-x-auto max-h-72">
              {JSON.stringify(session.contextJson, null, 2)}
            </pre>
          )}
        </div>

        <article className="rounded-2xl bg-panel border border-line p-4 markdown-body text-sm shadow-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{session.readingMarkdown}</ReactMarkdown>
        </article>

        {/* Clickable [古籍: ...] & [知识库: ...] Citation Pills */}
        {extractedCitations.length > 0 && (
          <div className="rounded-2xl bg-panel border border-line p-3.5 space-y-2">
            <div className="text-xs font-medium text-gold flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              本文引用出处（点击核对古籍原典与知识库原话）
            </div>
            <div className="flex flex-wrap gap-1.5">
              {extractedCitations.map((item) => (
                <button
                  key={`${item.kind}:${item.label}`}
                  type="button"
                  onClick={() => handleLookupCitationTag(item.kind, item.label)}
                  className={`px-2.5 py-1 rounded-full border text-[11px] transition ${
                    item.kind === "古籍"
                      ? "bg-[#b85a3a]/10 border-[#b85a3a]/40 text-[#b85a3a]"
                      : "bg-panelLight border-line text-ink hover:border-gold"
                  }`}
                >
                  {item.kind}：{item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {session.history.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="text-xs text-inkMuted text-center">— 基于原盘的多轮追问 —</div>
            {session.history.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl p-3.5 text-sm ${
                  m.role === "user"
                    ? "bg-gold/15 border border-gold/30 text-ink ml-8"
                    : "bg-panel border border-line markdown-body mr-4"
                }`}
              >
                {m.role === "user" ? m.content : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>}
              </div>
            ))}
          </div>
        )}

        {err && <div className="rounded-xl bg-[#c83e37]/10 border border-[#c83e37]/40 p-3 text-xs text-[#c83e37]">{err}</div>}
      </main>

      <div className="fixed bottom-0 inset-x-0 z-20 bg-obsidian/95 backdrop-blur border-t border-line p-3">
        <div className="max-w-2xl mx-auto space-y-2">
          <div className="flex items-center justify-between text-[11px] text-inkMuted">
            <span>针对本盘面继续追问（手机直连 API，不重排）</span>
            <button onClick={cycleTone} className="text-gold hover:underline font-medium">
              当前风格：{toneLabel}（点击切换）
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="输入追问，例如：那今年下半年适合跳槽吗？"
              className="flex-1 rounded-xl bg-panel border border-line px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
            <button
              onClick={handleSend}
              disabled={sending || !input.trim()}
              className="px-4 rounded-xl bg-gold text-btnInk font-medium flex items-center justify-center disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {showPromptSheet && (
        <PromptExportSheet
          skillId={session.skillId}
          skillName={session.skillName}
          defaultQuestion={session.question}
          defaultTone={tone}
          contextJson={session.contextJson}
          transitDate={transitDate}
          transitScope={transitScope}
          onClose={() => setShowPromptSheet(false)}
        />
      )}

      {citationModal && (
        <KnowledgeCitationSheet
          title={citationModal.title}
          classics={citationModal.classics}
          skillQuotes={citationModal.skillQuotes}
          initialTab={citationModal.initialTab}
          onClose={() => setCitationModal(null)}
        />
      )}

      {zoomImg && (
        <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2 overflow-auto" onClick={() => setZoomImg(null)}>
          <button onClick={() => setZoomImg(null)} className="fixed top-4 right-4 p-2 rounded-full bg-panel text-ink">
            <X className="w-5 h-5" />
          </button>
          <img
            src={`data:image/jpeg;base64,${zoomImg}`}
            alt="放大预览"
            className="max-w-none w-full sm:w-auto sm:max-h-[92vh] rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
