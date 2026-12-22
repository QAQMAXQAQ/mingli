export interface KnowledgeEntry {
  id: string;
  skill_id: string;
  source_file: string;
  section_title: string;
  keywords: string[];
  summary: string;
  content: string;
}

let cachedIndex: KnowledgeEntry[] | null = null;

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

export async function searchKnowledge(
  skillId: string,
  terms: string[],
  topK = 5
): Promise<KnowledgeEntry[]> {
  const index = await loadKnowledgeIndex();
  const cleanTerms = terms
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2);

  const pool = index.filter((e) => e.skill_id === skillId);
  const targetPool = pool.length > 0 ? pool : index;

  if (cleanTerms.length === 0) {
    return targetPool.slice(0, topK);
  }

  const scored = targetPool.map((entry) => {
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
  return hits.length > 0 ? hits : targetPool.slice(0, Math.min(3, topK));
}

export async function lookupCitation(
  citationRaw: string,
  fallbackSkillId?: string
): Promise<KnowledgeEntry[]> {
  const index = await loadKnowledgeIndex();
  const cleaned = citationRaw.replace(/^\[?出处[:：]?\s*/i, "").replace(/\]$/, "").trim();
  const parts = cleaned.split(/[§/]/).map((s) => s.trim()).filter(Boolean);
  const terms = parts.length > 0 ? parts : [cleaned];

  if (fallbackSkillId) {
    const localHits = await searchKnowledge(fallbackSkillId, terms, 4);
    if (localHits.length > 0) return localHits;
  }

  // Global search fallback
  const lowTerms = terms.map((t) => t.toLowerCase());
  const scored = index
    .map((entry) => {
      let score = 0;
      const hay = `${entry.skill_id} ${entry.source_file} ${entry.section_title} ${entry.content}`.toLowerCase();
      for (const t of lowTerms) {
        if (entry.section_title.toLowerCase().includes(t)) score += 6;
        if (entry.source_file.toLowerCase().includes(t)) score += 5;
        if (hay.includes(t)) score += 2;
      }
      return { entry, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((s) => s.entry);

  return scored;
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
    if (Array.isArray(anyCtx.bazi.relations)) {
      terms.push(...anyCtx.bazi.relations.slice(0, 4));
    }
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

  if (terms.length === 0) terms.push(skillId);
  return Array.from(new Set(terms)).slice(0, 12);
}
