import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import {
  extractChartTerms,
  getFullBookPromptHeading,
  getFullBookProvenanceInfo,
  normalizeForClassicMatch,
  resolveChartGender,
  searchDualCitations,
  searchFullBooks,
  type FullBookExcerpt,
} from "../../src/services/knowledgeIndex.ts";
import { buildOneClickSummaryCopy, buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { executeCrossSystemOffline } from "../../src/services/crossSystemExecutor.ts";
import { createInitialCrossSystemCalcInputs } from "../../src/services/crossSystemInputValidator.ts";
import {
  buildDeterministicChartForSkill,
  FIXED_ANON_PROFILE,
  FIXED_DATE,
  runDeterministic174Matrix,
} from "../helpers/deterministicFixtures.ts";

const ROOT = process.cwd();
const BOOKS_DIR = path.join(ROOT, "public/books");

function assertExcerptsStrictlyVerifiable(
  excerpts: FullBookExcerpt[],
  label: string,
  forbiddenRe?: RegExp
) {
  assert.ok(excerpts.length > 0, `${label}: expected >= 1 excerpt`);
  for (const ex of excerpts) {
    const normEx = normalizeForClassicMatch(ex.excerpt);
    const normTerm = normalizeForClassicMatch(ex.matchedTerm);
    assert.ok(
      normEx.includes(normTerm),
      `${label} [${ex.bookId}:${ex.chapterTitle}]: matchedTerm「${ex.matchedTerm}」must appear inside excerpt「${ex.excerpt}」`
    );

    const qMatch = ex.matchReason?.match(/所问主题「([^」]+)」/);
    if (qMatch) {
      const qTerm = qMatch[1];
      assert.ok(
        normEx.includes(normalizeForClassicMatch(qTerm)),
        `${label} [${ex.bookId}:${ex.chapterTitle}]: claimed question term「${qTerm}」in matchReason MUST appear inside excerpt「${ex.excerpt}」`
      );
    }

    if (forbiddenRe) {
      assert.equal(
        forbiddenRe.test(normalizeForClassicMatch(`${ex.chapterTitle} ${ex.excerpt} ${ex.matchReason || ""}`)),
        false,
        `${label} [${ex.bookId}:${ex.chapterTitle}]: leaked forbidden gender/condition term`
      );
    }

    // Verbatim source-file check (allowing whitespace collapse only)
    const bookData = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, `${ex.bookId}.json`), "utf8")) as {
      chapters: Array<{ title: string; content: string }>;
    };
    const ch = bookData.chapters.find((c) => c.title === ex.chapterTitle);
    assert.ok(ch, `${label}: missing source chapter ${ex.bookId}:${ex.chapterTitle}`);
    const cleanSource = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
    const core = ex.excerpt.replace(/^…/, "").replace(/…$/, "");
    assert.ok(
      cleanSource.includes(core),
      `${label} [${ex.bookId}:${ex.chapterTitle}]: excerpt core must exist verbatim in source book`
    );
  }
}

