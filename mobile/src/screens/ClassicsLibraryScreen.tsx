import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Search,
  Type,
  X,
} from "lucide-react";
import { loadClassicsDb, type ClassicEntry } from "../services/knowledgeIndex";
import { useBackHandler } from "../utils/backHandler";

interface Props {
  onBack: () => void;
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
  qizheng: { label: "七政四余", color: "text-[#c9921a] border-[#c9921a]/35 bg-[#c9921a]/10" },
  western: { label: "西洋占星", color: "text-[#2665a8] border-[#2665a8]/35 bg-[#2665a8]/10" },
  vedic: { label: "印度吠陀", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  tarot: { label: "塔罗典籍", color: "text-[#7a3e9d] border-[#7a3e9d]/35 bg-[#7a3e9d]/10" },
  kanxiang: { label: "相学典籍", color: "text-[#b85a3a] border-[#b85a3a]/35 bg-[#b85a3a]/10" },
};

const CATEGORY_ORDER = [
  "all", "bazi", "ziwei", "qimen", "liuyao", "meihua", "daliuren",
  "xiaoliuren", "taiyi", "yijing", "qizheng", "western", "vedic", "tarot", "kanxiang",
];

interface BookGroup {
  book: string;
  category: string;
  entries: ClassicEntry[];
}

export const ClassicsLibraryScreen: React.FC<Props> = ({ onBack }) => {
  const [entries, setEntries] = useState<ClassicEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedBook, setSelectedBook] = useState<BookGroup | null>(null);
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [showExplanation, setShowExplanation] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadClassicsDb().then((list) => {
      if (!active) return;
      setEntries(list);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Android back button closes book reader before leaving bookshelf
  useBackHandler(Boolean(selectedBook), () => setSelectedBook(null));

  const allBooks = useMemo<BookGroup[]>(() => {
    const map = new Map<string, BookGroup>();
    for (const item of entries) {
      const key = `${item.category}::${item.book}`;
      const existing = map.get(key);
      if (existing) {
        existing.entries.push(item);
      } else {
        map.set(key, { book: item.book, category: item.category, entries: [item] });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.entries.length - a.entries.length);
  }, [entries]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBooks.filter((group) => {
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
  }, [allBooks, category, search]);

  const handleCopyEntry = async (entry: ClassicEntry) => {
    const text = `《${entry.book}·${entry.chapter}》\n【原文】${entry.original_text}\n【白话】${entry.explanation}`;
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
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1800);
  };

  const cycleFontSize = () => {
    setFontSize((prev) => (prev === "sm" ? "md" : prev === "md" ? "lg" : "sm"));
  };

  const textSizeClass =
    fontSize === "lg" ? "text-base leading-8" : fontSize === "sm" ? "text-xs leading-6" : "text-sm leading-7";

  const expSizeClass =
    fontSize === "lg" ? "text-sm leading-7" : fontSize === "sm" ? "text-[11px] leading-5" : "text-xs leading-6";

  // Dedicated Book Reader View
  if (selectedBook) {
    const catInfo = CATEGORY_META[selectedBook.category] || CATEGORY_META.all;
    return (
      <div className="min-h-screen bg-obsidian text-ink pb-14 animate-page-enter">
        <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setSelectedBook(null)}
                className="p-1.5 rounded-lg bg-panel border border-line text-ink shrink-0 btn-press"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-ink truncate">《{selectedBook.book}》</h1>
                <p className="text-[11px] text-inkMuted">
                  {catInfo.label} · 共收录 {selectedBook.entries.length} 篇核心原典
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={cycleFontSize}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-panel border border-line text-[11px] text-ink btn-press"
                title="切换字号"
              >
                <Type className="w-3.5 h-3.5 text-gold" />
                {fontSize === "sm" ? "小字" : fontSize === "lg" ? "大字" : "中字"}
              </button>
              <button
                type="button"
                onClick={() => setShowExplanation((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] btn-press ${
                  showExplanation
                    ? "bg-gold/15 border-gold/40 text-gold font-medium"
                    : "bg-panel border-line text-inkMuted"
                }`}
              >
                {showExplanation ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                白话
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-2xl mx-auto p-4 space-y-4">
          {/* Chapter quick jump bar */}
          {selectedBook.entries.length > 1 && (
            <div className="rounded-2xl bg-panel border border-line p-3 space-y-2">
              <div className="text-[11px] font-medium text-gold">目录速览</div>
              <div className="flex flex-wrap gap-1.5">
                {selectedBook.entries.map((entry, idx) => (
                  <a
                    key={entry.id}
                    href={`#chapter-${entry.id}`}
                    className="px-2.5 py-1 rounded-lg bg-obsidian border border-line text-[11px] text-ink hover:border-gold/50"
                  >
                    {idx + 1}. {entry.chapter}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Reading chapters */}
          {selectedBook.entries.map((entry, idx) => (
            <article
              key={entry.id}
              id={`chapter-${entry.id}`}
              className="rounded-2xl bg-panel border border-line p-4 sm:p-5 space-y-3 shadow-sm scroll-mt-20"
            >
              <div className="flex items-start justify-between gap-2 border-b border-line/70 pb-2.5">
                <div>
                  <span className="text-[10px] font-mono text-gold">第 {idx + 1} 篇</span>
                  <h2 className="text-base font-bold text-ink mt-0.5">{entry.chapter}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyEntry(entry)}
                  className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-obsidian border border-line text-[11px] text-inkMuted hover:text-gold hover:border-gold/40 btn-press"
                >
                  {copiedId === entry.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#2e7d47]" />
                      <span className="text-[#2e7d47]">已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-gold" />
                      <span>复制</span>
                    </>
                  )}
                </button>
              </div>

              {/* Classical Quote Block */}
              <div className="rounded-xl bg-obsidian/80 border-l-4 border-gold px-3.5 py-3">
                <p className={`${textSizeClass} font-serif text-ink tracking-wide`}>
                  「{entry.original_text}」
                </p>
              </div>

              {/* Plain Chinese Explanation */}
              {showExplanation && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-gold">白话精解</div>
                  <p className={`${expSizeClass} text-inkMuted`}>{entry.explanation}</p>
                </div>
              )}

              {/* Keywords */}
              {entry.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {entry.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md bg-panelLight border border-line text-[10px] text-inkMuted"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </main>
      </div>
    );
  }

  // Bookshelf View
  return (
    <div className="min-h-screen bg-obsidian text-ink pb-14 animate-page-enter">
      <header className="sticky top-0 z-20 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button onClick={onBack} className="p-1.5 rounded-lg bg-panel border border-line text-ink btn-press">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-base font-bold text-ink flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-gold" />
                古籍藏书阁
              </h1>
              <p className="text-[11px] text-inkMuted">
                离线典籍库 · 共 {allBooks.length} 部经典 · {entries.length} 篇原典精解
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索书名、篇目、原典句或关键词（如：病药、冰鉴、烟波、用神）"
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
              catKey === "all"
                ? allBooks.length
                : allBooks.filter((b) => b.category === catKey).length;
            return (
              <button
                key={catKey}
                type="button"
                onClick={() => setCategory(catKey)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border btn-press ${
                  active
                    ? "bg-gold text-btnInk border-gold shadow-sm"
                    : "bg-panel text-inkMuted border-line hover:border-gold/40"
                }`}
              >
                {meta.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Books Grid */}
        {loading ? (
          <div className="text-center py-16 text-xs text-inkMuted">正在加载离线藏书…</div>
        ) : filteredBooks.length === 0 ? (
          <div className="rounded-2xl bg-panel border border-line p-8 text-center text-xs text-inkMuted">
            未找到匹配的典籍或原典词条，换个关键词试试。
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredBooks.map((group) => {
              const catInfo = CATEGORY_META[group.category] || CATEGORY_META.all;
              const preview = group.entries[0]?.original_text || "";
              return (
                <button
                  key={`${group.category}::${group.book}`}
                  type="button"
                  onClick={() => setSelectedBook(group)}
                  className="group text-left rounded-2xl bg-panel border border-line hover:border-gold/60 p-4 shadow-sm flex flex-col justify-between gap-2.5 transition btn-press relative overflow-hidden"
                >
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-gold/80 via-gold/40 to-transparent" />
                  <div className="pl-1.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${catInfo.color}`}>
                        {catInfo.label}
                      </span>
                      <span className="text-[11px] text-inkMuted">共 {group.entries.length} 篇</span>
                    </div>
                    <h2 className="text-base font-bold text-ink group-hover:text-gold transition">
                      《{group.book}》
                    </h2>
                    <p className="text-xs text-inkMuted line-clamp-2 leading-relaxed">
                      「{preview}」
                    </p>
                  </div>
                  <div className="pl-1.5 flex items-center justify-between text-[11px] text-gold pt-1 border-t border-line/60">
                    <span className="truncate">
                      含：{group.entries.slice(0, 2).map((e) => e.chapter).join(" / ")}
                    </span>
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
