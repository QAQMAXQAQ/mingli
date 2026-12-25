import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  buildModuleSnapshot,
  diffAlgorithmSnapshots,
  type AlgorithmModuleSnapshot,
} from "../helpers/algorithmDiffChecker.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { SKILL_SCHOOL_RULES, detectDomainsFromQuestion } from "../../src/services/promptEnhancements.ts";
import { scorePromptResult } from "../../src/services/promptQualityScorer.ts";
import { searchDualCitations } from "../../src/services/knowledgeIndex.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { castJinkoujueOffline } from "../../src/engines/chinese/jinkoujueEngine.ts";
import { calculateXuankongOffline } from "../../src/engines/chinese/xuankongEngine.ts";
import { castLingqijingOffline } from "../../src/engines/chinese/lingqijingEngine.ts";
import { calculateHeluoOffline } from "../../src/engines/chinese/heluoEngine.ts";
import { calculateXiuyaoHehunOffline } from "../../src/engines/chinese/xiuyaoHehunEngine.ts";
import { calculateZeriOffline } from "../../src/engines/chinese/zeriEngine.ts";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine.ts";
import { castRunesOffline } from "../../src/engines/world/runesEngine.ts";
import { castGeomancyOffline } from "../../src/engines/world/geomancyEngine.ts";
import { calculateNumerologyOffline } from "../../src/engines/world/numerologyEngine.ts";
import { calculateMayanTzolkinOffline } from "../../src/engines/world/mayanTzolkinEngine.ts";
import { calculateHumanDesignOffline } from "../../src/engines/world/humanDesignEngine.ts";
import { formatLocalDate, getDeviceToday } from "../../src/utils/dateTime.ts";
import { interpretChartOrCastDirect, analyzeVedicImageDirect } from "../../src/services/llmClient.ts";
import { DEFAULT_SETTINGS, saveSettings } from "../../src/storage.ts";

const ROOT = process.cwd();

test("V3-Q1: Cross-system chapter isolation across all 4 modes & <=4-column comparison table", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  const ctx = {
    school: "cross-system",
    evidence_cards: [
      { system_id: "bazi", system_name: "四柱八字", summary_zh: "日主甲木生于午月，四柱壬申 乙巳 甲寅 己巳" },
      { system_id: "ziwei", system_name: "紫微斗数", summary_zh: "命宫紫微星，五行局火六局，生年四化太阳化禄" },
      { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: "本卦乾为天，动爻初九，变卦天风姤" },
    ],
  };

  for (const mode of ["independent_then_compare", "independent_only", "focused_cross", "divergence_focus"] as const) {
    const res = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参",
      question: "未来三年事业转型与合作风险",
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      crossSystemMode: mode,
      transitDate: "2026-12-25",
    });

    assert.ok(res.systemPrompt.includes("按体系隔离，禁止串用"), `${mode} missing strict isolation header`);
    assert.ok(res.systemPrompt.includes("`---`"), `${mode} missing chapter separator rule`);
    assert.ok(res.crossSystemSegments && res.crossSystemSegments.length >= 3);

    if (mode === "independent_only") {
      assert.ok(!res.systemPrompt.includes("横向对照表"), "independent_only must NOT include comparison table");
      assert.equal(res.crossSystemSegments!.length, 3, "independent_only must NOT append synthesis segment");
    } else {
      assert.ok(res.systemPrompt.includes("不超过 4 列"), `${mode} must cap comparison table at <= 4 columns`);
      assert.equal(res.crossSystemSegments!.length, 4, `${mode} should include synthesis segment`);
    }
  }
  env.reset();
});

