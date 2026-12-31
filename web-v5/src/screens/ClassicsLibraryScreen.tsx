import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  List,
  Loader2,
  Maximize2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { ReaderToolsDrawer } from "../components/ReaderToolsDrawer";
import {
  getFullBookProvenanceInfo,
  loadClassicsDb,
  type ClassicEntry,
  type FullBookPartialKind,
  type FullBookProvenanceTier,
} from "../services/knowledgeIndex";
import {
  deleteReaderAnnotationSafe,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadReaderProgress,
  saveReaderAnnotationSafe,
  saveReaderProgress,
  toggleReaderBookmark,
} from "../storage";
import type { ClassicJumpTarget } from "../services/chartClassicLinker";
import type { PromptAttachedItem, ReaderAnnotation, ReaderBookmark } from "../types";
import { useBackHandler } from "../utils/backHandler";

interface Props {
  onBack: () => void;
  onAttachToPrompt?: (item: PromptAttachedItem) => void;
  returnLabel?: string;
  initialJump?: ClassicJumpTarget;
}

function renderHighlightedText(text: string, term: string): React.ReactNode {
  const q = term.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="bg-gold/30 text-ink px-0.5 rounded">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

interface FullBookMeta {
  id: string;
  title: string;
  category: string;
  author: string;
  description: string;
  chapter_count: number;
  total_chars: number;
  source?: string;
  source_url?: string;
  source_revid?: number | null;
  edition?: string;
  provenance_tier?: FullBookProvenanceTier;
  completeness?: "complete" | "partial" | "missing";
  partial_kind?: FullBookPartialKind;
  expected_volumes?: string;
  included_volumes?: string;
  missing_volumes?: string[];
  missing_tables?: string[];
  license_note?: string;
  verified_at?: string;
  caveat?: string;
}

interface FullBookChapter {
  title: string;
  content: string;
  source_url?: string;
  source_page?: string;
  revid?: number | null;
}

interface FullBookData extends FullBookMeta {
  chapters: FullBookChapter[];
}

const CATEGORY_META: Record<string, { label: string; color: string }> = {
  all: { label: "全部典籍", color: "text-gold border-gold/40 bg-gold/15" },
  bazi: { label: "四柱八字", color: "text-[#b85a3a] border-[#b85a3a]/35 bg-[#b85a3a]/10" },
  ziwei: { label: "紫微斗数", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  qimen: { label: "奇门遁甲", color: "text-[#2665a8] border-[#2665a8]/35 bg-[#2665a8]/10" },
  liuyao: { label: "六爻纳甲", color: "text-[#c83e37] border-[#c83e37]/35 bg-[#c83e37]/10" },
  meihua: { label: "梅花易数", color: "text-[#b85a3a] border-[#b85a3a]/35 bg-[#b85a3a]/10" },
  daliuren: { label: "大六壬", color: "text-[#2665a8] border-[#2665a8]/35 bg-[#2665a8]/10" },
  xiaoliuren: { label: "小六壬", color: "text-[#2e7d47] border-[#2e7d47]/35 bg-[#2e7d47]/10" },
  taiyi: { label: "太乙神数", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  yijing: { label: "周易古易", color: "text-[#a67532] border-[#a67532]/35 bg-[#a67532]/10" },
  lingqijing: { label: "灵棋古占", color: "text-[#b85a3a] border-[#b85a3a]/35 bg-[#b85a3a]/10" },
  jinkoujue: { label: "金口诀", color: "text-[#c9921a] border-[#c9921a]/35 bg-[#c9921a]/10" },
  fengshui: { label: "玄空风水", color: "text-[#2e7d47] border-[#2e7d47]/35 bg-[#2e7d47]/10" },
  heluo: { label: "河洛理数", color: "text-[#2665a8] border-[#2665a8]/35 bg-[#2665a8]/10" },
  "huangji-jingshi": { label: "皇极经世", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  xiuyao: { label: "宿曜合婚", color: "text-[#c83e37] border-[#c83e37]/35 bg-[#c83e37]/10" },
  zeri: { label: "传统择日", color: "text-[#c9921a] border-[#c9921a]/35 bg-[#c9921a]/10" },
  qizheng: { label: "七政四余", color: "text-[#c9921a] border-[#c9921a]/35 bg-[#c9921a]/10" },
  western: { label: "西洋占星", color: "text-[#2665a8] border-[#2665a8]/35 bg-[#2665a8]/10" },
  vedic: { label: "印度吠陀", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  tarot: { label: "塔罗典籍", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  lenormand: { label: "雷诺曼", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  runes: { label: "卢恩符文", color: "text-[#2665a8] border-[#2665a8]/35 bg-[#2665a8]/10" },
  geomancy: { label: "地占术", color: "text-[#a67532] border-[#a67532]/35 bg-[#a67532]/10" },
  numerology: { label: "生命灵数", color: "text-[#2e7d47] border-[#2e7d47]/35 bg-[#2e7d47]/10" },
  mayan: { label: "玛雅历", color: "text-[#c9921a] border-[#c9921a]/35 bg-[#c9921a]/10" },
  humandesign: { label: "人类图", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  kanxiang: { label: "相学典籍", color: "text-[#b85a3a] border-[#b85a3a]/35 bg-[#b85a3a]/10" },
};

const CATEGORY_ORDER = [
  "all", "bazi", "ziwei", "qimen", "liuyao", "meihua", "daliuren", "jinkoujue",
  "xiaoliuren", "taiyi", "yijing", "heluo", "huangji-jingshi", "lingqijing", "fengshui", "xiuyao", "zeri",
  "qizheng", "western", "vedic", "tarot", "lenormand", "runes", "geomancy",
  "numerology", "mayan", "humandesign", "kanxiang",
];

const PAGE_CHAR_LIMIT = 2400;

function cleanBookText(raw: string): string {
  return raw
    .replace(/__TOC__/g, "")
    .replace(/__NOTOC__/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function paginateText(text: string, limit = PAGE_CHAR_LIMIT): string[] {
  const cleaned = cleanBookText(text);
  if (cleaned.length <= limit) return [cleaned];

  const paragraphs = cleaned.split(/\n+/);
  const pages: string[] = [];
  let buf = "";

  for (const para of paragraphs) {
    if (buf.length + para.length + 2 > limit && buf.length > 0) {
      pages.push(buf.trim());
      buf = para;
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
    }
    while (buf.length > limit + 400) {
      pages.push(buf.slice(0, limit).trim());
      buf = buf.slice(limit).trim();
    }
  }
  if (buf.trim()) pages.push(buf.trim());
  return pages.length > 0 ? pages : [cleaned];
}

interface BookGroup {
  book: string;
  category: string;
  entries: ClassicEntry[];
}

export const ClassicsLibraryScreen: React.FC<Props> = ({ onBack, onAttachToPrompt, returnLabel, initialJump }) => {
  const [libraryTab, setLibraryTab] = useState<"fulltext" | "digest">("fulltext");

  // Full-text books state
  const [fullCatalog, setFullCatalog] = useState<FullBookMeta[]>([]);
  const [loadingFull, setLoadingFull] = useState(true);
  const [activeFullBook, setActiveFullBook] = useState<FullBookData | null>(null);
  const [loadingBookId, setLoadingBookId] = useState<string | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [immersive, setImmersive] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [highlightTerm, setHighlightTerm] = useState("");
  const [bookmarks, setBookmarks] = useState<ReaderBookmark[]>(() => loadReaderBookmarks());
  const [annotations, setAnnotations] = useState<ReaderAnnotation[]>(() => loadReaderAnnotations());
  const [attachedFlash, setAttachedFlash] = useState(false);

  // Digest (47 books / 129 entries) state
  const [entries, setEntries] = useState<ClassicEntry[]>([]);
  const [loadingDigest, setLoadingDigest] = useState(true);
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedDigestBook, setSelectedDigestBook] = useState<BookGroup | null>(null);
  const [showExplanation, setShowExplanation] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bookshelfScrollRef = useRef<HTMLDivElement | null>(null);
  const fullReaderScrollRef = useRef<HTMLDivElement | null>(null);
  const digestReaderScrollRef = useRef<HTMLDivElement | null>(null);

  // 打开全本阅读器 / 切章 / 翻页时，立即将阅读器滚回顶部，无需手滑
  useLayoutEffect(() => {
    if (activeFullBook && fullReaderScrollRef.current) {
      fullReaderScrollRef.current.scrollTop = 0;
    }
  }, [activeFullBook, chapterIdx, pageIdx]);

  // 打开原典精解阅读器时，立即将阅读器滚回顶部
  useLayoutEffect(() => {
    if (selectedDigestBook && digestReaderScrollRef.current) {
      digestReaderScrollRef.current.scrollTop = 0;
    }
  }, [selectedDigestBook]);

  // 初次进入古籍藏书阁时归零滚动位置，避免沿用首页滚动偏移
  useLayoutEffect(() => {
    if (bookshelfScrollRef.current) {
      bookshelfScrollRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("./books/catalog.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (!active) return;
        setFullCatalog(Array.isArray(list) ? list : []);
        setLoadingFull(false);
      })
      .catch(() => {
        if (active) setLoadingFull(false);
      });

    loadClassicsDb().then((list) => {
      if (!active) return;
      setEntries(list);
      setLoadingDigest(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useBackHandler(showTools, () => setShowTools(false));
  useBackHandler(immersive, () => setImmersive(false));
  useBackHandler(Boolean(activeFullBook), () => setActiveFullBook(null));
  useBackHandler(Boolean(selectedDigestBook), () => setSelectedDigestBook(null));

  useEffect(() => {
    if (!activeFullBook) return;
    saveReaderProgress({
      bookId: activeFullBook.id,
      chapterIdx,
      pageIdx,
      updatedAt: new Date().toISOString(),
    });
  }, [activeFullBook, chapterIdx, pageIdx]);

  const jumpedRef = useRef<string>("");

  const openFullBook = async (meta: FullBookMeta, jumpOpts?: { chapterTitle?: string; query?: string }) => {
    setLoadingBookId(meta.id);
    try {
      const resp = await fetch(`./books/${meta.id}.json`);
      if (!resp.ok) throw new Error("加载古籍失败");
      const data = (await resp.json()) as FullBookData;
      let targetCh = 0;
      let targetPg = 0;
      if (jumpOpts?.chapterTitle) {
        const idx = data.chapters.findIndex((c) => c.title === jumpOpts.chapterTitle);
        targetCh = idx >= 0 ? idx : 0;
      } else {
        const saved = loadReaderProgress(meta.id);
        targetCh = saved && saved.chapterIdx < data.chapters.length ? saved.chapterIdx : 0;
        targetPg = saved ? Math.max(0, saved.pageIdx) : 0;
      }
      setActiveFullBook(data);
      setChapterIdx(targetCh);
      setPageIdx(targetPg);
      setHighlightTerm((jumpOpts?.query || search).trim());
    } catch {
      // ignore
    } finally {
      setLoadingBookId(null);
    }
  };

  useEffect(() => {
    if (!initialJump?.bookId || fullCatalog.length === 0) return;
    const key = `${initialJump.bookId}|${initialJump.chapterTitle || ""}|${initialJump.query || ""}`;
    if (jumpedRef.current === key) return;
    const meta = fullCatalog.find((b) => b.id === initialJump.bookId);
    if (!meta) return;
    jumpedRef.current = key;
    void openFullBook(meta, { chapterTitle: initialJump.chapterTitle, query: initialJump.query });
  }, [initialJump, fullCatalog]);

  const fullBookPages = useMemo(() => {
    if (!activeFullBook) return [];
    const ch = activeFullBook.chapters[chapterIdx];
    return ch ? paginateText(ch.content) : [];
  }, [activeFullBook, chapterIdx]);

  const filteredFullBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fullCatalog.filter((b) => {
      if (category !== "all" && b.category !== category) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
      );
    });
  }, [fullCatalog, category, search]);

  const allDigestBooks = useMemo<BookGroup[]>(() => {
    const map = new Map<string, BookGroup>();
    for (const item of entries) {
      const key = `${item.category}::${item.book}`;
      const existing = map.get(key);
      if (existing) existing.entries.push(item);
      else map.set(key, { book: item.book, category: item.category, entries: [item] });
    }
    return Array.from(map.values()).sort((a, b) => b.entries.length - a.entries.length);
  }, [entries]);

  const filteredDigestBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDigestBooks.filter((group) => {
      if (category !== "all" && group.category !== category) return false;
      if (!q) return true;
      if (group.book.toLowerCase().includes(q)) return true;
      return group.entries.some(
        (e) =>
          e.chapter.toLowerCase().includes(q) ||
          e.original_text.toLowerCase().includes(q) ||
          e.explanation.toLowerCase().includes(q) ||
          e.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [allDigestBooks, category, search]);

  const copyText = async (text: string, id: string) => {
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
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const textSizeClass = "text-[15px] leading-[1.92]";
  const expSizeClass = "text-[13px] leading-[1.76]";

  // 1. Full-Text Paginated Book Reader View (independent fixed overlay, instant cover)
  if (activeFullBook) {
    if (activeFullBook.completeness === "missing" || activeFullBook.chapters.length === 0) {
      return (
        <div
          key={`full-missing-${activeFullBook.id}`}
          ref={fullReaderScrollRef}
          className="fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-obsidian text-ink safe-bottom pb-20"
        >
          <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-4 pb-3 safe-top">
            <div className="max-w-2xl mx-auto flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveFullBook(null)}
                aria-label="返回书架"
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink shrink-0 btn-press"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-cn-serif text-sm sm:text-base font-bold text-ink truncate tracking-wide">
                  《{activeFullBook.title}》
                </h1>
                <p className="text-[11px] text-inkMuted truncate mt-0.5">
                  {activeFullBook.author} · 公版全本标缺
                </p>
              </div>
            </div>
          </header>
          <main className="max-w-2xl mx-auto px-3.5 sm:px-4 pt-6 space-y-4">
            <div
              data-testid="fullbook-missing-notice"
              className="rounded-2xl bg-panel border border-gold/40 p-5 space-y-3 shadow-sm"
            >
              <div className="flex items-center gap-2 text-gold">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h2 className="font-cn-serif text-base font-bold">公版全本标缺说明（未占位凑齐）</h2>
              </div>
              <p className="text-xs text-ink leading-relaxed">{activeFullBook.description}</p>
              {activeFullBook.edition && (
                <div className="text-xs text-inkMuted">
                  <strong className="text-ink">核查版本状态：</strong>
                  {activeFullBook.edition}
                </div>
              )}
              {activeFullBook.missing_volumes && activeFullBook.missing_volumes.length > 0 && (
                <div className="text-xs text-inkMuted">
                  <strong className="text-ink">标缺范围：</strong>
                  {activeFullBook.missing_volumes.join("；")}
                </div>
              )}
              {activeFullBook.caveat && (
                <div className="rounded-xl bg-obsidian border border-line p-3 text-xs text-inkMuted leading-relaxed">
                  {activeFullBook.caveat}
                </div>
              )}
              {activeFullBook.verified_at && (
                <div className="text-[11px] text-inkMuted">核验日期：{activeFullBook.verified_at}</div>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setActiveFullBook(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-gold text-btnInk text-xs font-semibold btn-press"
                >
                  返回古籍书架
                </button>
              </div>
            </div>
          </main>
        </div>
      );
    }

    const ch = activeFullBook.chapters[chapterIdx];
    const currentPageText = fullBookPages[pageIdx] || "";
    const totalPages = fullBookPages.length;
    const activeSourceUrl = ch?.source_url || activeFullBook.source_url;
    const activeRevid = ch?.revid ?? activeFullBook.source_revid;

    const goPage = (nextPage: number) => {
      setPageIdx(nextPage);
    };

    const goChapter = (nextCh: number) => {
      setChapterIdx(nextCh);
      setPageIdx(0);
    };

    const bookmarkId = `${activeFullBook.id}_${chapterIdx}_${pageIdx}`;
    const isBookmarked = bookmarks.some((b) => b.id === bookmarkId);
    const bookAnnotations = annotations.filter((a) => a.bookId === activeFullBook.id);

    const activeBookProv = getFullBookProvenanceInfo(activeFullBook);

    const handleAttachCurrentPage = () => {
      if (!onAttachToPrompt) return;
      onAttachToPrompt({
        id: `reader_${activeFullBook.id}_${chapterIdx}_${pageIdx}`,
        kind: "classic_quote",
        label: `[${activeBookProv.shortBadge}] 《${activeFullBook.title}》·${ch?.title || ""}`,
        detail: currentPageText.slice(0, 260).trim(),
        source: `${activeFullBook.title}·${ch?.title || ""}（${activeBookProv.excerptTag} / ${activeFullBook.edition || activeFullBook.author}）`,
      });
      setAttachedFlash(true);
      window.setTimeout(() => setAttachedFlash(false), 1800);
    };

    return (
      <div
        key={`full-${activeFullBook.id}`}
        ref={fullReaderScrollRef}
        className="fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-obsidian text-ink safe-bottom pb-20"
      >
        {!immersive && (
          <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-4 pb-3 safe-top">
            <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveFullBook(null)}
                  aria-label="返回书架"
                  className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink shrink-0 btn-press"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="font-cn-serif text-sm sm:text-base font-bold text-ink truncate tracking-wide">
                    《{activeFullBook.title}》
                  </h1>
                  <p className="text-[11px] text-inkMuted truncate mt-0.5">
                    {activeFullBook.author} · 共 {activeFullBook.total_chars.toLocaleString()} 字
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="目录、书内搜索与批注"
                  onClick={() => setShowTools(true)}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-gold btn-press"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label={isBookmarked ? "取消书签" : "添加书签"}
                  onClick={() => {
                    const res = toggleReaderBookmark({
                      id: bookmarkId,
                      bookId: activeFullBook.id,
                      bookTitle: activeFullBook.title,
                      chapterIdx,
                      chapterTitle: ch?.title || activeFullBook.title,
                      pageIdx,
                      snippet: currentPageText.slice(0, 80).trim(),
                      createdAt: new Date().toISOString(),
                    });
                    setBookmarks(res.list);
                  }}
                  className={`w-9 h-9 flex items-center justify-center rounded-xl border btn-press ${
                    isBookmarked ? "bg-gold/15 border-gold text-gold" : "bg-panel border-line text-inkMuted"
                  }`}
                >
                  <Bookmark className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="沉浸阅读"
                  onClick={() => setImmersive(true)}
                  className="w-9 h-9 flex items-center justify-center rounded-xl bg-panel border border-line text-inkMuted hover:text-gold btn-press"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => copyText(`《${activeFullBook.title} · ${ch?.title || ""}》\n${currentPageText}`, "full_page")}
                  className="min-h-[36px] flex items-center gap-1 px-2 py-1.5 rounded-xl bg-panel border border-line text-xs text-gold btn-press"
                >
                  {copiedId === "full_page" ? <Check className="w-3.5 h-3.5 text-[#2e7d47]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{copiedId === "full_page" ? "已复制" : "复制"}</span>
                </button>
              </div>
            </div>
          </header>
        )}

        <main className="max-w-2xl mx-auto px-3.5 sm:px-4 pt-4 space-y-4">
          {immersive && (
            <div className="flex items-center justify-between text-xs text-inkMuted safe-top">
              <span>《{activeFullBook.title}》· {ch?.title}</span>
              <button
                type="button"
                onClick={() => setImmersive(false)}
                className="px-2.5 py-1 rounded-lg bg-panel border border-line text-gold font-medium"
              >
                退出沉浸
              </button>
            </div>
          )}

          {onAttachToPrompt && !immersive && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-panel border border-gold/35 p-3">
              <button
                type="button"
                onClick={handleAttachCurrentPage}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gold text-btnInk text-xs font-semibold btn-press"
              >
                {attachedFlash ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{attachedFlash ? "已带出处加入提示词" : "本页带真实出处加入提示词"}</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-obsidian border border-line text-xs text-gold font-medium btn-press"
              >
                {returnLabel || "返回报告"}
              </button>
            </div>
          )}

          {!immersive && (activeFullBook.edition || activeSourceUrl || (activeFullBook.missing_volumes && activeFullBook.missing_volumes.length > 0)) && (
            <div
              data-testid="fullbook-provenance-bar"
              className="rounded-2xl bg-panel border border-line p-3 space-y-1.5 text-[11px]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold border ${
                      activeBookProv.tierKey === "unverified_edition"
                        ? "bg-[#b85a3a]/15 text-[#b85a3a] border-[#b85a3a]/40"
                        : activeBookProv.tierKey === "verified_partial" || activeBookProv.tierKey === "verified_partial_tables"
                        ? "bg-[#c9921a]/15 text-[#c9921a] border-[#c9921a]/40"
                        : "bg-[#2e7d47]/15 text-[#2e7d47] border-[#2e7d47]/40"
                    }`}
                  >
                    {activeBookProv.detailLabel}
                  </span>
                  {activeFullBook.edition && (
                    <span className="text-ink font-medium truncate">{activeFullBook.edition}</span>
                  )}
                </div>
                {activeSourceUrl && (
                  <a
                    href={activeSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-gold hover:underline shrink-0"
                  >
                    <span>维基文库底本{activeRevid ? ` #${activeRevid}` : ""}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              {activeFullBook.included_volumes && (
                <div className="text-inkMuted">
                  已收录：{activeFullBook.included_volumes}
                  {activeFullBook.verified_at ? ` · 核验于 ${activeFullBook.verified_at}` : ""}
                </div>
              )}
              {activeFullBook.missing_volumes && activeFullBook.missing_volumes.length > 0 && (
                <div className="text-[#b85a3a] leading-relaxed">
                  已标缺卷目（未补造）：{activeFullBook.missing_volumes.join("；")}
                </div>
              )}
              {activeFullBook.missing_tables && activeFullBook.missing_tables.length > 0 && (
                <div className="text-[#c9921a] leading-relaxed">
                  已标缺附表（卷目齐全、未补造）：{activeFullBook.missing_tables.join("；")}
                </div>
              )}
              {activeFullBook.caveat && (
                <div className="text-inkMuted leading-relaxed">版本说明：{activeFullBook.caveat}</div>
              )}
            </div>
          )}

          {!immersive && activeFullBook.chapters.length > 1 && (
            <div className="rounded-2xl bg-panel border border-line p-3 flex items-center justify-between gap-2">
              <span className="text-xs text-gold font-medium shrink-0">选择章节</span>
              <select
                value={chapterIdx}
                onChange={(e) => goChapter(Number(e.target.value))}
                className="flex-1 min-w-0 min-h-[38px] rounded-xl bg-obsidian border border-line px-3 py-1.5 text-xs text-ink outline-none focus:border-gold"
              >
                {activeFullBook.chapters.map((c, idx) => (
                  <option key={idx} value={idx}>
                    第 {idx + 1} 卷/章：{c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <article className="rounded-2xl bg-panel border border-line p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <h2 className="font-cn-serif text-base font-bold text-gold tracking-wide">
                {ch?.title || activeFullBook.title}
              </h2>
              <span className="text-xs text-inkMuted shrink-0">
                第 {pageIdx + 1} / {totalPages} 页
              </span>
            </div>
            <div className={`${textSizeClass} classic-prose text-ink whitespace-pre-wrap`}>
              {renderHighlightedText(currentPageText, highlightTerm)}
            </div>
          </article>

          {showTools && (
            <ReaderToolsDrawer
              bookId={activeFullBook.id}
              bookTitle={activeFullBook.title}
              chapters={activeFullBook.chapters}
              currentChapterIdx={chapterIdx}
              currentPageText={currentPageText}
              bookmarks={bookmarks}
              annotations={bookAnnotations}
              onJumpChapter={(cIdx, pIdx = 0, term) => {
                setChapterIdx(cIdx);
                setPageIdx(pIdx);
                if (term !== undefined) setHighlightTerm(term);
              }}
              onAddAnnotation={(q, n) => {
                const res = saveReaderAnnotationSafe({
                  id: `note_${Date.now()}`,
                  bookId: activeFullBook.id,
                  bookTitle: activeFullBook.title,
                  chapterIdx,
                  chapterTitle: ch?.title || activeFullBook.title,
                  quote: q,
                  note: n,
                  createdAt: new Date().toISOString(),
                });
                setAnnotations(res.list);
              }}
              onDeleteAnnotation={(id) => setAnnotations(deleteReaderAnnotationSafe(id).list)}
              onClose={() => setShowTools(false)}
            />
          )}

          {/* Pagination Footer */}
          <div className="flex items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={pageIdx === 0 && chapterIdx === 0}
              onClick={() => {
                if (pageIdx > 0) goPage(pageIdx - 1);
                else if (chapterIdx > 0) goChapter(chapterIdx - 1);
              }}
              className="flex-1 min-h-[46px] py-3 rounded-2xl bg-panel border border-line text-xs font-semibold text-ink flex items-center justify-center gap-1 disabled:opacity-40 btn-press"
            >
              <ChevronLeft className="w-4 h-4 text-gold" />
              {pageIdx > 0 ? "上一页" : "上一章"}
            </button>
            <button
              type="button"
              disabled={pageIdx >= totalPages - 1 && chapterIdx >= activeFullBook.chapters.length - 1}
              onClick={() => {
                if (pageIdx < totalPages - 1) goPage(pageIdx + 1);
                else if (chapterIdx < activeFullBook.chapters.length - 1) goChapter(chapterIdx + 1);
              }}
              className="flex-1 min-h-[46px] py-3 rounded-2xl bg-gold text-btnInk text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40 btn-press"
            >
              {pageIdx < totalPages - 1 ? "下一页" : "下一章"}
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </main>
      </div>
    );
  }

  // 2. Digest Book Reader View (independent fixed overlay, instant cover)
  if (selectedDigestBook) {
    const catInfo = CATEGORY_META[selectedDigestBook.category] || CATEGORY_META.all;
    return (
      <div
        key={`digest-${selectedDigestBook.category}-${selectedDigestBook.book}`}
        ref={digestReaderScrollRef}
        className="fixed inset-0 z-30 overflow-y-auto overscroll-contain bg-obsidian text-ink safe-bottom pb-16"
      >
        <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-4 pb-3 safe-top">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedDigestBook(null)}
                aria-label="返回书架"
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink shrink-0 btn-press"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-cn-serif text-sm sm:text-base font-bold text-ink truncate tracking-wide">
                  《{selectedDigestBook.book}》
                </h1>
                <p className="text-[11px] text-inkMuted truncate mt-0.5">
                  {catInfo.label} · 共收录 {selectedDigestBook.entries.length} 篇核心原典
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowExplanation((v) => !v)}
                className={`min-h-[38px] flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs btn-press ${
                  showExplanation ? "bg-gold/15 border-gold/40 text-gold font-medium" : "bg-panel border-line text-inkMuted"
                }`}
              >
                {showExplanation ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                白话
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-2xl mx-auto px-3.5 sm:px-4 pt-4 space-y-4">
          {selectedDigestBook.entries.map((entry, idx) => {
            const isCompiled = entry.provenance_tier === "compiled_reference_digest";
            return (
            <article key={entry.id} className="rounded-2xl bg-panel border border-line p-4 sm:p-5 space-y-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2 border-b border-line/70 pb-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono text-gold">第 {idx + 1} 篇</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                        isCompiled ? "bg-panelLight text-ink" : "bg-gold/15 text-gold"
                      }`}
                    >
                      {isCompiled ? "体系整理词条·非逐字古籍原文" : "古籍原典原文"}
                    </span>
                  </div>
                  <h2 className="font-cn-serif text-base font-bold text-ink mt-0.5 tracking-wide">
                    {entry.chapter}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      isCompiled
                        ? `[体系整理词条（非原书逐字原文）：${entry.book}·${entry.chapter}]\n【要点】${entry.original_text}\n【释义】${entry.explanation}`
                        : `《${entry.book}·${entry.chapter}》\n【原文】${entry.original_text}\n【白话】${entry.explanation}`,
                      entry.id
                    )
                  }
                  className="shrink-0 min-h-[34px] flex items-center gap-1 px-2.5 py-1 rounded-xl bg-obsidian border border-line text-xs text-inkMuted hover:text-gold btn-press"
                >
                  {copiedId === entry.id ? <Check className="w-3.5 h-3.5 text-[#2e7d47]" /> : <Copy className="w-3.5 h-3.5 text-gold" />}
                  {copiedId === entry.id ? "已复制" : "复制"}
                </button>
              </div>
              <div className={`rounded-xl bg-obsidian/80 border-l-4 px-4 py-3.5 ${isCompiled ? "border-line" : "border-gold"}`}>
                <p className={`${textSizeClass} classic-prose text-ink`}>
                  {isCompiled ? entry.original_text : `「${entry.original_text}」`}
                </p>
              </div>
              {showExplanation && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-gold">{isCompiled ? "释义说明" : "白话精解"}</div>
                  <p className={`${expSizeClass} text-inkMuted`}>{entry.explanation}</p>
                </div>
              )}
            </article>
            );
          })}
        </main>
      </div>
    );
  }

  const totalFullChars = fullCatalog.reduce((acc, b) => acc + b.total_chars, 0);
  const readableFullCount = fullCatalog.filter((b) => b.completeness !== "missing" && b.chapter_count > 0).length;
  const completeFullCount = fullCatalog.filter(
    (b) => getFullBookProvenanceInfo(b).tierKey === "verified_complete" && b.chapter_count > 0
  ).length;
  const partialOrCompiledCount = Math.max(0, readableFullCount - completeFullCount);
  const missingFullCount = fullCatalog.length - readableFullCount;

  // 3. Bookshelf View with Two Tabs (independent fixed overlay, instant full-screen cover)
  return (
    <div
      ref={bookshelfScrollRef}
      className="fixed inset-0 z-20 overflow-y-auto overscroll-contain bg-obsidian text-ink safe-bottom pb-16"
    >
      <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur-md border-b border-line px-3.5 sm:px-4 pb-3 safe-top">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="返回首页"
              className="w-10 h-10 flex items-center justify-center rounded-xl bg-panel border border-line text-ink shrink-0 btn-press"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-cn-serif text-base font-bold text-ink flex items-center gap-1.5 tracking-wide">
                <BookOpen className="w-4 h-4 text-gold shrink-0" />
                <span className="truncate">古籍藏书阁</span>
              </h1>
              <p className="text-[11px] text-inkMuted truncate mt-0.5">
                公版典籍 {readableFullCount} 部（完整全本 {completeFullCount} · 部分/整理本 {partialOrCompiledCount}
                {missingFullCount > 0 ? ` · 标缺 ${missingFullCount}` : ""}）· {(totalFullChars / 10000).toFixed(1)} 万字
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-4">
        {/* Top Segmented Switch */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => { setLibraryTab("fulltext"); setCategory("all"); }}
            className={`py-2.5 rounded-2xl text-xs font-bold border btn-press ${
              libraryTab === "fulltext" ? "bg-gold text-btnInk border-gold shadow-sm" : "bg-panel text-inkMuted border-line"
            }`}
          >
            公版古籍书库 ({readableFullCount}部{missingFullCount > 0 ? `/${missingFullCount}缺` : ""})
          </button>
          <button
            type="button"
            onClick={() => { setLibraryTab("digest"); setCategory("all"); }}
            className={`py-2.5 rounded-2xl text-xs font-bold border btn-press ${
              libraryTab === "digest" ? "bg-gold text-btnInk border-gold shadow-sm" : "bg-panel text-inkMuted border-line"
            }`}
          >
            原典精解 ({allDigestBooks.length}部)
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索书名、作者、篇目或原典关键词（如：滴天髓、周易、灵棋、果老）"
            className="w-full rounded-2xl bg-panel border border-line pl-10 pr-9 py-3 text-sm text-ink outline-none focus:border-gold shadow-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-inkMuted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORY_ORDER.map((catKey) => {
            const meta = CATEGORY_META[catKey];
            const active = category === catKey;
            const count =
              libraryTab === "fulltext"
                ? catKey === "all"
                  ? fullCatalog.length
                  : fullCatalog.filter((b) => b.category === catKey).length
                : catKey === "all"
                ? allDigestBooks.length
                : allDigestBooks.filter((b) => b.category === catKey).length;
            if (catKey !== "all" && count === 0) return null;
            return (
              <button
                key={catKey}
                type="button"
                onClick={() => setCategory(catKey)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border btn-press ${
                  active ? "bg-gold text-btnInk border-gold shadow-sm" : "bg-panel text-inkMuted border-line hover:border-gold/40"
                }`}
              >
                {meta.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Full-Text Bookshelf */}
        {libraryTab === "fulltext" ? (
          loadingFull ? (
            <div className="text-center py-16 text-xs text-inkMuted">正在加载离线全本古籍目录…</div>
          ) : filteredFullBooks.length === 0 ? (
            <div className="rounded-2xl bg-panel border border-line p-8 text-center text-xs text-inkMuted">
              未找到匹配的公版全本古籍。
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredFullBooks.map((book) => {
                const catInfo = CATEGORY_META[book.category] || CATEGORY_META.all;
                const isOpening = loadingBookId === book.id;
                const prov = getFullBookProvenanceInfo(book);
                const isMissing = prov.tierKey === "missing" || book.chapter_count === 0;
                return (
                  <button
                    key={book.id}
                    type="button"
                    data-testid={`fullbook-card-${book.id}`}
                    disabled={isOpening}
                    onClick={() => openFullBook(book)}
                    className={`group text-left rounded-2xl bg-panel border p-4 shadow-sm flex flex-col justify-between gap-2.5 transition btn-press relative overflow-hidden ${
                      isMissing ? "border-line/80 opacity-85 hover:border-gold/40" : "border-line hover:border-gold/60"
                    }`}
                  >
                    <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-gold via-gold/40 to-transparent" />
                    <div className="pl-1.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${catInfo.color}`}>
                            {catInfo.label}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${
                              prov.tierKey === "missing" || prov.tierKey === "unverified_edition"
                                ? "text-[#b85a3a] border-[#b85a3a]/40 bg-[#b85a3a]/10"
                                : prov.tierKey === "verified_partial" || prov.tierKey === "verified_partial_tables"
                                ? "text-[#c9921a] border-[#c9921a]/40 bg-[#c9921a]/10"
                                : "text-[#2e7d47] border-[#2e7d47]/40 bg-[#2e7d47]/10"
                            }`}
                          >
                            {prov.shortBadge}
                          </span>
                        </div>
                        <span className="text-[11px] text-gold font-medium shrink-0">
                          {isMissing ? "暂无正文" : `${(book.total_chars / 10000).toFixed(1)} 万字`}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-ink group-hover:text-gold transition">
                        《{book.title}》
                      </h2>
                      <div className="text-[11px] text-inkMuted">{book.author}</div>
                      <p className="text-xs text-inkMuted line-clamp-2 leading-relaxed">{book.description}</p>
                    </div>
                    <div className="pl-1.5 flex items-center justify-between text-[11px] text-gold pt-1 border-t border-line/60">
                      <span>
                        {isMissing
                          ? "0 卷 · 已核实标缺"
                          : `共 ${book.chapter_count} 卷/章 · ${prov.tierKey === "verified_complete" ? "全本离线" : prov.shortBadge}`}
                      </span>
                      <span className="flex items-center gap-1 font-medium">
                        {isOpening ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isMissing ? "查看标缺说明" : "开卷阅读"}
                        {!isOpening && <ChevronRight className="w-3.5 h-3.5" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : loadingDigest ? (
          <div className="text-center py-16 text-xs text-inkMuted">正在加载离线原典精解…</div>
        ) : filteredDigestBooks.length === 0 ? (
          <div className="rounded-2xl bg-panel border border-line p-8 text-center text-xs text-inkMuted">
            未找到匹配的典籍或原典词条。
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredDigestBooks.map((group) => {
              const catInfo = CATEGORY_META[group.category] || CATEGORY_META.all;
              const preview = group.entries[0]?.original_text || "";
              const allCompiled = group.entries.every((e) => e.provenance_tier === "compiled_reference_digest");
              return (
                <button
                  key={`${group.category}::${group.book}`}
                  type="button"
                  onClick={() => setSelectedDigestBook(group)}
                  className="group text-left rounded-2xl bg-panel border border-line hover:border-gold/60 p-4 shadow-sm flex flex-col justify-between gap-2.5 transition btn-press relative overflow-hidden"
                >
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-gold/80 via-gold/40 to-transparent" />
                  <div className="pl-1.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${catInfo.color}`}>
                          {catInfo.label}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${
                            allCompiled
                              ? "text-inkMuted border-line bg-obsidian"
                              : "text-gold border-gold/40 bg-gold/10"
                          }`}
                        >
                          {allCompiled ? "整理词条" : "原典精解"}
                        </span>
                      </div>
                      <span className="text-[11px] text-inkMuted shrink-0">共 {group.entries.length} 篇</span>
                    </div>
                    <h2 className="text-base font-bold text-ink group-hover:text-gold transition">
                      {allCompiled ? group.book : `《${group.book}》`}
                    </h2>
                    <p className="text-xs text-inkMuted line-clamp-2 leading-relaxed">
                      {allCompiled ? preview : `「${preview}」`}
                    </p>
                  </div>
                  <div className="pl-1.5 flex items-center justify-between text-[11px] text-gold pt-1 border-t border-line/60">
                    <span className="truncate">含：{group.entries.slice(0, 2).map((e) => e.chapter).join(" / ")}</span>
                    <span className="flex items-center gap-0.5 shrink-0 font-medium">
                      阅读 <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