test("V5-S6-B1-REG-01: Male 1990-05-12 12:30 Asia/Shanghai (no TST) & second independent chart produce distinct #1 hits across marriage/career/wealth with 100% verbatim in-excerpt verification and strict gender isolation", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Exact user-reported counterexample
    const male1990 = calculateBaziZiweiOffline({
      solar_date: "1990-05-12",
      time_str: "12:30",
      longitude: 120,
      timezone: "Asia/Shanghai",
      gender: "male",
      use_true_solar_time: false,
    }).contextJson;
    assert.equal(resolveChartGender(male1990), "male");

    const maleTerms = extractChartTerms("bazi", male1990);
    const maleForbidden = /女命|坤造|崖泉女命|妇人|论女|克夫|夫星/;

    const mEx = await searchFullBooks("bazi", maleTerms, 5, {
      strict: true,
      question: "我想了解婚姻感情与配偶情况",
      contextJson: male1990,
    });
    const cEx = await searchFullBooks("bazi", maleTerms, 5, {
      strict: true,
      question: "我想了解事业发展与仕途晋升",
      contextJson: male1990,
    });
    const wEx = await searchFullBooks("bazi", maleTerms, 5, {
      strict: true,
      question: "我想了解财运收入与求财机会",
      contextJson: male1990,
    });

    assertExcerptsStrictlyVerifiable(mEx, "male1990/婚姻", maleForbidden);
    assertExcerptsStrictlyVerifiable(cEx, "male1990/事业", maleForbidden);
    assertExcerptsStrictlyVerifiable(wEx, "male1990/财运", maleForbidden);

    // #1 hit excerpts MUST be pairwise distinct across 婚姻 / 事业 / 财运!
    assert.notEqual(mEx[0].excerpt, cEx[0].excerpt, "婚姻 vs 事业 #1 excerpt must differ");
    assert.notEqual(mEx[0].excerpt, wEx[0].excerpt, "婚姻 vs 财运 #1 excerpt must differ");
    assert.notEqual(cEx[0].excerpt, wEx[0].excerpt, "事业 vs 财运 #1 excerpt must differ");

    // #1 matchReasons must reflect topic relevance (not false 女命 or absent 七杀)
    assert.match(mEx[0].matchReason || "", /同段双命中/);
    assert.match(cEx[0].matchReason || "", /同段双命中/);
    assert.match(wEx[0].matchReason || "", /同段双命中/);

    // 2. Female chart contrast (same timestamp, female gender)
    const female1990 = calculateBaziZiweiOffline({
      solar_date: "1990-05-12",
      time_str: "12:30",
      longitude: 120,
      timezone: "Asia/Shanghai",
      gender: "female",
      use_true_solar_time: false,
    }).contextJson;
    assert.equal(resolveChartGender(female1990), "female");
    const fEx = await searchFullBooks("bazi", extractChartTerms("bazi", female1990), 5, {
      strict: true,
      question: "我想了解婚姻感情与夫缘",
      contextJson: female1990,
    });
    assertExcerptsStrictlyVerifiable(fEx, "female1990/婚姻", /男命专|论男命|乾造专|克妻|纳妾/);

    // 3. Second completely different male chart (proves algorithmic generality, zero hardcoding)
    const male1984 = calculateBaziZiweiOffline({
      solar_date: "1984-11-03",
      time_str: "08:15",
      longitude: 116.4,
      timezone: "Asia/Shanghai",
      gender: "male",
      use_true_solar_time: false,
    }).contextJson;
    const m2Terms = extractChartTerms("bazi", male1984);
    const m2Mar = await searchFullBooks("bazi", m2Terms, 5, {
      strict: true,
      question: "看看婚姻伴侣",
      contextJson: male1984,
    });
    const m2Car = await searchFullBooks("bazi", m2Terms, 5, {
      strict: true,
      question: "看看事业官运",
      contextJson: male1984,
    });
    const m2Wea = await searchFullBooks("bazi", m2Terms, 5, {
      strict: true,
      question: "看看财运财富",
      contextJson: male1984,
    });
    assertExcerptsStrictlyVerifiable(m2Mar, "male1984/婚姻", maleForbidden);
    assertExcerptsStrictlyVerifiable(m2Car, "male1984/事业", maleForbidden);
    assertExcerptsStrictlyVerifiable(m2Wea, "male1984/财运", maleForbidden);
    assert.notEqual(m2Mar[0].excerpt, m2Car[0].excerpt, "Second chart: 婚姻 vs 事业 #1 must differ");
    assert.notEqual(m2Mar[0].excerpt, m2Wea[0].excerpt, "Second chart: 婚姻 vs 财运 #1 must differ");
  } finally {
    env.reset();
  }
});