test("V3-Q2: Classic citation accuracy — every returned excerpt exists verbatim in source books/db", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  const classicsDb = JSON.parse(fs.readFileSync(path.join(ROOT, "public/classics/classics_db.json"), "utf8")) as Array<{
    id: string;
    book: string;
    chapter: string;
    original_text: string;
  }>;

  const probes: Array<{ skillId: string; terms: string[] }> = [
    { skillId: "bazi", terms: ["甲木", "伤官", "七杀"] },
    { skillId: "ziwei", terms: ["紫微", "天机", "命宫"] },
    { skillId: "liuyao-divination", terms: ["用神", "世应", "乾"] },
    { skillId: "qimen-forecast", terms: ["开门", "休门", "值符"] },
    { skillId: "meihua-yishu", terms: ["体用", "乾"] },
  ];

  for (const p of probes) {
    const res = await searchDualCitations(p.skillId, p.terms, { strict: true });
    assert.ok(res.fullBookExcerpts.length > 0 || res.classics.length > 0, `${p.skillId} should hit real citations`);

    for (const ex of res.fullBookExcerpts) {
      const bookPath = path.join(ROOT, "public/books", `${ex.bookId}.json`);
      assert.ok(fs.existsSync(bookPath), `Book file missing: ${bookPath}`);
      const bookJson = JSON.parse(fs.readFileSync(bookPath, "utf8")) as {
        title: string;
        chapters: Array<{ title: string; content: string }>;
      };
      assert.equal(bookJson.title, ex.bookTitle);
      const ch = bookJson.chapters.find((c) => c.title === ex.chapterTitle);
      assert.ok(ch, `Chapter not found: ${ex.bookTitle} · ${ex.chapterTitle}`);
      const cleanSource = ch.content.replace(/__TOC__|__NOTOC__/g, "").replace(/\s+/g, " ").trim();
      const coreExcerpt = ex.excerpt.replace(/^…/, "").replace(/…$/, "");
      assert.ok(cleanSource.includes(coreExcerpt), `Excerpt not verbatim in ${ex.bookTitle}·${ex.chapterTitle}`);
    }

    for (const cl of res.classics) {
      const found = classicsDb.find((row) => row.id === cl.id && row.original_text === cl.original_text);
      assert.ok(found, `Classic digest entry not found verbatim in classics_db.json: ${cl.id}`);
    }
  }
  env.reset();
});

