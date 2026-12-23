export interface KnowledgeEntry {
  id: string;
  skill_id: string;
  source_file: string;
  section_title: string;
  keywords: string[];
  summary: string;
  content: string;
}

export interface ClassicEntry {
  id: string;
  category: string;
  book: string;
  chapter: string;
  original_text: string;
  explanation: string;
  keywords: string[];
}

export interface DualCitationResult {
  classics: ClassicEntry[];
  skillQuotes: KnowledgeEntry[];
}

let cachedIndex: KnowledgeEntry[] | null = null;
let cachedClassics: ClassicEntry[] | null = null;

export async function loadKnowledgeIndex(): Promise<KnowledgeEntry[]> {
  if (cachedIndex) return cachedIndex;
  try {
    const resp = await fetch("./skills/knowledge_index.json");
    if (!resp.ok) return [];
    const data = await resp.json();
    cachedIndex = Array.isArray(data) ? data : [];
    return cachedIndex;
  } catch {
    return [];
  }
}

export async function loadClassicsDb(): Promise<ClassicEntry[]> {
  if (cachedClassics) return cachedClassics;
  try {
    const resp = await fetch("./classics/classics_db.json");
    if (!resp.ok) return [];
    const data = await resp.json();
    cachedClassics = Array.isArray(data) ? data : [];
    return cachedClassics;
  } catch {
    return [];
  }
}

function mapSkillToClassicCategories(skillId: string): string[] {
  if (skillId === "bazi") return ["bazi"];
  if (skillId === "ziwei") return ["ziwei"];
  if (skillId === "bazi-ziwei" || skillId === "mingyu") return ["bazi", "ziwei"];
  if (skillId === "qizheng-siyu") return ["qizheng"];
  if (skillId === "western-astro") return ["western"];
  if (skillId === "tarot") return ["tarot"];
  if (skillId === "tenpai-kanxiang") return ["kanxiang"];
  if (skillId === "qimen-forecast") return ["qimen"];
  if (skillId === "liuyao-divination") return ["liuyao"];
  if (skillId === "meihua-yishu") return ["meihua"];
  if (skillId === "liuren-skill") return ["daliuren"];
  if (skillId === "xiaoliuren-divination") return ["xiaoliuren"];
  if (skillId === "taiyi-skill") return ["taiyi"];
  if (skillId === "dayan-yijing" || skillId === "lianshan-yi" || skillId === "heluo-lishu") return ["yijing"];
  if (skillId === "jinkoujue") return ["daliuren"];
  if (skillId === "xuankong-feixing" || skillId === "zeri-huangli") return ["qimen", "yijing"];
  if (skillId === "lingqijing") return ["yijing"];
  if (skillId === "xiuyao-hehun") return ["qizheng"];
  if (["lenormand", "runes", "geomancy"].includes(skillId)) return ["tarot"];
  if (["numerology", "mayan-tzolkin", "human-design"].includes(skillId)) return ["western"];
  if (skillId.startsWith("vedic")) return ["vedic"];
  if (skillId === "cross-system") return ["bazi", "ziwei", "qizheng", "western", "vedic", "qimen", "liuyao"];
  return ["yijing"];
}

