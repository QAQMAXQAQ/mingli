import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  extractChartTerms,
  loadClassicsDb,
  loadFullBookCatalog,
  mapSkillToBookIds,
  normalizeForClassicMatch,
  searchDualCitations,
  searchFullBooks,
} from "../../src/services/knowledgeIndex.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor.ts";
import { createInitialCrossSystemCalcInputs } from "../../src/services/crossSystemInputValidator.ts";
import {
  buildDeterministicChartForSkill,
  FIXED_ANON_PROFILE,
  FIXED_DATE,
} from "../helpers/deterministicFixtures.ts";

const ROOT = process.cwd();
const BOOKS_DIR = path.join(ROOT, "public/books");

interface FullBookFile {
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
  provenance_tier?: string;
  completeness?: "complete" | "partial" | "missing";
  expected_volumes?: string;
  included_volumes?: string;
  missing_volumes?: string[];
  verified_at?: string;
  caveat?: string;
  chapters: Array<{
    title: string;
    content: string;
    source_url?: string;
    source_page?: string;
    revid?: number | null;
  }>;
}

function loadBookFile(id: string): FullBookFile {
  return JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, `${id}.json`), "utf8")) as FullBookFile;
}

test("V5-S6-B-REG-01: All 22 catalog entries (21 readable public-domain classics + 1 honest missing record) pass integrity, cleanliness, and verifiable provenance checks", () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, "catalog.json"), "utf8")) as FullBookFile[];
  assert.equal(catalog.length, 22, "Catalog should contain 21 readable classics + 1 honest missing heluolishu entry");

  const readable = catalog.filter((b) => b.completeness !== "missing");
  const missing = catalog.filter((b) => b.completeness === "missing");
  assert.equal(readable.length, 21, "Exactly 21 readable public-domain books expected");
  assert.equal(missing.length, 1, "Exactly 1 honest missing record (heluolishu) expected");
  assert.equal(missing[0].id, "heluolishu");

  const wikiNoiseRe = /__TOC__|__NOTOC__|\{\{header|\{\{SKchar|-\{[^}]*zh-[a-z]+:|'''|alt=|錄入者言|原劍增訂說明/i;

  for (const meta of catalog) {
    const filePath = path.join(BOOKS_DIR, `${meta.id}.json`);
    assert.ok(fs.existsSync(filePath), `Book file missing: ${meta.id}.json`);
    const book = loadBookFile(meta.id);

    assert.equal(book.id, meta.id);
    assert.equal(book.chapter_count, meta.chapter_count, `${meta.id} catalog chapter_count mismatch`);
    assert.equal(book.total_chars, meta.total_chars, `${meta.id} catalog total_chars mismatch`);
    assert.equal(book.chapters.length, book.chapter_count, `${meta.id} actual chapters.length mismatch`);

    const sumChars = book.chapters.reduce((acc, c) => acc + c.content.length, 0);
    assert.equal(sumChars, book.total_chars, `${meta.id} total_chars must equal exact sum of chapter lengths`);
    assert.ok(book.edition && book.edition.length > 0, `${meta.id} must declare edition`);
    assert.ok(book.verified_at && /^\d{4}-\d{2}-\d{2}$/.test(book.verified_at), `${meta.id} must have verified_at`);

    if (book.completeness === "missing") {
      assert.equal(book.chapters.length, 0, `${meta.id} missing book must have 0 chapters (no placeholder padding)`);
      assert.equal(book.total_chars, 0, `${meta.id} missing book must have 0 chars`);
      assert.ok(
        Array.isArray(book.missing_volumes) && book.missing_volumes.length > 0,
        `${meta.id} missing book must list missing_volumes`
      );
      continue;
    }

    assert.ok(book.chapters.length > 0, `${meta.id} readable book must have >= 1 chapter`);
    assert.ok(
      typeof book.source_url === "string" && book.source_url.startsWith("https://zh.wikisource.org/wiki/"),
      `${meta.id} must carry verifiable zh.wikisource.org URL`
    );
    assert.ok(
      typeof book.source_revid === "number" && Number.isInteger(book.source_revid) && book.source_revid > 0,
      `${meta.id} must carry positive integer source_revid`
    );
    if (book.completeness === "partial") {
      assert.ok(
        (Array.isArray(book.missing_volumes) && book.missing_volumes.length > 0) || Boolean(book.caveat),
        `${meta.id} partial book must explicitly declare missing_volumes or caveat`
      );
    }

    for (let i = 0; i < book.chapters.length; i += 1) {
      const ch = book.chapters[i];
      assert.ok(ch.title.trim().length > 0, `${meta.id} chapter ${i} empty title`);
      assert.ok(ch.content.trim().length >= 30, `${meta.id} chapter ${i} (${ch.title}) unexpectedly short/empty`);
      assert.equal(
        wikiNoiseRe.test(ch.content),
        false,
        `${meta.id} chapter ${i} (${ch.title}) leaked wiki markup or volunteer note`
      );
      assert.ok(
        typeof ch.source_url === "string" && ch.source_url.startsWith("https://zh.wikisource.org/wiki/"),
        `${meta.id} chapter ${i} missing verifiable chapter source_url`
      );
      assert.ok(
        typeof ch.revid === "number" && Number.isInteger(ch.revid) && ch.revid > 0,
        `${meta.id} chapter ${i} missing positive integer revid`
      );
    }
  }
});

test("V5-S6-B-REG-02: Targeted restorations verified — Sanmingtonghui 12 vols, Yuanhaiziping 8 parts, Ditiansui 42 verses, Zhouyi 64 King Wen, Zengshanbuyi Vols 1-4, Xiejibianfang/Zangshu recategorized, Huangjijingshi separated from Heluolishu", () => {
  // 1. 三命通会: SKQS 提要 + 卷一..卷十二 strict order (13 chapters)
  const smth = loadBookFile("sanmingtonghui");
  assert.equal(smth.completeness, "complete");
  assert.equal(smth.chapter_count, 13);
  assert.ok(smth.total_chars > 450000, `Expected >450k chars in full 12-vol SKQS Sanmingtonghui, got ${smth.total_chars}`);
  assert.match(smth.chapters[0].title, /提要/);
  const expectedVolNums = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
  for (let i = 0; i < 12; i += 1) {
    assert.ok(
      smth.chapters[i + 1].title.includes(`卷${expectedVolNums[i]}`) ||
        smth.chapters[i + 1].title.includes(`卷0${i + 1}`) ||
        smth.chapters[i + 1].title.includes(`卷${i + 1}`),
      `Sanmingtonghui chapter ${i + 1} out of order: ${smth.chapters[i + 1].title}`
    );
  }

  // 2. 渊海子平: 8 structured parts, authentic text, honest partial/No-source disclosure
  const yhzp = loadBookFile("yuanhaiziping");
  assert.equal(yhzp.completeness, "partial");
  assert.equal(yhzp.provenance_tier, "public_domain_unverified_edition");
  assert.equal(yhzp.chapter_count, 8);
  assert.ok(yhzp.total_chars > 60000);
  assert.ok(yhzp.caveat && /No source|五卷/.test(yhzp.caveat), "Yuanhaiziping must disclose No source / non-5-juan caveat");

  // 3. 滴天髓: all 42 core poem lines recovered + authentic titles
  const dts = loadBookFile("ditiansui");
  assert.equal(dts.chapter_count, 42);
  assert.match(dts.chapters[0].title, /通天/);
  assert.match(dts.chapters[41].title, /貞元|贞元/);
  assert.ok(dts.chapters[0].content.includes("欲識三元萬物宗"), "Ditiansui core verse must be restored");
  assert.ok(
    dts.author.includes("陈之遴") && dts.author.includes("非任铁樵"),
    "Ditiansui edition must honestly identify 清·陈之遴原注本 and distinguish it from 任铁樵阐微本"
  );

  // 4. 周易: all 64 King Wen hexagrams (including restored 頤/革/鼎) + 9 Ten Wings = 73
  const zy = loadBookFile("zhouyi");
  assert.equal(zy.chapter_count, 73);
  assert.match(zy.chapters[0].title, /第一卦.*乾/);
  assert.match(zy.chapters[26].title, /第二十七卦.*頤/);
  assert.match(zy.chapters[48].title, /第四十九卦.*革/);
  assert.match(zy.chapters[49].title, /第五十卦.*鼎/);
  assert.match(zy.chapters[63].title, /第六十四卦.*未濟/);

  // 5. 增删卜易: 序 first, 八卦章第一 restored, Vols 2-4 present (>130k), zero volunteer notes
  const zsby = loadBookFile("zengshanbuyi");
  assert.equal(zsby.chapter_count, 36);
  assert.ok(zsby.total_chars > 130000);
  assert.match(zsby.chapters[0].title, /序/);
  assert.ok(zsby.chapters.some((c) => /八卦章第一/.test(c.title)));
  assert.ok(zsby.chapters.some((c) => /卷二/.test(c.title)));
  assert.ok(zsby.chapters.some((c) => /卷四/.test(c.title)));

  // 6. 协纪辨方书 -> zeri, 37 chapters; 葬书 -> fengshui; 冰鉴 -> deduped 8 chapters
  const xjbf = loadBookFile("xiejibianfang");
  assert.equal(xjbf.category, "zeri");
  assert.equal(xjbf.chapter_count, 37);
  assert.ok(xjbf.total_chars > 250000);

  const zs = loadBookFile("zangshu");
  assert.equal(zs.category, "fengshui");
  assert.equal(zs.chapter_count, 4);

  const bj = loadBookFile("bingjian");
  assert.equal(bj.chapter_count, 8);
  assert.ok(bj.total_chars > 3000 && bj.total_chars < 4500, "Bingjian duplicate chapter must be removed");

  // 7. Reordered partial books must strictly ascend & declare missing_volumes
  const zw = loadBookFile("ziweiquanshu");
  assert.equal(zw.completeness, "partial");
  assert.match(zw.chapters[0].title, /卷一/);
  assert.match(zw.chapters[1].title, /卷二/);
  assert.match(zw.chapters[2].title, /卷三/);
  assert.ok(zw.missing_volumes?.some((v) => v.includes("卷四")));

  const mh = loadBookFile("meihuayishu");
  assert.equal(mh.completeness, "partial");
  assert.match(mh.chapters[0].title, /序/);
  assert.match(mh.chapters[1].title, /卷一/);
  assert.match(mh.chapters[3].title, /卷三/);
  assert.ok(mh.missing_volumes?.some((v) => /卷四|卷五/.test(v)));

  const dlr = loadBookFile("daliurenzhinan");
  assert.equal(dlr.completeness, "partial");
  assert.match(dlr.chapters[0].title, /序/);
  assert.match(dlr.chapters[1].title, /卷一/);
  assert.match(dlr.chapters[2].title, /卷二/);
  assert.ok(dlr.missing_volumes?.some((v) => /卷三|卷四/.test(v)));

  const qm = loadBookFile("qimentongzong");
  assert.equal(qm.completeness, "partial");
  assert.ok(!qm.author.includes("明·诸葛武侯"), "Qimentongzong anachronistic author must be fixed");
  assert.ok(qm.missing_volumes?.some((v) => /卷之四|卷四/.test(v)));

  // 8. 皇极经世书 separated cleanly from mislabeled 河洛理数
  const hjjs = loadBookFile("huangjijingshi");
  assert.equal(hjjs.category, "huangji-jingshi");
  assert.equal(hjjs.completeness, "complete");
  assert.equal(hjjs.chapter_count, 28);
  assert.ok(hjjs.total_chars > 470000);
  assert.match(hjjs.chapters[hjjs.chapters.length - 1].title, /卷十四|卷14/);

  const hlls = loadBookFile("heluolishu");
  assert.equal(hlls.completeness, "missing");
  assert.equal(hlls.chapter_count, 0);
  assert.equal(hlls.total_chars, 0);
  assert.equal(hlls.chapters.length, 0);
});

test("V5-S6-B-REG-03: 1-to-1 variant normalization, verbatim excerpts, chart+question precision matching, and zero empty-chart/missing-book fallback", async () => {
  // 1. Strict 1-to-1 length invariance of normalizeForClassicMatch
  const samples = [
    "尅剋隂陰陽嵗歲㑹會徳夘竒厯曆歷㸔葢蓋扵於為爲與無凢玅羣兾夀壽眀䘮喪頼賴逺遠冡録錄説說噐畧淂眞衝沖澤訟遯",
    "《三命通會》論正官七殺正財偏財印綬傷官",
    "第十九卦 · 臨（地澤臨）",
  ];
  for (const s of samples) {
    assert.equal(normalizeForClassicMatch(s).length, s.length, `1-to-1 length invariance broken for: ${s}`);
  }
  assert.equal(normalizeForClassicMatch("隂陽尅制與澤訟遯"), "阴阳克制与泽讼遁");

  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const catalog = await loadFullBookCatalog();
    // Missing heluolishu must NEVER be mapped for any skill
    assert.ok(!mapSkillToBookIds("heluo-lishu", catalog).includes("heluolishu"));
    assert.ok(mapSkillToBookIds("huangji-jingshi", catalog).includes("huangjijingshi"));
    assert.ok(mapSkillToBookIds("xuankong-feixing", catalog).includes("zangshu"));
    assert.ok(mapSkillToBookIds("zeri-huangli", catalog).includes("xiejibianfang"));
    // All 5 Bazi classics must be searchable (no 3-book cap)
    const baziBooks = mapSkillToBookIds("bazi", catalog);
    for (const bid of ["ditiansui", "qiongtongbaojian", "sanmingtonghui", "yuanhaiziping", "shenfengtongkao"]) {
      assert.ok(baziBooks.includes(bid), `Bazi must include ${bid}`);
    }

    // 2. Real Bazi chart + question shift & verbatim verification
    const baziCtx = await buildDeterministicChartForSkill("bazi");
    const baziTerms = extractChartTerms("bazi", baziCtx);
    const careerEx = await searchFullBooks("bazi", baziTerms, 5, {
      strict: true,
      question: "我想了解事业仕途与晋升发展",
      contextJson: baziCtx,
    });
    const marriageEx = await searchFullBooks("bazi", baziTerms, 5, {
      strict: true,
      question: "我想了解婚姻感情与夫妻关系",
      contextJson: baziCtx,
    });
    assert.ok(careerEx.length >= 3, "Bazi career query must hit full-book excerpts");
    assert.ok(marriageEx.length >= 3, "Bazi marriage query must hit full-book excerpts");
    assert.notDeepEqual(
      careerEx.map((e) => `${e.bookId}:${e.chapterTitle}`),
      marriageEx.map((e) => `${e.bookId}:${e.chapterTitle}`),
      "Changing user question (career vs marriage) on same Bazi chart should re-rank matched chapters"
    );

    // Every returned excerpt must exist VERBATIM in its source chapter (original chars untouched!)
    for (const ex of [...careerEx, ...marriageEx]) {
      assert.ok(ex.sourceUrl && ex.sourceUrl.startsWith("https://zh.wikisource.org/wiki/"));
      assert.ok(ex.matchReason && ex.matchReason.includes("盘面要素"));
      const book = loadBookFile(ex.bookId);
      const ch = book.chapters.find((c) => c.title === ex.chapterTitle);
      assert.ok(ch, `Chapter not found: ${ex.bookId} / ${ex.chapterTitle}`);
      const cleanChapter = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
      const coreExcerpt = ex.excerpt.replace(/^…/, "").replace(/…$/, "");
      assert.ok(
        cleanChapter.includes(coreExcerpt),
        `Excerpt must be 100% verbatim slice of original text in ${ex.bookId}:${ex.chapterTitle}`
      );
    }

    // 3. Exact hexagram / code hits for Dayan-Yijing, Lingqijing, and Huangji-Jingshi
    const dayanCtx = await buildDeterministicChartForSkill("dayan-yijing");
    const dayanEx = await searchFullBooks("dayan-yijing", extractChartTerms("dayan-yijing", dayanCtx), 3, {
      strict: true,
      contextJson: dayanCtx,
    });
    assert.ok(dayanEx.some((e) => e.bookId === "zhouyi" && e.chapterTitle.includes("臨")), "Dayan 地泽临 must hit 周易 第十九卦·臨");

    const lqCtx = await buildDeterministicChartForSkill("lingqijing");
    const lqEx = await searchFullBooks("lingqijing", extractChartTerms("lingqijing", lqCtx), 3, {
      strict: true,
      contextJson: lqCtx,
    });
    assert.ok(lqEx.some((e) => e.bookId === "lingqijing" && e.excerpt.includes("【二上三中一下】")), "Lingqijing must hit exact 【二上三中一下】 hexagram");

    const hjCtx = await buildDeterministicChartForSkill("huangji-jingshi");
    const hjEx = await searchFullBooks("huangji-jingshi", extractChartTerms("huangji-jingshi", hjCtx), 3, {
      strict: true,
      contextJson: hjCtx,
    });
    assert.ok(hjEx.length > 0 && hjEx.every((e) => e.bookId === "huangjijingshi"), "Huangji-Jingshi must hit huangjijingshi full book");

    // 4. Empty chart & non-existent term MUST return ZERO excerpts and ZERO classics (zero fallback!)
    for (const sid of ["bazi", "ziwei", "liuyao-divination", "qimen-forecast", "xuankong-feixing", "zeri-huangli", "heluo-lishu", "huangji-jingshi"]) {
      const emptyTerms = extractChartTerms(sid, {});
      assert.deepEqual(emptyTerms, [], `Empty chart for ${sid} must extract 0 terms`);
      const emptyDual = await searchDualCitations(sid, emptyTerms, {
        strict: true,
        question: "请看看事业财运和婚姻",
        contextJson: {},
      });
      assert.equal(emptyDual.fullBookExcerpts.length, 0, `Empty chart ${sid} must return 0 fullBookExcerpts`);
      assert.equal(emptyDual.classics.length, 0, `Empty chart ${sid} must return 0 classics`);

      const bogusDual = await searchDualCitations(sid, ["不存在的企鹅坐标词条XYZ"], {
        strict: true,
        question: "事业财运",
        contextJson: {},
      });
      assert.equal(bogusDual.fullBookExcerpts.length, 0, `Bogus term ${sid} must return 0 fullBookExcerpts`);
      assert.equal(bogusDual.classics.length, 0, `Bogus term ${sid} must return 0 classics`);
    }
  } finally {
    env.reset();
  }
});

test("V5-S6-B-REG-04: Cross-system chart_terms isolation & strict verbatim-vs-compiled separation (Western/Vedic/Tarot never mislabeled as ancient originals)", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Verify classics_db provenance classification
    const db = await loadClassicsDb();
    for (const cat of ["western", "vedic", "tarot", "lenormand", "runes", "geomancy", "numerology", "mayan", "humandesign"]) {
      const items = db.filter((e) => e.category === cat);
      for (const item of items) {
        assert.equal(
          item.provenance_tier,
          "compiled_reference_digest",
          `${cat} entry ${item.id} (${item.book}) must be classified as compiled_reference_digest, not verbatim ancient original`
        );
      }
    }

    // 2. Western & Vedic prompts must NEVER emit 【参考古籍原典精解】
    for (const sid of ["western-astro", "vedic-core", "vedic-prashna", "tarot"]) {
      const ctx = await buildDeterministicChartForSkill(sid);
      const built = await buildUnifiedPrompt({
        skillId: sid,
        skillName: sid,
        question: "请分析核心结构与当前重点",
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: FIXED_DATE,
      });
      assert.equal(
        built.fullStandalonePrompt.includes("【参考古籍原典精解】"),
        false,
        `${sid} must NEVER present compiled summaries under 【参考古籍原典精解】`
      );
      assert.equal(built.fullBookExcerpts.length, 0, `${sid} must not pull Chinese full-text books`);
    }

    // 3. Cross-system (bazi + liuyao-divination) populates chart_terms & isolates per-system citations
    const exec = await executeCrossSystemOffline({
      selectedIds: ["bazi", "liuyao-divination"],
      question: "我最近想换工作，下周面试机会大吗？",
      profileA: FIXED_ANON_PROFILE,
      partnerProfile: null,
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: FIXED_DATE,
      nowTimeOverride: "10:30",
      castTimezoneOverride: FIXED_ANON_PROFILE.timezone,
      seedOverride: 20261228,
      calcInputs: createInitialCrossSystemCalcInputs(2026, {
        name: FIXED_ANON_PROFILE.city,
        latitude: FIXED_ANON_PROFILE.latitude,
        longitude: FIXED_ANON_PROFILE.longitude,
        timezone: FIXED_ANON_PROFILE.timezone,
      }),
    });
    const cards = exec.evidenceCards;
    assert.equal(cards.length, 2);
    for (const c of cards) {
      assert.ok(Array.isArray(c.chart_terms) && c.chart_terms.length > 0, `Cross-system card ${c.system_id} must populate chart_terms`);
    }
    const crossBuilt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参",
      question: "我最近想换工作，下周面试机会大吗？",
      contextJson: exec.ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    // Per-system citations must contain Bazi classics & Liuyao classics, and NEVER leak Ziwei or Qimen or missing heluolishu
    assert.ok(!crossBuilt.fullStandalonePrompt.includes("《紫微斗数全书》"), "Cross-system bazi+liuyao must not leak Ziwei classics");
    assert.ok(!crossBuilt.fullStandalonePrompt.includes("《奇门遁甲统宗》"), "Cross-system bazi+liuyao must not leak Qimen classics");
    assert.ok(!crossBuilt.fullBookExcerpts.some((e) => e.bookId === "heluolishu"), "Missing heluolishu must never appear in cross-system excerpts");
  } finally {
    env.reset();
  }
});