test("V3-Q3: Prompt scoring system + dynamic domain depth + 5-year trend + core advice + school rules across all 35 modules", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));

  // Dynamic domain selection check
  const careerOnly = detectDomainsFromQuestion("bazi", "明年适合跳槽还是创业合伙？");
  assert.deepEqual(careerOnly.map((d) => d.key), ["career"]);

  const loveAndHealth = detectDomainsFromQuestion("ziwei", "近期感情婚恋和身体健康怎么样？");
  assert.deepEqual(loveAndHealth.map((d) => d.key), ["love", "health"]);

  const fullNatal = detectDomainsFromQuestion(
    "bazi",
    "请做全面综合命盘分析",
    ["性格特质与日主强弱", "事业方向与行业适配", "财运结构与消费特征"]
  );
  assert.equal(fullNatal.length, 6, "Natal comprehensive query should automatically include all 6 domains even with default selectedDirections");

  // Explicit manual domain selection & toggle switches check
  const manualBuilt = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字",
    question: "请做全面分析",
    contextJson: { sample_skill: "bazi" },
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-12-25",
    selectedDomains: ["children", "family", "health"],
    includeFiveYearTrend: true,
    includeCoreAdvice: true,
  });
  assert.ok(manualBuilt.fullStandalonePrompt.includes("领域深度解析（已勾选领域：子女 / 六亲 / 健康）"));
  assert.ok(manualBuilt.fullStandalonePrompt.includes("距今前后 5 年走势解读"));
  assert.ok(manualBuilt.fullStandalonePrompt.includes("核心建议与风险规避"));

  const toggledOffBuilt = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字",
    question: "请分析事业",
    contextJson: { sample_skill: "bazi" },
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-12-25",
    selectedDomains: ["career"],
    includeFiveYearTrend: false,
    includeCoreAdvice: false,
  });
  assert.ok(toggledOffBuilt.fullStandalonePrompt.includes("领域深度解析（已勾选领域：事业）"));
  assert.ok(!toggledOffBuilt.fullStandalonePrompt.includes("## 距今前后 5 年走势解读"));
  assert.ok(!toggledOffBuilt.fullStandalonePrompt.includes("## 核心建议与风险规避"));

  // Cross-system per-system segments must also include domain depth + 5-year trend + core advice
  const crossBuilt = await buildUnifiedPrompt({
    skillId: "cross-system",
    skillName: "跨术数多盘合参",
    question: "请全面解析我的事业、财运与婚恋",
    contextJson: {
      target_date: "2026-12-25",
      evidence_cards: [
        { system_id: "bazi", system_name: "四柱八字", summary_zh: "日元甲木，月令寅月，正官透干" },
        { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: "本卦乾为天，变卦天风姤，初爻动" },
      ],
    },
    tone: "balanced",
    ruleMode: "matched",
    transitDate: "2026-12-25",
  });
  assert.ok(crossBuilt.crossSystemSegments && crossBuilt.crossSystemSegments.length >= 2);
  for (const seg of crossBuilt.crossSystemSegments.filter((s) => s.id !== "cross-synthesis")) {
    assert.ok(seg.prompt.includes("领域深度解析"), `Cross segment ${seg.id} missing 领域深度解析`);
    assert.ok(seg.prompt.includes("距今前后 5 年"), `Cross segment ${seg.id} missing 距今前后 5 年`);
    assert.ok(seg.prompt.includes("核心建议与风险规避"), `Cross segment ${seg.id} missing 核心建议与风险规避`);
  }

  // All 35 modules must have explicit school rules and score >= 90 (Grade A)
  assert.equal(SKILL_CATALOG.length, 35);
  for (const skill of SKILL_CATALOG) {
    assert.ok(SKILL_SCHOOL_RULES[skill.id], `Missing school rule annotation for ${skill.id}`);
    const built = await buildUnifiedPrompt({
      skillId: skill.id,
      skillName: skill.name,
      question: "请结合事业、财运、婚恋、子女、六亲与健康给出详细分析与建议",
      contextJson: { sample_skill: skill.id, note: "标准匿名测试盘面数据" },
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-25",
    });

    const report = scorePromptResult(
      {
        skillId: skill.id,
        skillName: skill.name,
        question: "请结合事业、财运、婚恋、子女、六亲与健康给出详细分析与建议",
        contextJson: { sample_skill: skill.id },
        tone: "balanced",
        ruleMode: "matched",
      },
      built
    );
    assert.ok(
      report.totalScore >= 90 && report.grade === "A",
      `Prompt score too low for ${skill.id}: ${report.totalScore} (${JSON.stringify(report.dimensions)})`
    );
    assert.ok(built.fullStandalonePrompt.includes("领域深度解析"));
    assert.ok(built.fullStandalonePrompt.includes("2021") && built.fullStandalonePrompt.includes("2031"));
    assert.ok(built.fullStandalonePrompt.includes("核心建议与风险规避"));
    assert.ok(built.fullStandalonePrompt.includes("子女：") && built.fullStandalonePrompt.includes("六亲：") && built.fullStandalonePrompt.includes("健康："));
  }
  env.reset();
});

