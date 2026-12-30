import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine.ts";
import { castRunesOffline } from "../../src/engines/world/runesEngine.ts";
import { castGeomancyOffline } from "../../src/engines/world/geomancyEngine.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
import { buildKp249Ascendant, lookupKp249 } from "../../src/engines/vedic/kp249Engine.ts";
import {
  extractChartClassicFocuses,
  resolveClassicForChartLookup,
  resolveClassicForFocus,
} from "../../src/services/chartClassicLinker.ts";
import {
  buildOneClickSummaryCopy,
  buildUnifiedPrompt,
  formatChartDataChinese,
} from "../../src/services/promptBuilder.ts";
import {
  getFullBookPromptHeading,
  getFullBookProvenanceInfo,
  type ClassicEntry,
  type FullBookExcerpt,
} from "../../src/services/knowledgeIndex.ts";

const ROOT = process.cwd();

interface RawClassicRow {
  id: string;
  category: string;
  book: string;
  chapter: string;
  original_text: string;
  explanation: string;
}

function verifyEveryFullBookExcerptVerbatim(excerpts: FullBookExcerpt[], allowedBookIds: Set<string>, label: string) {
  for (const ex of excerpts) {
    assert.ok(
      allowedBookIds.has(ex.bookId),
      `[${label}] Disallowed bookId=${ex.bookId} (allowed: ${Array.from(allowedBookIds).join(",")})`
    );
    const bookPath = path.join(ROOT, "public/books", `${ex.bookId}.json`);
    assert.ok(fs.existsSync(bookPath), `[${label}] Missing book file ${bookPath}`);
    const bookJson = JSON.parse(fs.readFileSync(bookPath, "utf8")) as {
      title: string;
      chapters: Array<{ title: string; content: string }>;
    };
    assert.equal(bookJson.title, ex.bookTitle, `[${label}] Book title mismatch`);
    const ch = bookJson.chapters.find((c) => c.title === ex.chapterTitle);
    assert.ok(ch, `[${label}] Chapter "${ex.chapterTitle}" not found in ${ex.bookTitle}`);
    const cleanSource = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
    const core = ex.excerpt.replace(/^…/, "").replace(/…$/, "");
    assert.ok(
      cleanSource.includes(core),
      `[${label}] Excerpt not found verbatim in ${ex.bookTitle}·${ex.chapterTitle}: ${core}`
    );
  }
}

function verifyEveryClassicEntryVerbatim(
  entries: ClassicEntry[],
  rawDbById: Map<string, RawClassicRow>,
  expectedCategory: string,
  expectedTier: "verified_primary_original" | "compiled_reference_digest",
  label: string
) {
  for (const cl of entries) {
    assert.equal(cl.category, expectedCategory, `[${label}] Cross-category leak: ${cl.id} (${cl.category})`);
    assert.equal(
      cl.provenance_tier,
      expectedTier,
      `[${label}] Entry ${cl.id} (${cl.book}) expected provenance_tier=${expectedTier}, got ${cl.provenance_tier}`
    );
    const raw = rawDbById.get(cl.id);
    assert.ok(raw, `[${label}] Entry ${cl.id} missing from classics_db.json`);
    assert.equal(cl.original_text, raw.original_text, `[${label}] Entry ${cl.id} text tampered`);
    assert.equal(cl.explanation, raw.explanation, `[${label}] Entry ${cl.id} explanation tampered`);
  }
}