export async function searchClassics(skillId: string, terms: string[], topK = 6): Promise<ClassicEntry[]> {
  const db = await loadClassicsDb();
  const cats = new Set(mapSkillToClassicCategories(skillId));
  const pool = db.filter((c) => cats.has(c.category));
  const target = pool.length > 0 ? pool : db;
  const cleanTerms = terms.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 1);

  if (cleanTerms.length === 0) return target.slice(0, topK);

  const scored = target.map((entry) => {
    let score = 0;
    const hay = `${entry.book} ${entry.chapter} ${entry.original_text} ${entry.explanation}`.toLowerCase();
    for (const term of cleanTerms) {
      if (entry.keywords.some((k) => k.toLowerCase().includes(term) || term.includes(k.toLowerCase()))) score += 5;
      if (hay.includes(term)) score += 2;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const hits = scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.entry);
  return hits.length > 0 ? hits : target.slice(0, Math.min(3, topK));
}

/** Prefer Chinese-rich skill quotes so copied prompts stay cleanly in Chinese. */
function chineseRatio(text: string): number {
  const zh = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  return text.length > 0 ? zh / text.length : 0;
}

export async function searchKnowledge(
  skillId: string,
  terms: string[],
  topK = 5
): Promise<KnowledgeEntry[]> {
  const index = await loadKnowledgeIndex();
  const cleanTerms = terms.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 2);
  const pool = index.filter((e) => e.skill_id === skillId);
  const targetPool = pool.length > 0 ? pool : index;

  // Prefer entries that actually have Chinese prose
  const zhPool = targetPool.filter((e) => chineseRatio(e.content) >= 0.18);
  const activePool = zhPool.length > 0 ? zhPool : targetPool;

  if (cleanTerms.length === 0) return activePool.slice(0, topK);

  const scored = activePool.map((entry) => {
    let score = 0;
    const titleLow = entry.section_title.toLowerCase();
    const contentLow = entry.content.toLowerCase();
    const fileLow = entry.source_file.toLowerCase();
    for (const term of cleanTerms) {
      if (titleLow.includes(term)) score += 6;
      if (fileLow.includes(term)) score += 3;
      if (entry.keywords.some((k) => k.includes(term) || term.includes(k))) score += 4;
      if (contentLow.includes(term)) score += 2;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const hits = scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.entry);
  return hits.length > 0 ? hits : activePool.slice(0, Math.min(3, topK));
}

export async function searchDualCitations(
  skillId: string,
  terms: string[]
): Promise<DualCitationResult> {
  const [classics, skillQuotes] = await Promise.all([
    searchClassics(skillId, terms, 6),
    searchKnowledge(skillId, terms, 5),
  ]);
  return { classics, skillQuotes };
}

export async function lookupCitation(
  citationRaw: string,
  fallbackSkillId = "bazi-ziwei"
): Promise<DualCitationResult> {
  const cleaned = citationRaw
    .replace(/^\[?(?:古籍|知识库|出处)[:：]?\s*/i, "")
    .replace(/\]$/, "")
    .trim();
  const terms = cleaned.split(/[§/·\s]+/).map((s) => s.trim()).filter(Boolean);
  return searchDualCitations(fallbackSkillId, terms.length > 0 ? terms : [cleaned]);
}

export function extractChartTerms(skillId: string, ctx: Record<string, unknown>): string[] {
  const terms: string[] = [];
  const anyCtx = ctx as any;

  if (anyCtx?.bazi) {
    const p = anyCtx.bazi.pillars || {};
    ["year", "month", "day", "hour"].forEach((k) => {
      if (p[k]?.shi_shen_gan) terms.push(p[k].shi_shen_gan);
      if (p[k]?.gan_zhi) terms.push(p[k].gan_zhi);
    });
    if (Array.isArray(anyCtx.bazi.relations)) terms.push(...anyCtx.bazi.relations.slice(0, 4));
  }
  if (anyCtx?.ziwei) {
    if (anyCtx.ziwei.five_elements_class) terms.push(anyCtx.ziwei.five_elements_class);
    (anyCtx.ziwei.birth_mutagens || []).forEach((m: any) => {
      if (m.star) terms.push(m.star);
      if (m.mutagen) terms.push(m.mutagen);
    });
  }
  if (anyCtx?.original_hexagram) terms.push(anyCtx.original_hexagram);
  if (anyCtx?.changed_hexagram) terms.push(anyCtx.changed_hexagram);
  if (anyCtx?.original) terms.push(anyCtx.original);
  if (anyCtx?.dun) terms.push(anyCtx.dun);
  if (anyCtx?.final?.name) terms.push(anyCtx.final.name);
  if (Array.isArray(anyCtx?.cards)) {
    anyCtx.cards.slice(0, 5).forEach((c: any) => {
      if (c.name_zh) terms.push(c.name_zh);
      if (c.card) terms.push(c.card);
    });
  }
  if (anyCtx?.chart_a?.lagna_ascendant?.sign) terms.push(anyCtx.chart_a.lagna_ascendant.sign);
  if (anyCtx?.chart_a?.planets?.moon?.nakshatra) terms.push(anyCtx.chart_a.planets.moon.nakshatra);
  if (anyCtx?.hex_name) terms.push(anyCtx.hex_name);
  if (anyCtx?.pre_hex?.name) terms.push(anyCtx.pre_hex.name);
  if (anyCtx?.pattern) terms.push(anyCtx.pattern);
  if (anyCtx?.relation?.type) terms.push(anyCtx.relation.type);
  if (anyCtx?.kin_title) terms.push(anyCtx.kin_title);
  if (anyCtx?.energy_type) terms.push(anyCtx.energy_type);

  if (terms.length === 0) terms.push(skillId);
  return Array.from(new Set(terms)).slice(0, 12);
}