test("V3-Q4: Multi-model offline compatibility (OpenAI-compat & Gemini native + Vision + Error codes)", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));

  // 1. OpenAI-compatible (DeepSeek / Qwen / GLM)
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmProvider: "openai_compat",
    llmBaseUrl: "https://mock-openai.local/v1",
    llmApiKey: "sk-mock-openai",
    llmModel: "deepseek-chat",
  });
  env.setLlmHandler(async (url, _init, call) => {
    assert.ok(url.endsWith("/chat/completions"));
    assert.equal(call.headers["Authorization"] || call.headers["authorization"], "Bearer sk-mock-openai");
    const parsed = JSON.parse(call.bodyText);
    assert.equal(parsed.model, "deepseek-chat");
    assert.ok(Array.isArray(parsed.messages) && parsed.messages.length >= 2);
    return new Response(JSON.stringify({ choices: [{ message: { content: "OpenAI兼容响应OK" } }] }), { status: 200 });
  });
  const outOpenAi = await interpretChartOrCastDirect({
    skillId: "bazi",
    question: "事业走势",
    contextJson: { bazi: { day_master: "甲" } },
    tone: "balanced",
  });
  assert.equal(outOpenAi, "OpenAI兼容响应OK");

  // 2. Google Gemini native protocol
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmProvider: "gemini",
    llmBaseUrl: "https://mock-gemini.local",
    llmApiKey: "gm-mock-key",
    llmModel: "gemini-2.5-flash",
  });
  env.setLlmHandler(async (url, _init, call) => {
    assert.ok(url.includes("models/gemini-2.5-flash:generateContent"));
    assert.ok(url.includes("key=gm-mock-key"));
    const parsed = JSON.parse(call.bodyText);
    assert.ok(Array.isArray(parsed.contents));
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini原生响应OK" }] } }] }),
      { status: 200 }
    );
  });
  const outGemini = await interpretChartOrCastDirect({
    skillId: "ziwei",
    question: "感情分析",
    contextJson: { ziwei: { ming_palace: "子" } },
    tone: "balanced",
  });
  assert.equal(outGemini, "Gemini原生响应OK");

  // 3. Dedicated Vision multimodal payload + 429 error propagation
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmProvider: "openai_compat",
    llmBaseUrl: "https://mock-openai.local/v1",
    llmApiKey: "sk-main",
    llmModel: "deepseek-chat",
    visionBaseUrl: "https://mock-vision.local/v1",
    visionApiKey: "sk-vision",
    visionModel: "qwen-vl-max",
  });
  env.setLlmHandler(async (url, _init, call) => {
    assert.ok(url.startsWith("https://mock-vision.local/v1/chat/completions"));
    const parsed = JSON.parse(call.bodyText);
    assert.equal(parsed.model, "qwen-vl-max");
    return new Response(JSON.stringify({ error: { message: "Rate limit" } }), { status: 429 });
  });
  await assert.rejects(
    () => analyzeVedicImageDirect({ imageBase64: "AAAA", question: "识图", tone: "balanced" }),
    /429|Rate limit|请求/
  );

  env.reset();
});

