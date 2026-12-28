import React, { useMemo, useState } from "react";
import { Bookmark, List, NotebookPen, Search, Trash2, X } from "lucide-react";
import { SheetGrip } from "./SheetGrip";
import type { ReaderAnnotation, ReaderBookmark } from "../types";

interface ChapterItem {
  title: string;
  content: string;
}

interface Props {
  bookId: string;
  bookTitle: string;
  chapters: ChapterItem[];
  currentChapterIdx: number;
  currentPageText: string;
  bookmarks: ReaderBookmark[];
  annotations: ReaderAnnotation[];
  onJumpChapter: (chapterIdx: number, pageIdx?: number, highlightTerm?: string) => void;
  onAddAnnotation: (quote: string, note: string) => void;
  onDeleteAnnotation: (id: string) => void;
  onClose: () => void;
}

export const ReaderToolsDrawer: React.FC<Props> = ({
  bookId,
  bookTitle,
  chapters,
  currentChapterIdx,
  currentPageText,
  bookmarks,
  annotations,
  onJumpChapter,
  onAddAnnotation,
  onDeleteAnnotation,
  onClose,
}) => {
  const [tab, setTab] = useState<"toc" | "search" | "bookmarks" | "notes">("toc");
  const [query, setQuery] = useState("");
  const [quote, setQuote] = useState(() => currentPageText.slice(0, 60).trim());
  const [note, setNote] = useState("");

  const bookBookmarks = useMemo(() => bookmarks.filter((b) => b.bookId === bookId), [bookmarks, bookId]);
  const inBookHits = useMemo(() => {
    const q = query.trim();
    if (q.length < 1) return [];
    const hits: Array<{ chapterIdx: number; title: string; snippet: string }> = [];
    chapters.forEach((ch, idx) => {
      const pos = ch.content.indexOf(q);
      if (pos >= 0) {
        const start = Math.max(0, pos - 24);
        const end = Math.min(ch.content.length, pos + q.length + 56);
        hits.push({ chapterIdx: idx, title: ch.title, snippet: ch.content.slice(start, end).trim() });
      }
    });
    return hits.slice(0, 25);
  }, [chapters, query]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/65 backdrop-blur-[2px] animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[84dvh] overflow-y-auto rounded-t-3xl bg-panel border-t border-line p-4 sm:p-5 safe-bottom-sheet animate-sheet-up space-y-3"
      >
        <SheetGrip close={onClose} />
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-cn-serif font-bold text-base text-ink truncate">《{bookTitle}》阅读工具</h3>
          <button
            type="button"
            aria-label="关闭阅读工具"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-obsidian border border-line text-inkMuted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { id: "toc", label: `目录 (${chapters.length})`, icon: List },
            { id: "search", label: "书内搜", icon: Search },
            { id: "bookmarks", label: `书签 (${bookBookmarks.length})`, icon: Bookmark },
            { id: "notes", label: `批注 (${annotations.length})`, icon: NotebookPen },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as any)}
              className={`min-h-[38px] px-1.5 rounded-xl text-[11px] font-medium border flex items-center justify-center gap-1 ${
                tab === id ? "bg-gold text-btnInk border-gold" : "bg-obsidian border-line text-inkMuted"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {tab === "toc" && (
          <div className="space-y-1.5">
            {chapters.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onJumpChapter(idx, 0);
                  onClose();
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs ${
                  idx === currentChapterIdx
                    ? "border-gold bg-gold/15 text-gold font-semibold"
                    : "border-line bg-obsidian text-ink"
                }`}
              >
                第 {idx + 1} 卷/章 · {ch.title}
              </button>
            ))}
          </div>
        )}

        {tab === "search" && (
          <div className="space-y-2.5">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入书内检索词（命中后自动高亮）"
              className="w-full min-h-[42px] rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink outline-none focus:border-gold"
            />
            {inBookHits.length === 0 ? (
              <p className="text-xs text-inkMuted py-6 text-center">
                {query.trim() ? "本书未检出匹配段落" : "输入关键词检索全书卷章"}
              </p>
            ) : (
              inBookHits.map((h, i) => (
                <button
                  key={`${h.chapterIdx}_${i}`}
                  type="button"
                  onClick={() => {
                    onJumpChapter(h.chapterIdx, 0, query.trim());
                    onClose();
                  }}
                  className="w-full text-left p-3 rounded-xl bg-obsidian border border-line hover:border-gold space-y-1"
                >
                  <div className="text-xs font-semibold text-gold">{h.title}</div>
                  <div className="text-xs text-inkMuted line-clamp-2">…{h.snippet}…</div>
                </button>
              ))
            )}
          </div>
        )}

        {tab === "bookmarks" && (
          <div className="space-y-2">
            {bookBookmarks.length === 0 ? (
              <p className="text-xs text-inkMuted py-6 text-center">暂无本书书签，点击阅读页顶部书签按钮即可收藏当前页。</p>
            ) : (
              bookBookmarks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onJumpChapter(b.chapterIdx, b.pageIdx);
                    onClose();
                  }}
                  className="w-full text-left p-3 rounded-xl bg-obsidian border border-line hover:border-gold space-y-1"
                >
                  <div className="text-xs font-semibold text-gold">
                    {b.chapterTitle} · 第 {b.pageIdx + 1} 页
                  </div>
                  <div className="text-xs text-inkMuted line-clamp-2">{b.snippet}</div>
                </button>
              ))
            )}
          </div>
        )}

        {tab === "notes" && (
          <div className="space-y-3">
            <div className="rounded-xl bg-obsidian border border-line p-3 space-y-2">
              <div className="text-xs font-medium text-gold">新增划线摘录与批注</div>
              <textarea
                rows={2}
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                placeholder="摘录原文片段…"
                className="w-full rounded-lg bg-panel border border-line p-2 text-xs text-ink outline-none"
              />
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="写下你的批注心得…"
                className="w-full min-h-[38px] rounded-lg bg-panel border border-line px-2.5 py-1.5 text-xs text-ink outline-none"
              />
              <button
                type="button"
                disabled={!quote.trim()}
                onClick={() => {
                  if (!quote.trim()) return;
                  onAddAnnotation(quote.trim(), note.trim());
                  setNote("");
                }}
                className="w-full min-h-[38px] rounded-xl bg-gold text-btnInk text-xs font-semibold disabled:opacity-45"
              >
                保存批注
              </button>
            </div>
            {annotations.map((a) => (
              <div key={a.id} className="rounded-xl bg-obsidian border border-line p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-gold">
                  <span className="truncate">{a.chapterTitle}</span>
                  <button type="button" onClick={() => onDeleteAnnotation(a.id)} className="text-inkMuted hover:text-[var(--danger)]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-ink classic-prose">「{a.quote}」</p>
                {a.note && <p className="text-xs text-inkMuted">批注：{a.note}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
