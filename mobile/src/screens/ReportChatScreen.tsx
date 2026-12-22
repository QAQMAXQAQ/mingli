import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { BaziChartView } from "../components/charts/BaziChartView";
import { LiuyaoChartView } from "../components/charts/LiuyaoChartView";
import { QimenGridView } from "../components/charts/QimenGridView";
import { ZiweiChartView } from "../components/charts/ZiweiChartView";
import { interpretChartOrCastDirect, sendFollowupDirect } from "../services/llmClient";
import type { ChatMessage, ReportSession, ToneMode } from "../types";

interface Props {
  session: ReportSession;
  onUpdateSession: (next: ReportSession) => void;
  onBack: () => void;
}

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
        question: session.question,
        contextJson: session.contextJson,
        tone,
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

  return (
    <div className="min-h-screen bg-obsidian flex flex-col">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-obsidian/95 backdrop-blur border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="p-1.5 rounded-lg bg-panel text-ink shrink-0">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-ink truncate">{session.skillName}</h1>
            <p className="text-xs text-inkMuted truncate">{session.question}</p>
          </div>
        </div>
        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gold/15 text-gold shrink-0">
          {tone === "brutal_honest" ? "挑短板模式" : "平衡客观"}
        </span>
      </header>

      <main className="flex-1 p-4 space-y-4 max-w-2xl w-full mx-auto pb-36">
        {/* Visual Professional Charts (问真八字 / 吉真紫微 / 奇门九宫 / 六爻竖排表) */}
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
                />
              ) : (
                <ZiweiChartView
                  ziwei={(session.contextJson as any).ziwei}
                  tstInfo={(session.contextJson as any).true_solar_time_info}
                />
              )}
            </div>
          )}

        {session.skillId === "qimen-forecast" && Boolean((session.contextJson as any)?.palaces) && (
          <QimenGridView data={session.contextJson} />
        )}

        {session.skillId === "liuyao-divination" && Boolean((session.contextJson as any)?.yao_rows) && (
          <LiuyaoChartView data={session.contextJson} />
        )}

        {localImages.length > 0 && (
          <div className="space-y-3">
            {localImages.map((b64, idx) => (
              <div key={idx} className="rounded-2xl bg-panel border border-white/10 overflow-hidden">
                <div className="relative cursor-zoom-in" onClick={() => setZoomImg(b64)}>
                  <img src={`data:image/jpeg;base64,${b64}`} alt={`结果图 ${idx + 1}`} className="w-full h-auto block" />
                  <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-black/70 px-2.5 py-1 text-xs text-ink">
                    <ZoomIn className="w-3.5 h-3.5 text-gold" />
                    点击放大
                  </div>
                </div>
                <div className="flex items-center justify-between px-3 py-2 border-t border-white/10 text-xs">
                  <button onClick={() => handleDownloadImage(b64, idx)} className="flex items-center gap-1 text-gold hover:underline">
                    <Download className="w-3.5 h-3.5" />
                    保存图片
                  </button>
                  {session.isPrivatePhoto && (
                    <button onClick={handleClearPhotos} className="flex items-center gap-1 text-red-300 hover:text-red-200">
                      <Trash2 className="w-3.5 h-3.5" />
                      阅后清除标注图
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {session.features && session.features.length > 0 && (
          <div className="rounded-2xl bg-panel border border-white/10 p-4 space-y-2">
            <div className="text-xs font-medium text-gold">部位特征定位明细</div>
            {session.features.map((f, i) => (
              <div key={i} className="text-xs bg-obsidian rounded-xl p-2.5 border border-white/5">
                <span className="font-semibold text-gold mr-2">
                  {i + 1}. {f.label}
                </span>
                <span className="text-inkMuted">{f.detail}</span>
              </div>
            ))}
          </div>
        )}

        {/* One-click AI deep interpretation button for offline-generated charts */}
        {!session.aiInterpreted && (
          <button
            onClick={handleOneClickAiInterpret}
            disabled={interpreting}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-gold text-obsidian font-semibold text-sm disabled:opacity-60"
          >
            {interpreting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {interpreting ? "正在直连大模型生成深度解读..." : "一键联网 AI 深度解读此盘面"}
          </button>
        )}

        <div className="rounded-2xl bg-panel border border-white/10 overflow-hidden">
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

        <article className="rounded-2xl bg-panel border border-white/10 p-4 markdown-body text-sm">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{session.readingMarkdown}</ReactMarkdown>
        </article>

        {session.history.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="text-xs text-inkMuted text-center">— 基于原盘的多轮追问 —</div>
            {session.history.map((m, i) => (
              <div
                key={i}
                className={`rounded-2xl p-3.5 text-sm ${
                  m.role === "user"
                    ? "bg-gold/15 border border-gold/30 text-ink ml-8"
                    : "bg-panel border border-white/10 markdown-body mr-4"
                }`}
              >
                {m.role === "user" ? m.content : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>}
              </div>
            ))}
          </div>
        )}

        {err && <div className="rounded-xl bg-red-500/15 border border-red-500/40 p-3 text-xs text-red-300">{err}</div>}
      </main>

      <div className="fixed bottom-0 inset-x-0 z-20 bg-obsidian/95 backdrop-blur border-t border-white/10 p-3">
        <div className="max-w-2xl mx-auto space-y-2">
          <div className="flex items-center justify-between text-[11px] text-inkMuted">
            <span>针对本盘面继续追问（手机直连 API，不重排）</span>
            <button onClick={() => setTone(tone === "balanced" ? "brutal_honest" : "balanced")} className="text-gold hover:underline">
              切换为：{tone === "balanced" ? "纯挑短板模式" : "平衡客观模式"}
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSend()}
              placeholder="输入追问，例如：那今年下半年适合跳槽吗？"
              className="flex-1 rounded-xl bg-panel border border-white/10 px-3 py-2.5 text-sm text-ink outline-none focus:border-gold"
            />
            <button
              onClick={handleSend}
              disabled={sending || !input.trim()}
              className="px-4 rounded-xl bg-gold text-obsidian font-medium flex items-center justify-center disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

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