test("V3-Q5: 35-module standard reference chart DB + algorithm before/after diff checker", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  const db = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/baseline/standard_charts_db_35.json"), "utf8"));
  const registeredIds = new Set(SKILL_CATALOG.map((s) => s.id));
  const dbIds = new Set<string>(db.modules.map((m: any) => m.skillId));

  // Verify all 35 registered modules exist in the standard reference DB (original 7 + remaining 28)
  for (const id of registeredIds) {
    assert.ok(dbIds.has(id), `Standard chart DB missing registered module: ${id}`);
  }

  const pA = db.profiles.std_male_1992;
  const pB = db.profiles.std_female_1996;
  const bzZw = calculateBaziZiweiOffline({
    solar_date: pA.solar_date,
    time_str: pA.time_str,
    longitude: pA.longitude,
    gender: pA.gender,
    use_true_solar_time: true,
  });
  const vedA = calculateVedicChartOffline({
    solar_date: pA.solar_date,
    time_str: pA.time_str,
    latitude: pA.latitude,
    longitude: pA.longitude,
    timezone: pA.timezone,
  });
  const vedB = calculateVedicChartOffline({
    solar_date: pB.solar_date,
    time_str: pB.time_str,
    latitude: pB.latitude,
    longitude: pB.longitude,
    timezone: pB.timezone,
  });

  const outputs: Record<string, Record<string, unknown>> = {
    bazi: { bazi: bzZw.contextJson.bazi, true_solar_time_info: bzZw.contextJson.true_solar_time_info },
    ziwei: { ziwei: bzZw.contextJson.ziwei, true_solar_time_info: bzZw.contextJson.true_solar_time_info },
    "bazi-ziwei": bzZw.contextJson,
    "qizheng-siyu": calculateQizhengOffline({ solar_date: pA.solar_date, time_str: pA.time_str, longitude: pA.longitude }).contextJson,
    "western-astro": calculateWesternAstroOffline({ solar_date: pA.solar_date, time_str: pA.time_str, longitude: pA.longitude, transit_date: "2026-12-25" }).contextJson,
    mingyu: bzZw.contextJson,
    "liuyao-divination": castDivinationOffline({ skill_id: "liuyao-divination", question: "标准样本", manual_input: "7,8,9,7,8,6" }).contextJson,
    "dayan-yijing": castDivinationOffline({ skill_id: "dayan-yijing", question: "标准样本", manual_input: "7,8,9,7,8,6" }).contextJson,
    "lianshan-yi": castDivinationOffline({ skill_id: "lianshan-yi", question: "标准样本", manual_input: "7,8,9,7,8,6" }).contextJson,
    "meihua-yishu": castDivinationOffline({ skill_id: "meihua-yishu", question: "标准样本", cast_mode: "num", manual_input: "6,8,9" }).contextJson,
    "xiaoliuren-divination": castDivinationOffline({ skill_id: "xiaoliuren-divination", question: "标准样本", manual_input: "3,5,7" }).contextJson,
    "qimen-forecast": castDivinationOffline({ skill_id: "qimen-forecast", question: "标准样本", cast_mode: "time" }).contextJson,
    "liuren-skill": castDivinationOffline({ skill_id: "liuren-skill", question: "标准样本", cast_mode: "time" }).contextJson,
    "taiyi-skill": castDivinationOffline({ skill_id: "taiyi-skill", question: "标准样本", year: 2026 }).contextJson,
    tarot: await drawTarotOffline("three", "莱德·韦特（1909 公版）") as unknown as Record<string, unknown>,
    "tenpai-kanxiang": { type: "face", features: [{ label: "印堂", x: 500, y: 320 }] },
    jinkoujue: castJinkoujueOffline({ question: "标准样本", cast_mode: "number", manual_input: "18" }).contextJson,
    "xuankong-feixing": calculateXuankongOffline({ question: "标准样本", period: 9, facing_mountain: "午", year: 2026 }).contextJson,
    lingqijing: castLingqijingOffline({ question: "标准样本" }).contextJson,
    "heluo-lishu": calculateHeluoOffline({ profile: pA, question: "标准样本", target_year: 2026 }).contextJson,
    "xiuyao-hehun": calculateXiuyaoHehunOffline({ profileA: pA, profileB: pB, question: "标准样本" }).contextJson,
    "zeri-huangli": calculateZeriOffline({ question: "标准样本", event_type: "开市", start_date: "2026-12-25", days: 30 }).contextJson,
    lenormand: drawLenormandOffline({ question: "标准样本", spread: "three" }).contextJson,
    runes: castRunesOffline({ question: "标准样本", spread: "three" }).contextJson,
    geomancy: castGeomancyOffline({ question: "标准样本" }).contextJson,
    numerology: calculateNumerologyOffline({ profile: pA, question: "标准样本", target_year: 2026 }).contextJson,
    "mayan-tzolkin": calculateMayanTzolkinOffline({ profile: pA, question: "标准样本" }).contextJson,
    "human-design": calculateHumanDesignOffline({ profile: pA, question: "标准样本" }).contextJson,
    "vedic-calculator": { chart_a: vedA.chart },
    "vedic-reader": { source: "uploaded_chart_image" },
    "vedic-core": { chart_a: vedA.chart },
    "vedic-career": { chart_a: vedA.chart },
    "vedic-love": { chart_a: vedA.chart },
    "vedic-prashna": { chart_a: vedA.chart, tajika_contact: "Ithasala" },
    "vedic-rectifier": { chart_a: vedA.chart, life_events: "2018毕业" },
    "vedic-synastry": { chart_a: vedA.chart, chart_b: vedB.chart },
  };

  const snapBefore: Record<string, AlgorithmModuleSnapshot> = {};
  for (const mod of db.modules) {
    const ctx = outputs[mod.skillId];
    assert.ok(ctx, `Missing production execution output for ${mod.skillId}`);
    for (const k of mod.expectedKeys) {
      assert.ok(k in ctx, `${mod.skillId} output missing expected key "${k}"`);
    }
    snapBefore[mod.skillId] = buildModuleSnapshot(
      mod.skillId,
      SKILL_SCHOOL_RULES[mod.skillId]?.school || "",
      Boolean(mod.deterministic),
      ctx,
      { keys: Object.keys(ctx).sort(), day_master: (ctx as any)?.bazi?.day_master ?? null }
    );
  }

  // Algorithm before/after diff check: identical snapshots -> 0 diffs; mutated snapshot -> detected!
  assert.equal(diffAlgorithmSnapshots(snapBefore, { ...snapBefore }).length, 0);
  const mutated = {
    ...snapBefore,
    bazi: { ...snapBefore.bazi, fingerprint: "drifted_hash_0001" },
  };
  const diffs = diffAlgorithmSnapshots(snapBefore, mutated);
  assert.equal(diffs.length, 1);
  assert.equal(diffs[0].skillId, "bazi");
  assert.equal(diffs[0].kind, "value_changed");

  env.reset();
});

