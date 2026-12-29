import crypto from "node:crypto";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import { calculateQizhengOffline } from "../../src/engines/qizhengEngine.ts";
import { calculateWesternAstroOffline } from "../../src/engines/astroEngine.ts";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { buildKp249Ascendant, lookupKp249 } from "../../src/engines/vedic/kp249Engine.ts";
import { castDivinationOffline } from "../../src/engines/divinationEngine.ts";
import { drawTarotOffline } from "../../src/engines/tarotEngine.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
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
import { buildUnifiedPrompt } from "../../src/services/promptBuilder.ts";
import { resolvePromptCapabilities } from "../../src/services/promptEnhancements.ts";

export const FIXED_TIMESTAMP = "2026-12-28T10:30:00";
export const FIXED_DATE = "2026-12-28";
export const FIXED_ANCHOR_YEAR = 2026;
export const BASE_SEED = 20261228;

export const FIXED_ANON_PROFILE = {
  id: "v5_det_anon_a",
  name: "匿名基准甲",
  gender: "male" as const,
  solar_date: "1992-05-18",
  time_str: "10:30",
  city: "北京",
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

export const FIXED_PARTNER_PROFILE = {
  id: "v5_det_anon_b",
  name: "匿名基准乙",
  gender: "female" as const,
  solar_date: "1994-11-08",
  time_str: "16:20",
  city: "上海",
  latitude: 31.2304,
  longitude: 121.4737,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};

export function sha256Text(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

function skillSeedOffset(skillId: string): number {
  let acc = 0;
  for (let i = 0; i < skillId.length; i += 1) {
    acc = (acc * 31 + skillId.charCodeAt(i)) % 100000;
  }
  return BASE_SEED + acc;
}

/**
 * P1-2: 全部 41 个模块的固定时间 + 固定随机种子离线盘面生成器（100% 确定性可重复）
 */
export async function buildDeterministicChartForSkill(
  skillId: string,
  seedOverride?: number
): Promise<Record<string, unknown>> {
  const seed = seedOverride ?? skillSeedOffset(skillId);
  const bzZw = calculateBaziZiweiOffline({
    solar_date: FIXED_ANON_PROFILE.solar_date,
    time_str: FIXED_ANON_PROFILE.time_str,
    longitude: FIXED_ANON_PROFILE.longitude,
    gender: FIXED_ANON_PROFILE.gender,
    use_true_solar_time: true,
  });

  switch (skillId) {
    case "bazi":
      return {
        true_solar_time_info: bzZw.contextJson.true_solar_time_info,
        bazi: bzZw.contextJson.bazi,
      };
    case "ziwei":
      return {
        true_solar_time_info: bzZw.contextJson.true_solar_time_info,
        ziwei: bzZw.contextJson.ziwei,
      };
    case "mingyu":
      return { ...bzZw.contextJson, subsystem: "综合命理" };
    case "qizheng-siyu":
      return calculateQizhengOffline({
        solar_date: FIXED_ANON_PROFILE.solar_date,
        time_str: FIXED_ANON_PROFILE.time_str,
        latitude: FIXED_ANON_PROFILE.latitude,
        longitude: FIXED_ANON_PROFILE.longitude,
      }).contextJson;
    case "western-astro":
      return calculateWesternAstroOffline({
        solar_date: FIXED_ANON_PROFILE.solar_date,
        time_str: FIXED_ANON_PROFILE.time_str,
        latitude: FIXED_ANON_PROFILE.latitude,
        longitude: FIXED_ANON_PROFILE.longitude,
        transit_date: FIXED_DATE,
      }).contextJson;
    case "vedic-calculator":
    case "vedic-core":
    case "vedic-career":
    case "vedic-love":
    case "vedic-rectifier": {
      const vedA = calculateVedicChartOffline({
        solar_date: FIXED_ANON_PROFILE.solar_date,
        time_str: FIXED_ANON_PROFILE.time_str,
        latitude: FIXED_ANON_PROFILE.latitude,
        longitude: FIXED_ANON_PROFILE.longitude,
        timezone: FIXED_ANON_PROFILE.timezone,
      }).chart;
      return skillId === "vedic-rectifier"
        ? { chart_a: vedA, life_events: "2018毕业；2022晋升" }
        : { chart_a: vedA };
    }
    case "vedic-synastry": {
      const chartA = calculateVedicChartOffline({
        solar_date: FIXED_ANON_PROFILE.solar_date,
        time_str: FIXED_ANON_PROFILE.time_str,
        latitude: FIXED_ANON_PROFILE.latitude,
        longitude: FIXED_ANON_PROFILE.longitude,
        timezone: FIXED_ANON_PROFILE.timezone,
      }).chart;
      const chartB = calculateVedicChartOffline({
        solar_date: FIXED_PARTNER_PROFILE.solar_date,
        time_str: FIXED_PARTNER_PROFILE.time_str,
        latitude: FIXED_PARTNER_PROFILE.latitude,
        longitude: FIXED_PARTNER_PROFILE.longitude,
        timezone: FIXED_PARTNER_PROFILE.timezone,
      }).chart;
      return { mode: "synastry", chart_a: chartA, chart_b: chartB };
    }
    case "vedic-prashna": {
      const vedA = calculateVedicChartOffline({
        solar_date: FIXED_DATE,
        time_str: "10:30",
        latitude: FIXED_ANON_PROFILE.latitude,
        longitude: FIXED_ANON_PROFILE.longitude,
        timezone: FIXED_ANON_PROFILE.timezone,
      }).chart;
      return {
        school: "vedic-prashna",
        prashna_mode: "古典即时提问盘 (Shatpanchasika + Tajika)",
        cast_time: "2026-12-28 10:30",
        kp_number: null,
        kp_mapping: null,
        tajika_contact: "Ithasala（入相吉合 · 成事信号强）",
        chart_a: { ...vedA, vimshottari_dasha: [] },
        timing_7_days: [{ date: FIXED_DATE, moon_sign: "巨蟹座", hint: "起问当日" }],
      };
    }
    case "vedic-reader":
      return { source: "uploaded_chart_image", mode: "vedic_reader_image", note: "固定离线模拟星盘截图上下文" };
    case "tenpai-kanxiang":
      return { kanxiang_type: "face", features: [{ label: "印堂", detail: "固定模拟测试特征" }] };
    case "tarot": {
      const drawn = await drawTarotOffline("three", "莱德·韦特（1909 公版）", {
        seed,
        timestamp: FIXED_TIMESTAMP,
        castTimezone: FIXED_ANON_PROFILE.timezone,
      });
      return {
        deck_name: "莱德·韦特（1909 公版）",
        spread: drawn.spread_name,
        spread_key: drawn.spread,
        seed: drawn.seed,
        time_factor: drawn.time_factor,
        cards: drawn.cards,
      };
    }
    case "liuyao-divination":
    case "dayan-yijing":
    case "lianshan-yi":
    case "meihua-yishu":
    case "xiaoliuren-divination":
    case "qimen-forecast":
    case "liuren-skill":
    case "taiyi-skill":
      return castDivinationOffline({
        skill_id: skillId,
        question: "下周沟通进展",
        year: FIXED_ANCHOR_YEAR,
        timestamp: FIXED_TIMESTAMP,
        cast_timezone: FIXED_ANON_PROFILE.timezone,
        seed,
      }).contextJson;
    case "jinkoujue":
      return castJinkoujueOffline({
        question: "合作成败",
        cast_mode: "random",
        timestamp: FIXED_TIMESTAMP,
        cast_timezone: FIXED_ANON_PROFILE.timezone,
        seed,
      }).contextJson;
    case "xuankong-feixing":
      return calculateXuankongOffline({
        question: "办公布局",
        period: 9,
        facing_mountain: "午",
        year: FIXED_ANCHOR_YEAR,
      }).contextJson;
    case "lingqijing":
      return castLingqijingOffline({
        question: "近期计划",
        timestamp: FIXED_TIMESTAMP,
        cast_timezone: FIXED_ANON_PROFILE.timezone,
        seed,
      }).contextJson;
    case "heluo-lishu":
      return calculateHeluoOffline({
        profile: FIXED_ANON_PROFILE,
        question: "年度卦象",
        target_year: FIXED_ANCHOR_YEAR,
      }).contextJson;
    case "xiuyao-hehun":
      return calculateXiuyaoHehunOffline({
        profileA: FIXED_ANON_PROFILE,
        profileB: FIXED_PARTNER_PROFILE,
        question: "双方相处方式",
      }).contextJson;
    case "zeri-huangli":
      return calculateZeriOffline({
        question: "签约择日",
        event_type: "签约",
        start_date: FIXED_DATE,
        days: 30,
      }).contextJson;
    case "lenormand":
      return drawLenormandOffline({
        spread: "three",
        question: "合作动向",
        seed,
      }).contextJson;
    case "runes":
      return castRunesOffline({
        spread: "three",
        question: "当下指引",
        seed,
      }).contextJson;
    case "geomancy":
      return castGeomancyOffline({
        question: "项目推进",
        seed,
      }).contextJson;
    case "numerology":
      return calculateNumerologyOffline({
        profile: FIXED_ANON_PROFILE,
        question: "天赋与流年",
        target_year: FIXED_ANCHOR_YEAR,
      }).contextJson;
    case "mayan-tzolkin":
      return calculateMayanTzolkinOffline({
        profile: FIXED_ANON_PROFILE,
        question: "星系印记",
      }).contextJson;
    case "human-design":
      return calculateHumanDesignOffline({
        profile: FIXED_ANON_PROFILE,
        question: "能量类型与权威",
      }).contextJson;
    case "xiaochengtu":
      return castXiaochengtuOffline({
        question: "近期机会",
        cast_mode: "random",
        timestamp: FIXED_TIMESTAMP,
        cast_timezone: FIXED_ANON_PROFILE.timezone,
        seed,
      }).contextJson;
    case "yapai-shenshu":
      return castYapaiOffline({
        question: "出行合作",
        timestamp: FIXED_TIMESTAMP,
        cast_timezone: FIXED_ANON_PROFILE.timezone,
        seed,
      }).contextJson;
    case "huangji-jingshi":
      return calculateHuangjiJingshiOffline({
        target_year: FIXED_ANCHOR_YEAR,
        question: "年度大势",
      }).contextJson;
    case "huangji-guice":
      return calculateHuangjiGuiceOffline({
        profile: FIXED_ANON_PROFILE,
        question: "先天数理",
      }).contextJson;
    case "yanqin":
      return castYanqinOffline({
        target_date: FIXED_DATE,
        time_str: "10:30",
        cast_timezone: FIXED_ANON_PROFILE.timezone,
        question: "谈判进展",
      }).contextJson;
    case "cezi":
      return castCeziOffline({
        characters: "明",
        question: "岗位调整",
        timestamp: FIXED_TIMESTAMP,
        cast_timezone: FIXED_ANON_PROFILE.timezone,
      }).contextJson;
    default:
      return {};
  }
}

export interface DeterministicScenarioRecord {
  key: string;
  skillId: string;
  scenario: string;
  chartHash: string;
  systemPromptHash: string;
  standalonePromptHash: string;
  standaloneLength: number;
  allowLifeDomains: boolean;
  allowFiveYearTrend: boolean;
  classicIds: string[];
  fullBookIds: string[];
  projectRuleIds: string[];
}

export async function runDeterministic174Matrix(): Promise<DeterministicScenarioRecord[]> {
  const records: DeterministicScenarioRecord[] = [];

  // 1. 41 modules x 4 scenarios = 164 prompts
  for (const s of SKILL_CATALOG) {
    const ctx = await buildDeterministicChartForSkill(s.id);
    const scenarios = [
      { label: "short", ctx, q: "明天这场沟通能否顺利推进？", forceLegacy: false },
      { label: "general", ctx, q: "请帮我做一个系统全面的分析与建议。", forceLegacy: false },
      { label: "legacy_forced", ctx, q: "请综合看看事业、财运、感情和未来五年走势。", forceLegacy: true },
      { label: "empty_chart", ctx: {}, q: "请看看事业、财运与未来五年走势。", forceLegacy: true },
    ];
    for (const sc of scenarios) {
      const cap = resolvePromptCapabilities(s.id, sc.ctx, { anchorYear: FIXED_ANCHOR_YEAR, question: sc.q });
      const built = await buildUnifiedPrompt({
        skillId: s.id,
        skillName: s.name,
        question: sc.q,
        contextJson: sc.ctx,
        tone: "balanced",
        ruleMode: "matched",
        transitDate: FIXED_DATE,
        selectedDomains: sc.forceLegacy ? ["career", "wealth", "love", "children", "family", "health"] : undefined,
        includeFiveYearTrend: sc.forceLegacy ? true : undefined,
        includeCoreAdvice: sc.forceLegacy ? true : undefined,
      });
      records.push({
        key: `${s.id}::${sc.label}`,
        skillId: s.id,
        scenario: sc.label,
        chartHash: sha256Text(stableStringify(sc.ctx)),
        systemPromptHash: sha256Text(built.systemPrompt),
        standalonePromptHash: sha256Text(built.fullStandalonePrompt),
        standaloneLength: built.fullStandalonePrompt.length,
        allowLifeDomains: cap.allowLifeDomains,
        allowFiveYearTrend: cap.allowFiveYearTrend,
        classicIds: built.classics.map((c) => c.id),
        fullBookIds: built.fullBookExcerpts.map((e) => e.bookId),
        projectRuleIds: (built.projectRules ?? []).map((r) => r.id),
      });
    }
  }

  // 2. 8 Bazi luck-range edge samples
  const baziLuckEdgeCases = [
    { name: "only_start_year", da_yun: [{ start_year: 2015 }, { start_year: 2035 }] },
    { name: "null_start", da_yun: [{ start_year: null, end_year: 2031 }] },
    { name: "empty_string", da_yun: [{ start_year: "", end_year: "2035" }] },
    { name: "inverted_order", da_yun: [{ start_year: 2031, end_year: 2021 }] },
    { name: "abnormal_span_20y", da_yun: [{ start_year: 2015, end_year: 2035 }] },
    { name: "gap_2025", da_yun: [{ start_year: 2015, end_year: 2024 }, { start_year: 2026, end_year: 2035 }] },
    { name: "partial_2022_2031", da_yun: [{ start_year: 2022, end_year: 2031 }] },
    { name: "valid_2016_2035", da_yun: [{ start_year: 2016, end_year: 2025 }, { start_year: 2026, end_year: 2035 }] },
  ];
  for (const bc of baziLuckEdgeCases) {
    const ctx = { bazi: { day_master: "甲", da_yun: bc.da_yun } };
    const cap = resolvePromptCapabilities("bazi", ctx, { anchorYear: FIXED_ANCHOR_YEAR, question: "综合分析长期发展" });
    const built = await buildUnifiedPrompt({
      skillId: "bazi",
      skillName: "四柱八字（问真细盘）",
      question: "综合分析长期发展",
      contextJson: ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-06-01",
      includeFiveYearTrend: true,
    });
    records.push({
      key: `bazi_luck::${bc.name}`,
      skillId: "bazi",
      scenario: `luck_${bc.name}`,
      chartHash: sha256Text(stableStringify(ctx)),
      systemPromptHash: sha256Text(built.systemPrompt),
      standalonePromptHash: sha256Text(built.fullStandalonePrompt),
      standaloneLength: built.fullStandalonePrompt.length,
      allowLifeDomains: cap.allowLifeDomains,
      allowFiveYearTrend: cap.allowFiveYearTrend,
      classicIds: built.classics.map((c) => c.id),
      fullBookIds: built.fullBookExcerpts.map((e) => e.bookId),
      projectRuleIds: (built.projectRules ?? []).map((r) => r.id),
    });
  }

  // 3. 2 Vedic Prashna dedicated samples (Classical Tajika vs KP #42)
  const kp42 = lookupKp249(42);
  const prashnaSamples = [
    {
      name: "classical_no_dasha",
      ctx: {
        school: "vedic-prashna",
        prashna_mode: "古典即时提问盘 (Shatpanchasika + Tajika)",
        cast_time: "2026-12-28 10:30",
        kp_number: null,
        kp_mapping: null,
        tajika_contact: "Ithasala（入相吉合 · 成事信号强）",
        chart_a: {
          lagna_ascendant: { sign: "Aries (白羊)", degree_in_sign: 14.5, nakshatra: "Bharani" },
          planets: { moon: { sign: "Cancer (巨蟹)", degree_in_sign: 12.5, nakshatra: "Pushya" } },
          vimshottari_dasha: [],
        },
      },
    },
    {
      name: "kp249_42_no_dasha",
      ctx: {
        school: "vedic-prashna",
        prashna_mode: "KP 1-249 报数卜卦",
        cast_time: "2026-12-28 10:30",
        kp_number: 42,
        kp_mapping: kp42,
        instant_ascendant: { sign: "Capricorn (摩羯)", degree_in_sign: 12.5, nakshatra: "Shravana" },
        tajika_contact: null,
        chart_a: {
          lagna_ascendant: buildKp249Ascendant(kp42),
          planets: { moon: { sign: "Cancer (巨蟹)", degree_in_sign: 12.5, nakshatra: "Pushya" } },
          vimshottari_dasha: [],
        },
      },
    },
  ];
  for (const ps of prashnaSamples) {
    const cap = resolvePromptCapabilities("vedic-prashna", ps.ctx, { anchorYear: FIXED_ANCHOR_YEAR, question: "下周签约是否顺利？" });
    const built = await buildUnifiedPrompt({
      skillId: "vedic-prashna",
      skillName: "吠陀卜卦（Prashna）",
      question: "下周签约是否顺利？",
      contextJson: ps.ctx,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: FIXED_DATE,
    });
    records.push({
      key: `vedic_prashna::${ps.name}`,
      skillId: "vedic-prashna",
      scenario: `prashna_${ps.name}`,
      chartHash: sha256Text(stableStringify(ps.ctx)),
      systemPromptHash: sha256Text(built.systemPrompt),
      standalonePromptHash: sha256Text(built.fullStandalonePrompt),
      standaloneLength: built.fullStandalonePrompt.length,
      allowLifeDomains: cap.allowLifeDomains,
      allowFiveYearTrend: cap.allowFiveYearTrend,
      classicIds: built.classics.map((c) => c.id),
      fullBookIds: built.fullBookExcerpts.map((e) => e.bookId),
      projectRuleIds: (built.projectRules ?? []).map((r) => r.id),
    });
  }

  return records;
}