test("V5-S6-B1-REG-02: Dynamic provenance labeling across complete, partial, unverified-edition, and missing books in single-system, cross-system, and summary copy (zero false '全本' labels)", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Classifier contract
    assert.equal(
      getFullBookProvenanceInfo({ completeness: "complete", provenance_tier: "public_domain_verified" }).excerptTag,
      "公版全本原文"
    );
    assert.equal(
      getFullBookProvenanceInfo({ completeness: "partial", provenance_tier: "public_domain_verified" }).excerptTag,
      "公版部分卷目原文·已标缺"
    );
    assert.equal(
      getFullBookProvenanceInfo({ completeness: "partial", provenance_tier: "public_domain_unverified_edition" }).excerptTag,
      "公版汇辑整理本·版本待校"
    );
    assert.equal(
      getFullBookProvenanceInfo({ completeness: "missing", provenance_tier: "missing_public_domain_fulltext" }).shortBadge,
      "公版标缺"
    );

    // 2. Ziwei (uses partial 《紫微斗数全书》 missing Vol 4) MUST NOT claim "参考公版古籍全本原文" or "[公版全本原文]"!
    const ziweiCtx = await buildDeterministicChartForSkill("ziwei");
    const ziweiPrompt = await buildUnifiedPrompt({
      skillId: "ziwei",
      skillName: "紫微斗数",
      question: "请看我的事业格局",
      contextJson: ziweiCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.ok(ziweiPrompt.fullBookExcerpts.length > 0);
    assert.equal(
      ziweiPrompt.fullStandalonePrompt.includes("【参考公版古籍全本原文"),
      false,
      "Partial Ziwei book must NOT be headed as 完整全本"
    );
    assert.equal(
      ziweiPrompt.fullStandalonePrompt.includes("[公版全本原文]"),
      false,
      "Partial Ziwei excerpt must NOT be tagged [公版全本原文]"
    );
    assert.ok(
      ziweiPrompt.fullStandalonePrompt.includes("[公版部分卷目原文·已标缺]"),
      "Partial Ziwei excerpt must be tagged [公版部分卷目原文·已标缺]"
    );
    assert.ok(
      ziweiPrompt.fullStandalonePrompt.includes("【参考公版古籍部分卷目原文（已标缺·可追溯出处）】"),
      "Partial Ziwei heading must honestly disclose 部分卷目（已标缺）"
    );

    // One-click summary copy for Ziwei must also use dynamic heading & tag
    const ziweiSummary = await buildOneClickSummaryCopy({
      skillId: "ziwei",
      skillName: "紫微斗数",
      question: "请看我的事业格局",
      contextJson: ziweiCtx,
      readingMarkdown: "示例解读",
      history: [],
      transitDate: FIXED_DATE,
    });
    assert.ok(ziweiSummary.includes("[公版部分卷目原文·已标缺]"));
    assert.equal(ziweiSummary.includes("【参考公版古籍全本原文】"), false);

    // 3. Bazi prompt mixing verified complete 《三命通会》 & unverified compiled 《渊海子平》
    const baziCtx = await buildDeterministicChartForSkill("bazi");
    const baziPrompt = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字",
      question: "我想了解财运与收入",
      contextJson: baziCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assertExcerptsStrictlyVerifiable(baziPrompt.fullBookExcerpts, "bazi/dynamic-provenance");
    for (const ex of baziPrompt.fullBookExcerpts.slice(0, 3)) {
      if (ex.bookId === "yuanhaiziping") {
        assert.equal(ex.provenanceTag, "公版汇辑整理本·版本待校");
        assert.ok(
          baziPrompt.fullStandalonePrompt.includes("[公版汇辑整理本·版本待校] 《渊海子平"),
          "Yuanhaiziping must be tagged as 公版汇辑整理本·版本待校 in prompt"
        );
      } else if (ex.bookId === "sanmingtonghui") {
        assert.equal(ex.provenanceTag, "公版全本原文");
      }
    }

    // 4. Cross-system (bazi + ziwei) must tag each system's excerpts dynamically without false 全本 labels
    const crossExec = await executeCrossSystemOffline({
      selectedIds: ["bazi", "ziwei"],
      question: "综合评估长期事业发展",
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
    const crossPrompt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参",
      question: "综合评估长期事业发展",
      contextJson: crossExec.ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.ok(
      crossPrompt.fullStandalonePrompt.includes("[公版部分卷目原文·已标缺] 《紫微斗数全书"),
      "Cross-system Ziwei excerpt must be tagged [公版部分卷目原文·已标缺]"
    );
    assert.equal(
      crossPrompt.fullStandalonePrompt.includes("[公版全本原文] 《紫微斗数全书"),
      false,
      "Cross-system must NEVER mislabel partial 紫微斗数全书 as [公版全本原文]"
    );
    assert.equal(
      crossPrompt.fullStandalonePrompt.includes("[公版全本原文] 《渊海子平"),
      false,
      "Cross-system must NEVER mislabel unverified 渊海子平 as [公版全本原文]"
    );

    // Heading helper for mixed set
    assert.equal(
      getFullBookPromptHeading([
        { id: "1", bookId: "sanmingtonghui", bookTitle: "三命通会", author: "", chapterTitle: "", matchedTerm: "", excerpt: "", completeness: "complete", provenanceTier: "public_domain_verified" },
        { id: "2", bookId: "yuanhaiziping", bookTitle: "渊海子平", author: "", chapterTitle: "", matchedTerm: "", excerpt: "", completeness: "partial", provenanceTier: "public_domain_unverified_edition" },
      ]),
      "【参考公版古籍原文与整理本（已逐条标注完整度与版本边界）】"
    );
  } finally {
    env.reset();
  }
});

test("V5-S6-B1-REG-03: Empty charts, unmatched terms, and cross-system (bazi + vedic-prashna) enforce strict zero-fallback and zero-leakage", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    for (const sid of ["bazi", "ziwei", "liuyao-divination", "qimen-forecast", "huangji-jingshi", "heluo-lishu", "western-astro", "vedic-prashna"]) {
      const dual = await searchDualCitations(sid, extractChartTerms(sid, {}), {
        strict: true,
        question: "我想看婚姻事业财运",
        contextJson: {},
      });
      assert.equal(dual.fullBookExcerpts.length, 0, `${sid} empty chart must return 0 fullBookExcerpts`);
      assert.equal(dual.classics.length, 0, `${sid} empty chart must return 0 classics`);
    }

    // Cross-system bazi + liuyao-divination: strict isolation, every excerpt verbatim verified
    const exec = await executeCrossSystemOffline({
      selectedIds: ["bazi", "liuyao-divination"],
      question: "近期跳槽与下周面试机会如何？",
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
    const crossBuilt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参",
      question: "近期跳槽与下周面试机会如何？",
      contextJson: exec.ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assertExcerptsStrictlyVerifiable(crossBuilt.fullBookExcerpts, "cross-system/bazi+liuyao");
    assert.ok(!crossBuilt.fullStandalonePrompt.includes("《紫微斗数全书》"));
    assert.ok(!crossBuilt.fullStandalonePrompt.includes("《河洛理数》"));
  } finally {
    env.reset();
  }
});

test("V5-S6-B1-REG-04: Deferred mingyu 4 baseline records remain 100% frozen vs S6-B and v5_s6_b_report.json records actual HEAD 4c995c4", async () => {
  // 1. Verify S6-B report base_commit corrected to 4c995c4
  const bReport = JSON.parse(
    fs.readFileSync(path.join(ROOT, "tests/baseline/v5_s6_b_report.json"), "utf8")
  ) as { base_commit: string };
  assert.equal(bReport.base_commit, "4c995c4", "v5_s6_b_report.json base_commit must match actual HEAD 4c995c4");

  // 2. Verify all 4 mingyu scenarios in B.1 remain 100% byte-for-byte identical to S6-B frozen outputs
  const expectedMingyuS6B: Record<string, { chartHash: string; systemPromptHash: string; standalonePromptHash: string; fullBookIds: string[]; classicIds: string[] }> = {
    "mingyu::short": {
      chartHash: "d4c17ffc5f652ff88c6a86405714d296853473aa1f3e4eb0083975a4d7dfeb96",
      systemPromptHash: "9fbc767202a31fed688f4d2707d2290fe1120e0b31359ed6fda61d1a43f1e674",
      standalonePromptHash: "5122e2fec6ce63d912a6368529f1b045188a459b7e6a07687749f13ee39e751e",
      classicIds: ["bazi-c-3", "bazi-c-10", "bazi-c-4", "bazi-c-5"],
      fullBookIds: ["ziweiquanshu", "ditiansui", "ditiansui", "ziweiquanshu"],
    },
    "mingyu::general": {
      chartHash: "d4c17ffc5f652ff88c6a86405714d296853473aa1f3e4eb0083975a4d7dfeb96",
      systemPromptHash: "3825721edfe1224522ba9d50e06c62e5fa08cdc8f5498b46f706a0345808522d",
      standalonePromptHash: "fae95b9c4322872ab973a62541ea39342801c76c77276ad9f1ccb02340bd0e63",
      classicIds: ["bazi-c-3", "bazi-c-10", "bazi-c-4", "bazi-c-5"],
      fullBookIds: ["ziweiquanshu", "ditiansui", "ditiansui", "ziweiquanshu"],
    },
    "mingyu::legacy_forced": {
      chartHash: "d4c17ffc5f652ff88c6a86405714d296853473aa1f3e4eb0083975a4d7dfeb96",
      systemPromptHash: "d988e7f69cb2b2b5a71af50076a3fb190bbf5e5f069e03ab3518073f13dbaa90",
      standalonePromptHash: "b5c177ad5f56a6ba6c863f2509b6c4190357bc0ef7b5f16143da3068eb3f1162",
      classicIds: ["bazi-c-3", "bazi-c-10", "bazi-c-5", "bazi-c-4"],
      fullBookIds: ["ziweiquanshu", "ditiansui", "ziweiquanshu", "ditiansui"],
    },
    "mingyu::empty_chart": {
      chartHash: "44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a",
      systemPromptHash: "d6f5a981ce836ef94b474e6adb0a0bc1dbb085cf176eeb5d36dc82c71f00b298",
      standalonePromptHash: "3fb3c2a9eed956edb9dfb43a2481ed6676550afd12a3e7e0346cda6493039950",
      classicIds: [],
      fullBookIds: [],
    },
  };

  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const matrix = await runDeterministic174Matrix();
    const mingyuRecs = matrix.filter((r) => r.skillId === "mingyu");
    assert.equal(mingyuRecs.length, 4);
    for (const rec of mingyuRecs) {
      const exp = expectedMingyuS6B[rec.key];
      assert.ok(exp, `Unexpected mingyu key: ${rec.key}`);
      assert.equal(rec.chartHash, exp.chartHash, `${rec.key} chartHash drifted`);
      assert.equal(rec.systemPromptHash, exp.systemPromptHash, `${rec.key} systemPromptHash drifted vs S6-B`);
      assert.equal(rec.standalonePromptHash, exp.standalonePromptHash, `${rec.key} standalonePromptHash drifted vs S6-B`);
      assert.deepEqual(rec.classicIds, exp.classicIds, `${rec.key} classicIds drifted vs S6-B`);
      assert.deepEqual(rec.fullBookIds, exp.fullBookIds, `${rec.key} fullBookIds drifted vs S6-B`);
    }
  } finally {
    env.reset();
  }
});

test("V5-S6-B1-REG-05: Xiejibianfang is marked partial (partial_kind=missing_tables) with untouched body text, accurate counts, and consistent '卷目齐·缺排表' labels across single-system, cross-system, and summary copy (never '已核验全本' or '缺整卷')", async () => {
  const xieji = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, "xiejibianfang.json"), "utf8")) as {
    completeness: string;
    provenance_tier: string;
    partial_kind?: string;
    missing_volumes?: string[];
    missing_tables?: string[];
    description: string;
    edition: string;
    chapter_count: number;
    total_chars: number;
    chapters: Array<{ title: string; content: string }>;
  };
  const catalog = JSON.parse(fs.readFileSync(path.join(BOOKS_DIR, "catalog.json"), "utf8")) as Array<{
    id: string;
    completeness: string;
    provenance_tier: string;
    partial_kind?: string;
    missing_volumes?: string[];
    missing_tables?: string[];
    description: string;
    edition: string;
  }>;
  const catItem = catalog.find((b) => b.id === "xiejibianfang");
  assert.ok(catItem, "xiejibianfang must exist in catalog.json");

  // 1. Metadata accuracy & zero chapter-content tampering
  for (const obj of [xieji, catItem]) {
    assert.equal(obj.completeness, "partial");
    assert.equal(obj.provenance_tier, "public_domain_partial");
    assert.equal(obj.partial_kind, "missing_tables");
    assert.deepEqual(obj.missing_volumes, [], "Xiejibianfang must NOT falsely claim missing entire volumes");
    assert.ok(
      Array.isArray(obj.missing_tables) && obj.missing_tables.some((t) => /卷20.*卷31/.test(t) && /六十甲子/.test(t)),
      "Xiejibianfang must explicitly disclose missing Vols 20-31 daily 60-jiazi tables"
    );
    assert.equal(/全本/.test(obj.description), false, "Xiejibianfang description must not claim 全本");
    assert.equal(/全本/.test(obj.edition), false, "Xiejibianfang edition must not claim 全本");
  }
  assert.equal(xieji.chapter_count, 37);
  assert.equal(xieji.total_chars, 281635);
  const chaptersSha = crypto.createHash("sha256").update(JSON.stringify(xieji.chapters)).digest("hex");
  assert.equal(
    chaptersSha,
    "606cab38c8fb42202717e90b6e08db8fe1a05ce5f2d64f2e32398dfd30743ffb",
    "Xiejibianfang 37-chapter body text must stay 100% untouched byte-for-byte"
  );

  // 2. Catalog aggregate count audit (22 total: 14 verified_complete, 1 missing_tables, 4 missing_volumes, 2 unverified_edition, 1 missing)
  const tierCounts: Record<string, number> = {};
  for (const b of catalog) {
    const k = getFullBookProvenanceInfo(b as any).tierKey;
    tierCounts[k] = (tierCounts[k] || 0) + 1;
  }
  assert.equal(tierCounts.verified_complete, 14);
  assert.equal(tierCounts.verified_partial_tables, 1);
  assert.equal(tierCounts.verified_partial, 4);
  assert.equal(tierCounts.unverified_edition, 2);
  assert.equal(tierCounts.missing, 1);

  // 3. Downgrade classifier contract
  const info = getFullBookProvenanceInfo(catItem as any);
  assert.equal(info.tierKey, "verified_partial_tables");
  assert.equal(info.shortBadge, "卷目齐·缺排表");
  assert.equal(info.excerptTag, "公版原文·卷目齐缺排表");
  assert.equal(info.detailLabel, "公版原文（卷目齐全·缺排表）");
  assert.equal(/全本/.test(`${info.shortBadge}${info.excerptTag}${info.detailLabel}`), false);
  assert.equal(/部分卷目/.test(`${info.shortBadge}${info.excerptTag}${info.detailLabel}`), false);

  // 4. Single-system zeri-huangli prompt, one-click summary copy, and cross-system (bazi + zeri-huangli) prompt
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const zeriCtx = await buildDeterministicChartForSkill("zeri-huangli");
    const zeriBuilt = await buildUnifiedPrompt({
      skillId: "zeri-huangli",
      skillName: "传统择日与黄历",
      question: "请帮我挑选适合签约开业的日子",
      contextJson: zeriCtx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.ok(zeriBuilt.fullBookExcerpts.some((e) => e.bookId === "xiejibianfang"));
    assert.ok(
      zeriBuilt.fullStandalonePrompt.includes("【参考公版古籍原文（卷目齐全·附表已标缺，可追溯出处）】"),
      "Zeri single prompt heading must indicate 卷目齐全·附表已标缺"
    );
    assert.ok(
      zeriBuilt.fullStandalonePrompt.includes("[公版原文·卷目齐缺排表] 《协纪辨方书"),
      "Zeri single prompt excerpt must carry [公版原文·卷目齐缺排表]"
    );
    assert.equal(zeriBuilt.fullStandalonePrompt.includes("[公版全本原文] 《协纪辨方书"), false);
    assert.equal(zeriBuilt.fullStandalonePrompt.includes("【参考公版古籍全本原文"), false);
    assert.equal(zeriBuilt.fullStandalonePrompt.includes("[公版部分卷目原文·已标缺] 《协纪辨方书"), false);

    const zeriSummary = await buildOneClickSummaryCopy({
      skillId: "zeri-huangli",
      skillName: "传统择日与黄历",
      question: "请帮我挑选适合签约开业的日子",
      contextJson: zeriCtx,
      readingMarkdown: "择日摘要",
      history: [],
      transitDate: FIXED_DATE,
    });
    assert.ok(zeriSummary.includes("【参考公版古籍原文（卷目齐全·附表已标缺，可追溯出处）】"));
    assert.ok(zeriSummary.includes("[公版原文·卷目齐缺排表] 《协纪辨方书"));
    assert.equal(zeriSummary.includes("[公版全本原文] 《协纪辨方书"), false);

    const calcInputs = createInitialCrossSystemCalcInputs(2026, {
      name: FIXED_ANON_PROFILE.city,
      latitude: FIXED_ANON_PROFILE.latitude,
      longitude: FIXED_ANON_PROFILE.longitude,
      timezone: FIXED_ANON_PROFILE.timezone,
    });
    calcInputs.zeri = { eventType: "签约", startDate: FIXED_DATE, endDate: "2027-01-10" };
    const crossExec = await executeCrossSystemOffline({
      selectedIds: ["bazi", "zeri-huangli"],
      question: "我想选一个适合签约的吉日",
      profileA: FIXED_ANON_PROFILE,
      partnerProfile: null,
      crossMode: "independent_then_compare",
      manualOverrideMode: true,
      smartPlan: null,
      todayOverride: FIXED_DATE,
      nowTimeOverride: "10:30",
      castTimezoneOverride: FIXED_ANON_PROFILE.timezone,
      seedOverride: 20261228,
      calcInputs,
    });
    const crossBuilt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参",
      question: "我想选一个适合签约的吉日",
      contextJson: crossExec.ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    assert.ok(
      crossBuilt.fullStandalonePrompt.includes("[公版原文·卷目齐缺排表] 《协纪辨方书"),
      "Cross-system must tag Xiejibianfang as [公版原文·卷目齐缺排表]"
    );
    assert.equal(crossBuilt.fullStandalonePrompt.includes("[公版全本原文] 《协纪辨方书"), false);
    assert.equal(crossBuilt.fullStandalonePrompt.includes("[公版部分卷目原文·已标缺] 《协纪辨方书"), false);
  } finally {
    env.reset();
  }
});