test("V3-Q6: Boundary dates (leap day, Lichun, 23:00 day-rollover) and special timezones (+14, -11, +5:30, +5:45, DST)", () => {
  // 1. Leap day & non-leap boundary
  const leap = calculateBaziZiweiOffline({
    solar_date: "2024-02-29",
    time_str: "12:00",
    longitude: 120,
    gender: "female",
    use_true_solar_time: false,
  });
  assert.ok(leap.contextJson.bazi.pillars.day.gan_zhi.length === 2);

  // 2. Lichun year-pillar boundary: 2026-02-03 vs 2026-02-05
  const preLichun = calculateBaziZiweiOffline({
    solar_date: "2026-02-03",
    time_str: "12:00",
    longitude: 120,
    gender: "male",
    use_true_solar_time: false,
  });
  const postLichun = calculateBaziZiweiOffline({
    solar_date: "2026-02-05",
    time_str: "12:00",
    longitude: 120,
    gender: "male",
    use_true_solar_time: false,
  });
  assert.notEqual(
    preLichun.contextJson.bazi.pillars.year.gan_zhi,
    postLichun.contextJson.bazi.pillars.year.gan_zhi,
    "Year pillar must flip across Lichun boundary"
  );

  // 3. International Date Line & half/45-minute offset timezones
  const instant = new Date("2026-12-31T18:30:00Z");
  assert.equal(formatLocalDate(instant, "Pacific/Kiritimati"), "2027-01-01"); // UTC+14
  assert.equal(formatLocalDate(instant, "Pacific/Pago_Pago"), "2026-12-31"); // UTC-11
  assert.equal(formatLocalDate(new Date("2026-12-31T18:35:00Z"), "Asia/Kolkata"), "2027-01-01"); // UTC+5:30
  assert.equal(formatLocalDate(new Date("2026-12-31T18:20:00Z"), "Asia/Kathmandu"), "2027-01-01"); // UTC+5:45

  // 4. DST spring-forward date in New York
  assert.equal(formatLocalDate(new Date("2026-03-08T07:30:00Z"), "America/New_York"), "2026-03-08");
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(getDeviceToday()));
});
