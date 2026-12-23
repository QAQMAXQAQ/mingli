import React, { useEffect, useMemo, useState } from "react";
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
import { NEW_SYSTEM_IDS, NewSystemChartView } from "../components/charts/NewSystemChartView";
import { QimenGridView } from "../components/charts/QimenGridView";
import { QizhengChartView } from "../components/charts/QizhengChartView";
import { VedicChartView } from "../components/charts/VedicChartView";
import { ZiweiChartView } from "../components/charts/ZiweiChartView";
import {
  extractChartTerms,
  lookupCitation,
  searchDualCitations,
  type ClassicEntry,
  type FullBookExcerpt,
  type KnowledgeEntry,
} from "../services/knowledgeIndex";
import { interpretChartOrCastDirect, sendFollowupDirect } from "../services/llmClient";
import { buildOneClickSummaryCopy } from "../services/promptBuilder";
import type { ChatMessage, ReportSession, ToneMode } from "../types";
import { useBackHandler } from "../utils/backHandler";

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

  useEffect(() => {
    setLocalImages(session.imagesBase64);
    setFlippedCards({});
    setTone(session.tone);
    setShowRaw(false);
    setErr("");
  }, [session.id, session.imagesBase64, session.tone]);

  const [showPromptSheet, setShowPromptSheet] = useState(false);
  const [transitDate, setTransitDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [transitScope, setTransitScope] = useState<TransitScope>(() => {
    const natalSkills = new Set(["bazi", "ziwei", "bazi-ziwei", "western-astro", "qizheng-siyu", "cross-system", "mingyu"]);
    return natalSkills.has(session.skillId) || session.skillId.startsWith("vedic") ? "single_day" : "natal_only";
  });
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [citationModal, setCitationModal] = useState<{
    title: string;
    classics: ClassicEntry[];
    skillQuotes: KnowledgeEntry[];
    fullBookExcerpts: FullBookExcerpt[];
    initialTab?: "fulltext" | "classics" | "quotes";
  } | null>(null);
  const [liveCitations, setLiveCitations] = useState<{
    classics: ClassicEntry[];
    fullBookExcerpts: FullBookExcerpt[];
    skillQuotes: KnowledgeEntry[];
  }>({ classics: [], fullBookExcerpts: [], skillQuotes: [] });

  // Real-time live lookup against 21 full-text books + 47 classics whenever the chart/cast updates
  useEffect(() => {
    let active = true;
    const terms = extractChartTerms(session.skillId, session.contextJson);
    searchDualCitations(session.skillId, terms).then((res) => {
      if (!active) return;
      setLiveCitations(res);
    });
    return () => {
      active = false;
    };
  }, [session.id, session.skillId, session.contextJson]);

  // Android back button closes overlays inside ReportChatScreen before leaving screen
  useBackHandler(showPromptSheet, () => setShowPromptSheet(false));
  useBackHandler(Boolean(citationModal), () => setCitationModal(null));
  useBackHandler(Boolean(zoomImg), () => setZoomImg(null));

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
    setCitationModal({
      title,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
    });
  };

  const handleLookupCitationTag = async (kind: string, label: string) => {
    const res = await lookupCitation(label, session.skillId);
    setCitationModal({
      title: `${kind} · ${label}`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
      initialTab: kind === "知识库" ? "quotes" : res.fullBookExcerpts.length > 0 ? "fulltext" : "classics",
    });
  };

  const handleOpenChartKnowledge = async () => {
    const terms = extractChartTerms(session.skillId, session.contextJson);
    const res = await searchDualCitations(session.skillId, terms);
    setCitationModal({
      title: `${session.skillName} · 全本古籍与典籍出处`,
      classics: res.classics,
      skillQuotes: res.skillQuotes,
      fullBookExcerpts: res.fullBookExcerpts,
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
    <div className="min-h-screen bg-obsidian flex flex-col animate-page-enter">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink shrink-0 btn-press">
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
          <AstroChartView data={session.contextJson} transitDate={transitDate} onLookup={handleLookupTerms} />
        )}

        {/* Standalone Bazi Chart */}
        {session.skillId === "bazi" && Boolean((session.contextJson as any)?.bazi) && (
          <BaziChartView
            tstInfo={(session.contextJson as any).true_solar_time_info}
            bazi={(session.contextJson as any).bazi}
            transitDate={transitDate}
            onLookup={handleLookupTerms}
          />
        )}

        {/* Standalone Ziwei 4x4 Chart */}
        {session.skillId === "ziwei" && Boolean((session.contextJson as any)?.ziwei) && (
          <ZiweiChartView
            ziwei={(session.contextJson as any).ziwei}
            tstInfo={(session.contextJson as any).true_solar_time_info}
            onLookup={handleLookupTerms}
          />
        )}

        {/* Visual Professional Charts (Combined Legacy / Mingyu) */}
        {(session.skillId === "bazi-ziwei" || session.skillId === "mingyu") &&
          Boolean((session.contextJson as any)?.bazi) &&
          Boolean((session.contextJson as any)?.ziwei) && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setChartTab("bazi")}
                  className={`py-2 rounded-xl text-xs font-semibold border btn-press ${
                    chartTab === "bazi"
                      ? "bg-gold text-btnInk border-gold shadow-sm"
                      : "bg-panel text-inkMuted border-line"
                  }`}
                >
                  问真八字专业细盘
                </button>
                <button
                  onClick={() => setChartTab("ziwei")}
                  className={`py-2 rounded-xl text-xs font-semibold border btn-press ${
                    chartTab === "ziwei"
                      ? "bg-gold text-btnInk border-gold shadow-sm"
                      : "bg-panel text-inkMuted border-line"
                  }`}
                >
                  吉真紫微 4×4 方盘
                </button>
              </div>
              <div key={chartTab} className="animate-fade-up">
                {chartTab === "bazi" ? (
                  <BaziChartView
                    tstInfo={(session.contextJson as any).true_solar_time_info}
                    bazi={(session.contextJson as any).bazi}
                    transitDate={transitDate}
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
            </div>
          )}

        {session.skillId === "qimen-forecast" && Boolean((session.contextJson as any)?.palaces) && (
          <QimenGridView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {session.skillId === "liuyao-divination" && Boolean((session.contextJson as any)?.yao_rows) && (
          <LiuyaoChartView data={session.contextJson} onLookup={handleLookupTerms} />
        )}

        {NEW_SYSTEM_IDS.has(session.skillId) && (
          <NewSystemChartView
            skillId={session.skillId}
            data={session.contextJson}
            onLookup={handleLookupTerms}
          />
        )}

        {/* Triple Action Bar: Copy Core Summary + Copy AI Prompt + Direct AI Interpret */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={handleCopyCoreSummary}
            className="flex items-center justify-center gap-1 py-3 rounded-2xl bg-panel border border-line text-ink font-semibold text-[11px] shadow-sm hover:border-gold btn-press"
          >
            {copiedSummary ? <Check className="w-3.5 h-3.5 text-[#2e7d47]" /> : <ClipboardCheck className="w-3.5 h-3.5 text-gold" />}
            {copiedSummary ? "已复制核心内容" : "一键复制内容"}
          </button>
          <button
            onClick={() => setShowPromptSheet(true)}
            className="flex items-center justify-center gap-1 py-3 rounded-2xl bg-panel border border-gold/50 text-gold font-semibold text-[11px] shadow-sm btn-press"
          >
            <Copy className="w-3.5 h-3.5" />
            生成 AI 提示词
          </button>
          <button
            onClick={handleOneClickAiInterpret}
            disabled={interpreting}
            className="flex items-center justify-center gap-1 py-3 rounded-2xl bg-gold text-btnInk font-semibold text-[11px] disabled:opacity-60 shadow-sm btn-press"
          >
            {interpreting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {interpreting ? "解读中..." : "AI 深度解读"}
          </button>
        </div>

        {/* Real-Time Matched Full-Text Classical Sources Card */}
        {(liveCitations.fullBookExcerpts.length > 0 || liveCitations.classics.length > 0) && (
          <div className="rounded-2xl bg-panel border border-gold/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-gold flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                本盘实时古籍出处（已自动检索 21 部全本与 47 部原典）
              </span>
              <button
                type="button"
                onClick={handleOpenChartKnowledge}
                className="text-[11px] text-gold underline shrink-0"
              >
                查看全部 ({liveCitations.fullBookExcerpts.length + liveCitations.classics.length})
              </button>
            </div>

            {liveCitations.fullBookExcerpts.slice(0, 2).map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={handleOpenChartKnowledge}
                className="w-full text-left rounded-xl bg-obsidian border border-line hover:border-gold/50 p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-gold truncate">
                    《{ex.bookTitle}》· {ex.chapterTitle}
                  </span>
                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-gold/15 text-gold text-[10px]">
                    命中 #{ex.matchedTerm}
                  </span>
                </div>
                <p className="text-xs text-ink/90 font-serif line-clamp-2 leading-relaxed">「{ex.excerpt}」</p>
              </button>
            ))}

            {liveCitations.fullBookExcerpts.length === 0 &&
              liveCitations.classics.slice(0, 2).map((cl) => (
                <button
                  key={cl.id}
                  type="button"
                  onClick={handleOpenChartKnowledge}
                  className="w-full text-left rounded-xl bg-obsidian border border-line hover:border-gold/50 p-2.5 space-y-1"
                >
                  <div className="text-[11px] font-semibold text-gold">
                    《{cl.book}》· {cl.chapter}
                  </div>
                  <p className="text-xs text-ink/90 line-clamp-2 leading-relaxed">「{cl.original_text}」</p>
                </button>
              ))}
          </div>
        )}

        {/* Offline Knowledge Base Lookup Entry */}
        <button
          onClick={handleOpenChartKnowledge}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-panelLight/70 border border-line text-xs text-ink hover:border-gold/50"
        >
          <BookOpen className="w-3.5 h-3.5 text-gold" />
          离线查阅本盘命中的全本古籍原文、原典精解与知识库出处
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

        {/* Tarot interactive 3D flip cards + live offline card artwork */}
        {session.skillId === "tarot" && Array.isArray((session.contextJson as any)?.cards) && (
          <div className="rounded-2xl bg-panel border border-line p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-gold">单牌原图与 3D 翻面（轻点翻转，再点查《塔罗图钥》）</div>
              {(session.contextJson as any)?.seed && (
                <span className="text-[10px] font-mono text-inkMuted">
                  #{String((session.contextJson as any).seed).slice(0, 6)}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {((session.contextJson as any).cards as any[]).map((c, idx) => {
                const flipped = Boolean(flippedCards[idx]);
                const imgSrc = c.image_url || (c.id ? `./tarot/${c.id}.webp` : "");
                const isReversed = c.rotation_degrees === 180 || c.orientation === "逆位";
                return (
                  <div key={`${session.id}_${c.id || idx}_${idx}`} className="tarot-3d-scene h-64">
                    <button
                      type="button"
                      onClick={() => {
                        setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }));
                        if (flipped) {
                          handleLookupTerms(`单牌典籍 · ${c.name_zh || c.card}（${c.orientation || "正位"}）`, [
                            c.name_zh || c.card || "",
                            c.orientation || "",
                            "塔罗",
                          ]);
                        }
                      }}
                      className={`relative w-full h-full tarot-3d-card ${flipped ? "is-flipped" : ""}`}
                    >
                      <div className="tarot-3d-face absolute inset-0 rounded-xl bg-obsidian border border-gold/40 p-2 flex flex-col justify-between text-left shadow-sm overflow-hidden">
                        <div className="text-[10px] text-gold font-medium truncate">
                          {idx + 1}. {c.position || "指引位"}
                        </div>
                        <div className="relative flex-1 my-1.5 rounded-lg overflow-hidden bg-[#121420] border border-gold/25 flex items-center justify-center">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={c.name_zh || c.card}
                              className={`w-full h-full object-contain ${isReversed ? "rotate-180" : ""}`}
                            />
                          ) : (
                            <span className="text-xs font-bold text-gold">{c.name_zh || c.card}</span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-bold text-ink truncate">{c.name_zh || c.card}</span>
                          <span className={`shrink-0 text-[10px] ${isReversed ? "text-[#c83e37]" : "text-gold"}`}>
                            {c.orientation || "正位"}
                          </span>
                        </div>
                      </div>
                      <div className="tarot-3d-face tarot-3d-back absolute inset-0 rounded-xl bg-gradient-to-br from-[#2a2342] via-[#1b1f36] to-[#121420] border border-[#d4b483] p-3 flex flex-col items-center justify-center text-center shadow-md">
                        <span className="text-[#d4b483] text-lg">✦</span>
                        <span className="text-xs font-semibold text-[#ede9e0] mt-1.5">
                          {c.name_zh || c.card}（{c.orientation || "正位"}）
                        </span>
                        <span className="text-[10px] text-[#b4adc8] mt-1">{c.position || "指引位"}</span>
                        <span className="text-[10px] text-[#d4b483] mt-2 px-2 py-0.5 rounded-full border border-[#d4b483]/40">
                          再点查《塔罗图钥》
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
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
          fullBookExcerpts={citationModal.fullBookExcerpts}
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