test("V5-P1.3-REG-01: Line-by-line provenance assertion across 15 dedicated samples (Qimen/Tarot/Lenormand/Runes/Geomancy x 3)", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const rawDb = JSON.parse(
      fs.readFileSync(path.join(ROOT, "public/classics/classics_db.json"), "utf8")
    ) as RawClassicRow[];
    const rawDbById = new Map(rawDb.map((r) => [r.id, r]));

    // =========================================================================
    // 1. 奇门遁甲 (3 fixed samples) — has REAL verbatim public-domain full books
    //    (yanbodiaosou / qimentongzong) + compiled classics_db digests (qimen-c-*)
    // =========================================================================
    const qimenConfigs = [
      { id: "qimen-1", timestamp: "2026-12-28T09:15:00", seed: 1101, question: "下周合作谈判主客走势如何？" },
      { id: "qimen-2", timestamp: "2026-06-22T15:40:00", seed: 2202, question: "本次竞标方案推进阻力在哪里？" },
      { id: "qimen-3", timestamp: "2026-03-21T11:20:00", seed: 3303, question: "短期签约时机是否成熟？" },
    ];
    const qimenChartSigs = new Set<string>();
    const qimenAllowedBooks = new Set(["yanbodiaosou", "qimentongzong"]);

    for (const cfg of qimenConfigs) {
      const cast = castDivinationOffline({
        skill_id: "qimen-forecast",
        question: cfg.question,
        timestamp: cfg.timestamp,
        seed: cfg.seed,
      });
      const ctx = cast.contextJson as any;
      assert.equal(ctx.palaces.length, 8);
      qimenChartSigs.add(`${ctx.dun}|${ctx.palaces.map((p: any) => `${p.men}:${p.xing}:${p.shen}`).join(",")}`);

      const formatted = formatChartDataChinese("qimen-forecast", ctx);
      assert.ok(formatted.includes(ctx.dun), `[${cfg.id}] formatted chart missing real dun`);
      for (const p of ctx.palaces) {
        assert.ok(formatted.includes(p.men) && formatted.includes(p.xing) && formatted.includes(p.shen));
      }

      const focuses = extractChartClassicFocuses("qimen-forecast", ctx);
      assert.ok(focuses.length >= 2, `[${cfg.id}] must extract >= 2 real chart focuses`);
      for (const f of focuses) {
        assert.ok(f.chartBasisFields && f.chartBasisFields.length >= 1, `[${cfg.id}] focus ${f.id} missing chartBasisFields`);
      }

      const focusRes = await resolveClassicForFocus("qimen-forecast", focuses[0], ctx, cfg.question);
      verifyEveryFullBookExcerptVerbatim(focusRes.fullBookExcerpts, qimenAllowedBooks, `${cfg.id}:focus`);
      verifyEveryClassicEntryVerbatim(focusRes.classics, rawDbById, "qimen", "compiled_reference_digest", `${cfg.id}:focus`);

      const built = await buildUnifiedPrompt({
        skillId: "qimen-forecast",
        skillName: "奇门遁甲（时家奇门）",
        question: cfg.question,
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.ok(built.fullBookExcerpts.length >= 1, `[${cfg.id}] Qimen must hit verbatim full books`);
      verifyEveryFullBookExcerptVerbatim(built.fullBookExcerpts, qimenAllowedBooks, `${cfg.id}:prompt`);
      verifyEveryClassicEntryVerbatim(built.classics, rawDbById, "qimen", "compiled_reference_digest", `${cfg.id}:prompt`);

      // Strict original vs compiled separation & dynamic completeness/edition labeling in prompt & one-click summary
      const expectedHeading = getFullBookPromptHeading(built.fullBookExcerpts.slice(0, 3));
      assert.ok(built.fullStandalonePrompt.includes(expectedHeading));
      for (const ex of built.fullBookExcerpts.slice(0, 3)) {
        const tag = ex.provenanceTag || getFullBookProvenanceInfo(ex).excerptTag;
        assert.ok(
          built.fullStandalonePrompt.includes(`[${tag}] 《${ex.bookTitle}`),
          `[${cfg.id}] Excerpt ${ex.bookId} must carry dynamic provenance tag [${tag}]`
        );
      }
      assert.ok(built.fullStandalonePrompt.includes("【参考体系整理词条与释义（非原书逐字原文，严禁当作古籍原典引文）】"));
      assert.ok(!built.fullStandalonePrompt.includes("【参考古籍原典精解】"), `[${cfg.id}] compiled Qimen digests must NOT be labeled 古籍原典精解`);

      const summaryCopy = await buildOneClickSummaryCopy({
        skillId: "qimen-forecast",
        skillName: "奇门遁甲（时家奇门）",
        question: cfg.question,
        contextJson: ctx,
        readingMarkdown: "测试摘要",
        history: [],
        transitDate: "2026-12-28",
      });
      assert.ok(summaryCopy.includes(expectedHeading));
      assert.ok(summaryCopy.includes("【参考体系整理词条与释义（非原书逐字原文，不作古籍引文）】"));
      assert.ok(!summaryCopy.includes("【参考古籍原典】"));
    }
    assert.equal(qimenChartSigs.size, 3, "3 Qimen samples must be distinct charts");

    // =========================================================================
    // 2. 塔罗牌阵 (3 fixed samples) — ZERO local verbatim primary books;
    //    ONLY compiled reference digests, strictly separated & non-fabricated
    // =========================================================================
    const tarotConfigs = [
      { id: "tarot-1", seed: 4101, spread: "three", question: "这周面试沟通怎么调整状态？" },
      { id: "tarot-2", seed: 4202, spread: "three", question: "这段关系当下的卡点是什么？" },
      { id: "tarot-3", seed: 4303, spread: "diamond", question: "近期项目转折该做什么准备？" },
    ];
    const tarotSigs = new Set<string>();

    for (const cfg of tarotConfigs) {
      const drawn = await drawTarotOffline(cfg.spread, "莱德·韦特（1909 公版）", {
        seed: cfg.seed,
        timestamp: "2026-12-28T10:30:00",
      });
      const ctx = {
        deck_name: "莱德·韦特（1909 公版）",
        spread: drawn.spread_name,
        seed: drawn.seed,
        cards: drawn.cards,
      };
      tarotSigs.add(drawn.cards.map((c) => `${c.id}:${c.orientation}`).join(","));

      const formatted = formatChartDataChinese("tarot", ctx);
      for (const c of drawn.cards) {
        assert.ok(formatted.includes(c.name_zh) && formatted.includes(c.orientation), `[${cfg.id}] missing drawn card ${c.name_zh}`);
      }

      const focuses = extractChartClassicFocuses("tarot", ctx);
      assert.ok(focuses.length >= 3);
      for (let i = 0; i < focuses.length; i += 1) {
        const expectedCard = drawn.cards[i];
        assert.ok(focuses[i].label.includes(expectedCard.name_zh));
        assert.ok(focuses[i].chartBasisFields?.includes(`cards[${i}].name_zh=${expectedCard.name_zh}`));
        const res = await resolveClassicForFocus("tarot", focuses[i], ctx, cfg.question);
        assert.equal(res.fullBookExcerpts.length, 0, `[${cfg.id}] Tarot must NEVER leak Chinese full books`);
        assert.equal(res.hasVerbatimOriginal, false, `[${cfg.id}] Tarot has NO local verbatim primary original`);
        assert.equal(res.hasCompiledDigest, true, `[${cfg.id}] Tarot focus must match compiled reference digest`);
        verifyEveryClassicEntryVerbatim(res.classics, rawDbById, "tarot", "compiled_reference_digest", `${cfg.id}:focus${i}`);
      }

      const built = await buildUnifiedPrompt({
        skillId: "tarot",
        skillName: "塔罗抽牌与高清合图",
        question: cfg.question,
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.equal(built.fullBookExcerpts.length, 0);
      assert.ok(built.classics.length >= 1);
      verifyEveryClassicEntryVerbatim(built.classics, rawDbById, "tarot", "compiled_reference_digest", `${cfg.id}:prompt`);
      assert.ok(built.fullStandalonePrompt.includes("【古籍原文边界说明】"));
      assert.ok(built.fullStandalonePrompt.includes("【参考体系整理词条与释义（非原书逐字原文，严禁当作古籍原典引文）】"));
      assert.ok(!built.fullStandalonePrompt.includes("【参考古籍原典精解】"));
      assert.ok(!built.fullStandalonePrompt.includes("【参考公版古籍全本原文"));
    }
    assert.equal(tarotSigs.size, 3, "3 Tarot samples must be distinct spreads");

    // =========================================================================
    // 3. 雷诺曼 (3 fixed samples) — exact card -> len_card_N provenance, 0 full books
    // =========================================================================
    const lenConfigs = [
      { id: "lenormand-1", seed: 5101, spread: "three" as const, question: "近期合作方消息动向" },
      { id: "lenormand-2", seed: 5202, spread: "five" as const, question: "下周合同签订进展" },
      { id: "lenormand-3", seed: 5303, spread: "three" as const, question: "这笔回款何时落地" },
    ];
    const lenSigs = new Set<string>();

    for (const cfg of lenConfigs) {
      const ctx = drawLenormandOffline({ question: cfg.question, spread: cfg.spread, seed: cfg.seed }).contextJson as any;
      lenSigs.add(ctx.cards.map((c: any) => c.num).join(","));

      const focuses = extractChartClassicFocuses("lenormand", ctx);
      assert.equal(focuses.length, 3);
      for (let i = 0; i < 3; i += 1) {
        const card = ctx.cards[i];
        assert.ok(focuses[i].chartBasisFields?.includes(`cards[${i}].name=${card.name}`));
        assert.ok(focuses[i].chartBasisFields?.includes(`cards[${i}].num=${card.num}`));
        const res = await resolveClassicForFocus("lenormand", focuses[i], ctx, cfg.question);
        assert.equal(res.fullBookExcerpts.length, 0);
        assert.equal(res.hasVerbatimOriginal, false);
        assert.equal(res.hasCompiledDigest, true);
        assert.ok(
          res.classics.some((c) => c.id === `len_card_${card.num}`),
          `[${cfg.id}] Card #${card.num} (${card.name}) must match exact entry len_card_${card.num}`
        );
        verifyEveryClassicEntryVerbatim(res.classics, rawDbById, "lenormand", "compiled_reference_digest", `${cfg.id}:card${i}`);
      }

      const built = await buildUnifiedPrompt({
        skillId: "lenormand",
        skillName: "雷诺曼牌（36张古典体系）",
        question: cfg.question,
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.equal(built.fullBookExcerpts.length, 0);
      verifyEveryClassicEntryVerbatim(built.classics, rawDbById, "lenormand", "compiled_reference_digest", `${cfg.id}:prompt`);
      assert.ok(built.fullStandalonePrompt.includes("【古籍原文边界说明】"));
      assert.ok(!built.fullStandalonePrompt.includes("【参考古籍原典精解】"));
    }
    assert.equal(lenSigs.size, 3, "3 Lenormand samples must be distinct");

    // =========================================================================
    // 4. 卢恩符文 (3 fixed samples) — exact rune -> rune_stone_N provenance, 0 full books
    // =========================================================================
    const runeConfigs = [
      { id: "runes-1", seed: 6101, spread: "three" as const, question: "当下行动指引" },
      { id: "runes-2", seed: 6202, spread: "five" as const, question: "突破阻力方式" },
      { id: "runes-3", seed: 6303, spread: "three" as const, question: "近期协作能量" },
    ];
    const runeSigs = new Set<string>();

    for (const cfg of runeConfigs) {
      const ctx = castRunesOffline({ question: cfg.question, spread: cfg.spread, seed: cfg.seed }).contextJson as any;
      runeSigs.add(ctx.runes.map((r: any) => `${r.num}:${r.reversed ? "R" : "U"}`).join(","));

      const focuses = extractChartClassicFocuses("runes", ctx);
      assert.equal(focuses.length, 3);
      for (let i = 0; i < 3; i += 1) {
        const rune = ctx.runes[i];
        assert.ok(focuses[i].chartBasisFields?.includes(`runes[${i}].zh=${rune.zh}`));
        assert.ok(focuses[i].chartBasisFields?.includes(`runes[${i}].glyph=${rune.glyph}`));
        const res = await resolveClassicForFocus("runes", focuses[i], ctx, cfg.question);
        assert.equal(res.fullBookExcerpts.length, 0);
        assert.equal(res.hasVerbatimOriginal, false);
        assert.equal(res.hasCompiledDigest, true);
        assert.ok(
          res.classics.some((c) => c.id === `rune_stone_${rune.num}`),
          `[${cfg.id}] Rune #${rune.num} (${rune.zh}) must match exact entry rune_stone_${rune.num}`
        );
        verifyEveryClassicEntryVerbatim(res.classics, rawDbById, "runes", "compiled_reference_digest", `${cfg.id}:rune${i}`);
      }

      const built = await buildUnifiedPrompt({
        skillId: "runes",
        skillName: "北欧卢恩符文（24古弗萨克）",
        question: cfg.question,
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.equal(built.fullBookExcerpts.length, 0);
      verifyEveryClassicEntryVerbatim(built.classics, rawDbById, "runes", "compiled_reference_digest", `${cfg.id}:prompt`);
      assert.ok(built.fullStandalonePrompt.includes("【古籍原文边界说明】"));
      assert.ok(!built.fullStandalonePrompt.includes("【参考古籍原典精解】"));
    }
    assert.equal(runeSigs.size, 3, "3 Runes samples must be distinct");

    // =========================================================================
    // 5. 地占术 (3 fixed samples) — exact judge/reconciler -> geo_fig_<name>, 0 full books
    // =========================================================================
    const geoConfigs = [
      { id: "geomancy-1", seed: 7101, question: "项目推进能否落地？" },
      { id: "geomancy-2", seed: 7202, question: "近期合作是否稳妥？" },
      { id: "geomancy-3", seed: 7303, question: "这次搬迁安排是否顺利？" },
    ];
    const geoSigs = new Set<string>();

    for (const cfg of geoConfigs) {
      const ctx = castGeomancyOffline({ question: cfg.question, seed: cfg.seed }).contextJson as any;
      const judgeName = String(ctx.shield.judge.zh).split("（")[0];
      geoSigs.add(`${judgeName}|${ctx.shield.reconciler.zh}|${ctx.shield.right_witness.zh}`);

      const focuses = extractChartClassicFocuses("geomancy", ctx);
      assert.ok(focuses.length >= 1);
      assert.ok(focuses[0].chartBasisFields?.includes(`shield.judge.zh=${ctx.shield.judge.zh}`));

      const res = await resolveClassicForFocus("geomancy", focuses[0], ctx, cfg.question);
      assert.equal(res.fullBookExcerpts.length, 0);
      assert.equal(res.hasVerbatimOriginal, false);
      assert.equal(res.hasCompiledDigest, true);
      assert.ok(
        res.classics.some((c) => c.id === `geo_fig_${judgeName}`),
        `[${cfg.id}] Judge ${judgeName} must match exact entry geo_fig_${judgeName}`
      );
      verifyEveryClassicEntryVerbatim(res.classics, rawDbById, "geomancy", "compiled_reference_digest", `${cfg.id}:judge`);

      const built = await buildUnifiedPrompt({
        skillId: "geomancy",
        skillName: "中世纪地占术（15位盾牌盘）",
        question: cfg.question,
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.equal(built.fullBookExcerpts.length, 0);
      verifyEveryClassicEntryVerbatim(built.classics, rawDbById, "geomancy", "compiled_reference_digest", `${cfg.id}:prompt`);
      assert.ok(built.fullStandalonePrompt.includes("【古籍原文边界说明】"));
      assert.ok(!built.fullStandalonePrompt.includes("【参考古籍原典精解】"));
    }
    assert.equal(geoSigs.size, 3, "3 Geomancy samples must be distinct");
  } finally {
    env.reset();
  }
});

test("V5-P1.3-REG-02: 4-way provenance separation across verbatim originals, compiled digests, project rules, and honest no-match", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Verbatim original Chinese classic systems (Bazi, Xiaochengtu, Huangji Jingshi, Cezi)
    const bz = calculateBaziZiweiOffline({
      solar_date: "1992-05-18",
      time_str: "10:30",
      longitude: 116.4074,
      gender: "male",
      use_true_solar_time: true,
    });
    const bzBuilt = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字",
      question: "事业长期方向",
      contextJson: { bazi: bz.contextJson.bazi },
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.ok(bzBuilt.fullBookExcerpts.length > 0);
    assert.ok(bzBuilt.classics.some((c) => c.provenance_tier === "verified_primary_original"));
    const bzHeading = getFullBookPromptHeading(bzBuilt.fullBookExcerpts.slice(0, 3));
    assert.ok(bzBuilt.fullStandalonePrompt.includes(bzHeading));
    for (const ex of bzBuilt.fullBookExcerpts.slice(0, 3)) {
      const tag = ex.provenanceTag || getFullBookProvenanceInfo(ex).excerptTag;
      assert.ok(bzBuilt.fullStandalonePrompt.includes(`[${tag}] 《${ex.bookTitle}`));
    }
    assert.ok(bzBuilt.fullStandalonePrompt.includes("【参考古籍原典精解】"));

    for (const [sid, ctx] of [
      ["xiaochengtu", castXiaochengtuOffline({ question: "合作", cast_mode: "manual", manual_input: "789786", timestamp: "2026-12-28T10:30:00" }).contextJson],
      ["huangji-jingshi", calculateHuangjiJingshiOffline({ target_year: 2026, question: "大势" }).contextJson],
      ["cezi", castCeziOffline({ characters: "明", question: "求职", timestamp: "2026-12-28T10:30:00" }).contextJson],
    ] as Array<[string, Record<string, unknown>]>) {
      const built = await buildUnifiedPrompt({
        skillId: sid,
        skillName: sid,
        question: "测验",
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.ok(
        built.classics.some((c) => c.provenance_tier === "verified_primary_original"),
        `${sid} must carry verified_primary_original classic`
      );
      assert.ok(built.fullStandalonePrompt.includes("【参考古籍原典精解】"));
    }

    // 2. Zero-classic project-rule-only systems (KP249, Yapai, Yanqin) must NEVER fabricate classics
    const kp42 = lookupKp249(42);
    for (const [sid, ctx] of [
      [
        "vedic-prashna",
        {
          school: "vedic-prashna",
          prashna_mode: "KP 1-249 报数卜卦",
          kp_number: 42,
          kp_mapping: kp42,
          chart_a: { lagna_ascendant: buildKp249Ascendant(kp42), planets: { moon: { sign: "Cancer (巨蟹)", nakshatra: "Pushya" } }, vimshottari_dasha: [] },
        },
      ],
      ["yapai-shenshu", castYapaiOffline({ question: "出行", seed: 99, timestamp: "2026-12-28T10:30:00" }).contextJson],
      ["yanqin", castYanqinOffline({ question: "谈判", target_date: "2026-12-28", time_str: "10:30" }).contextJson],
    ] as Array<[string, Record<string, unknown>]>) {
      const built = await buildUnifiedPrompt({
        skillId: sid,
        skillName: sid,
        question: "测验",
        contextJson: ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: "2026-12-28",
      });
      assert.equal(built.classics.length, 0, `${sid} must return 0 classics`);
      assert.equal(built.fullBookExcerpts.length, 0, `${sid} must return 0 fullBookExcerpts`);
      assert.ok((built.projectRules?.length || 0) >= 1, `${sid} must provide project rules`);
      assert.ok(!built.fullStandalonePrompt.includes("【参考古籍原典精解】"));
      assert.ok(built.fullStandalonePrompt.includes("【项目整理规则说明（非古籍原典，严禁当作古籍引文引用）】"));
    }

    // 3. Chart lookup on Tarot/Lenormand honestly reports hasVerbatimOriginal=false & no fabricated original wording
    const lookupLen = await resolveClassicForChartLookup("lenormand", "第1牌·骑士", ["骑士"]);
    assert.equal(lookupLen.hasVerbatimOriginal, false);
    assert.equal(lookupLen.hasCompiledDigest, true);
    assert.ok(lookupLen.structuralInterpretation.includes("非原典原文"));

    // 4. Unmatched synthetic lookup returns matched=false & zero fabrication
    const noHit = await resolveClassicForChartLookup("tarot", "不存在的伪造牌名", ["不存在的伪造牌名XYZ"]);
    assert.equal(noHit.matched, false);
    assert.equal(noHit.hasVerbatimOriginal, false);
    assert.equal(noHit.hasCompiledDigest, false);
    assert.ok(noHit.noMatchNotice?.includes("不编造引文"));
  } finally {
    env.reset();
  }
});
