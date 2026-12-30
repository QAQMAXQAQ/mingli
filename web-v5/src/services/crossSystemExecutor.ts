import { computeDailyTransitInfo } from "../components/DailyTransitBar";
import { calculateWesternAstroOffline } from "../engines/astroEngine";
import { calculateBaziZiweiOffline } from "../engines/baziZiweiEngine";
import { calculateHeluoOffline } from "../engines/chinese/heluoEngine";
import { calculateHuangjiJingshiOffline } from "../engines/chinese/huangjiJingshiEngine";
import { castJinkoujueOffline } from "../engines/chinese/jinkoujueEngine";
import { castXiaochengtuOffline } from "../engines/chinese/xiaochengtuEngine";
import { calculateXiuyaoHehunOffline } from "../engines/chinese/xiuyaoHehunEngine";
import { calculateXuankongOffline } from "../engines/chinese/xuankongEngine";
import { castYanqinOffline } from "../engines/chinese/yanqinEngine";
import { calculateZeriOffline } from "../engines/chinese/zeriEngine";
import { castDivinationOffline } from "../engines/divinationEngine";
import { calculateQizhengOffline } from "../engines/qizhengEngine";
import { drawTarotOffline } from "../engines/tarotEngine";
import { calculateVedicChartOffline } from "../engines/vedicEngine";
import { castVedicPrashnaOffline } from "../engines/vedic/prashnaEngine";
import { calculateHumanDesignOffline } from "../engines/world/humanDesignEngine";
import { drawLenormandOffline } from "../engines/world/lenormandEngine";
import { calculateMayanTzolkinOffline } from "../engines/world/mayanTzolkinEngine";
import { calculateNumerologyOffline } from "../engines/world/numerologyEngine";
import { extractChartTerms } from "./knowledgeIndex";
import { formatChartDataChinese } from "./promptBuilder";
import { resolvePromptCapabilities } from "./promptEnhancements";
import {
  getSelectionInputRequirements,
  validateCrossSystemInputs,
  type CrossSystemCalcInputs,
} from "./crossSystemInputValidator";
import type {
  BirthProfile,
  CrossSystemCastMeta,
  CrossSystemEvidenceCard,
  CrossSystemMode,
  CrossSystemPersonScope,
  CrossSystemPersonSummary,
  CrossSystemSlotSpec,
  DstPreference,
  SmartCrossSystemPlan,
} from "../types";
import { toEngineCastParams } from "../utils/castAdvancedUtils";
import { getDeviceToday } from "../utils/dateTime";
import { resolveDeviceTimeZone } from "../utils/seededRandom";

const CROSS_MODE_LABELS: Record<CrossSystemMode, string> = {
  independent_then_compare: "先分章再对照",
  independent_only: "仅分章不对照",
  divergence_focus: "重点拆解分歧",
  focused_cross: "聚焦专题交叉",
};

export interface ExecuteCrossSystemParams {
  selectedIds: string[];
  question: string;
  profileA: BirthProfile;
  partnerProfile: BirthProfile | null;
  calcInputs: CrossSystemCalcInputs;
  crossMode: CrossSystemMode;
  manualOverrideMode: boolean;
  smartPlan: SmartCrossSystemPlan | null;
  activeSlots?: CrossSystemSlotSpec[];
  todayOverride?: string;
  nowTimeOverride?: string;
  castTimezoneOverride?: string;
  dstPreferenceOverride?: DstPreference;
  seedOverride?: number;
  minSystems?: number;
}

export interface ExecuteCrossSystemResult {
  today: string;
  tInfo: ReturnType<typeof computeDailyTransitInfo>;
  evidenceCards: CrossSystemEvidenceCard[];
  ctx: Record<string, unknown>;
  offlineMd: string;
}

/**
 * 纯本地离线合参统一执行器：
 * - 先执行 validateCrossSystemInputs 严格校验（缺失/矛盾/同人/越界/不支持模块立即报错，绝不静默默认）
 * - 为每个选中体系仅传入本体系真实所需参数，杜绝占位数据与跨体系/跨对象资料泄漏
 * - 严格保持 .slice(0, 1200) 八字/紫微证据截断与 S6.1/S5 分章隔离边界
 */
export async function executeCrossSystemOffline(
  params: ExecuteCrossSystemParams
): Promise<ExecuteCrossSystemResult> {
  const {
    selectedIds,
    question,
    profileA,
    partnerProfile,
    calcInputs,
    crossMode,
    manualOverrideMode,
    smartPlan,
    activeSlots = [],
    todayOverride,
    nowTimeOverride,
    castTimezoneOverride,
    dstPreferenceOverride,
    seedOverride,
    minSystems = 2,
  } = params;

  const q = question.trim();
  const validation = validateCrossSystemInputs({
    selectedIds,
    question: q,
    profileA,
    partnerProfile,
    calcInputs,
    minSystems,
  });
  if (!validation.ok) {
    throw new Error(validation.errors.join("；"));
  }

  const today = todayOverride || getDeviceToday();
  const anchorYear = Number(today.slice(0, 4)) || new Date().getFullYear();
  const tInfo = computeDailyTransitInfo(today);
  const now = new Date();
  const nowHHMM =
    nowTimeOverride ||
    `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  // Unified cast moment parameters shared identically with standalone screens
  const castAdvancedNorm = calcInputs.castAdvanced ? toEngineCastParams(calcInputs.castAdvanced) : null;
  const effectiveCastTimezone =
    castTimezoneOverride ?? castAdvancedNorm?.cast_timezone ?? resolveDeviceTimeZone();
  const effectiveDstPreference =
    dstPreferenceOverride ?? castAdvancedNorm?.dst_preference;
  const timestampOpt =
    castAdvancedNorm?.timestamp ??
    (todayOverride || nowTimeOverride ? `${today}T${nowHHMM}:00` : undefined);
  const castCity = castAdvancedNorm?.city || profileA.city;
  const castLatitude = castAdvancedNorm?.latitude ?? profileA.latitude;
  const castLongitude = castAdvancedNorm?.longitude ?? profileA.longitude;

  const slotBySkill = new Map(activeSlots.map((s) => [s.skillId, s]));
  const evidenceCards: CrossSystemEvidenceCard[] = [];

  const PAIR_SKILL_SET = new Set(["xiuyao-hehun", "vedic-synastry"]);
  const SINGLE_BIRTH_SKILL_SET = new Set([
    "bazi",
    "ziwei",
    "qizheng-siyu",
    "western-astro",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "heluo-lishu",
    "numerology",
    "mayan-tzolkin",
    "human-design",
  ]);
  const BIRTH_TIME_SKILL_SET = new Set([
    "bazi",
    "ziwei",
    "qizheng-siyu",
    "western-astro",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "heluo-lishu",
    "human-design",
    "vedic-synastry",
  ]);
  const BIRTH_COORD_SKILL_SET = new Set([
    "bazi",
    "ziwei",
    "qizheng-siyu",
    "western-astro",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "vedic-synastry",
  ]);
  const CAST_SKILL_SET = new Set([
    "vedic-prashna",
    "qimen-forecast",
    "liuyao-divination",
    "meihua-yishu",
    "tarot",
    "jinkoujue",
    "lenormand",
    "xiaochengtu",
    "yanqin",
  ]);

  const toPersonSummary = (
    p: BirthProfile,
    includeTime: boolean,
    includeCoords: boolean
  ): CrossSystemPersonSummary => ({
    profileId: p.id,
    name: p.name,
    gender: p.gender,
    solar_date: p.solar_date,
    ...(includeTime ? { time_str: p.time_str, timezone: p.timezone, dst_preference: p.dst_preference } : {}),
    ...(includeCoords ? { city: p.city, latitude: p.latitude, longitude: p.longitude } : {}),
  });

  const resolvePersonScope = (sid: string): CrossSystemPersonScope => {
    if (PAIR_SKILL_SET.has(sid)) return "pair_ab";
    if (SINGLE_BIRTH_SKILL_SET.has(sid)) return "single_a";
    if (sid === "xuankong-feixing") return "environment_only";
    if (sid === "zeri-huangli") return "date_only";
    if (sid === "huangji-jingshi") return "macro_year";
    return "event_only";
  };

  const pushCard = (
    sid: string,
    systemName: string,
    summaryZh: string,
    rawSubCtx: Record<string, unknown>
  ) => {
    const cardIdx = evidenceCards.length;
    const slotMeta = slotBySkill.get(sid);
    const cap = resolvePromptCapabilities(sid, rawSubCtx, { anchorYear, question: q });
    const forbidNatal = slotMeta ? slotMeta.forbidNatalLifeDomains : !cap.allowLifeDomains;
    const chartTerms = extractChartTerms(sid, rawSubCtx);
    const personScope = resolvePersonScope(sid);
    const includeTime = BIRTH_TIME_SKILL_SET.has(sid);
    const includeCoords = BIRTH_COORD_SKILL_SET.has(sid);
    const personA =
      personScope === "single_a" || personScope === "pair_ab"
        ? toPersonSummary(profileA, includeTime, includeCoords)
        : undefined;
    const personB =
      personScope === "pair_ab" && partnerProfile
        ? toPersonSummary(partnerProfile, includeTime, includeCoords)
        : undefined;
    const castMeta: CrossSystemCastMeta | undefined = CAST_SKILL_SET.has(sid)
      ? {
          cast_time:
            typeof rawSubCtx.cast_time === "string" && rawSubCtx.cast_time.trim()
              ? rawSubCtx.cast_time.trim()
              : timestampOpt || `${today} ${nowHHMM}`,
          cast_timezone:
            typeof rawSubCtx.cast_timezone === "string" && rawSubCtx.cast_timezone.trim()
              ? rawSubCtx.cast_timezone.trim()
              : effectiveCastTimezone,
          ...(effectiveDstPreference ? { dst_preference: effectiveDstPreference } : {}),
          ...(sid === "vedic-prashna" ? { city: castCity } : {}),
        }
      : undefined;

    evidenceCards.push({
      sub_card_id: `sub_${cardIdx}_${sid}`,
      system_id: sid,
      system_name: systemName,
      summary_zh: summaryZh,
      sub_context: rawSubCtx,
      person_scope: personScope,
      ...(personA ? { person_a: personA } : {}),
      ...(personB ? { person_b: personB } : {}),
      ...(castMeta ? { cast_meta: castMeta } : {}),
      ...(chartTerms.length > 0 ? { chart_terms: chartTerms } : {}),
      ...(slotMeta
        ? {
            chapter_title: slotMeta.chapterTitle,
            responsibility: slotMeta.responsibility,
            time_scale: slotMeta.timeScale,
            time_scale_label: slotMeta.timeScaleLabel,
            required_inputs: [...slotMeta.requiredInputs],
            forbid_natal_life_domains: forbidNatal,
          }
        : {}),
      allow_life_domains: forbidNatal ? false : cap.allowLifeDomains,
      allow_five_year_trend: forbidNatal ? false : cap.allowFiveYearTrend,
      timing_term: cap.timingTerm,
      timing_unavailable_reason: cap.timingUnavailableReason,
    });
  };

  for (const sid of selectedIds) {
    if (sid === "bazi" || sid === "ziwei") {
      const r = calculateBaziZiweiOffline({
        solar_date: profileA.solar_date,
        time_str: profileA.time_str,
        longitude: profileA.longitude,
        timezone: profileA.timezone,
        dst_preference: profileA.dst_preference,
        gender: profileA.gender,
        use_true_solar_time: profileA.use_true_solar_time !== false,
      });
      const subCtx =
        sid === "bazi"
          ? {
              true_solar_time_info: r.contextJson.true_solar_time_info,
              gender: profileA.gender === "male" ? "男" : "女",
              bazi: r.contextJson.bazi,
            }
          : {
              true_solar_time_info: r.contextJson.true_solar_time_info,
              ziwei: r.contextJson.ziwei,
            };
      pushCard(
        sid,
        sid === "bazi" ? "四柱八字" : "紫微斗数",
        formatChartDataChinese(sid, subCtx).slice(0, 1200),
        subCtx
      );
    } else if (sid === "qizheng-siyu") {
      const r = calculateQizhengOffline({
        solar_date: profileA.solar_date,
        time_str: profileA.time_str,
        latitude: profileA.latitude,
        longitude: profileA.longitude,
        timezone: profileA.timezone,
        dst_preference: profileA.dst_preference,
      });
      pushCard(sid, "七政四余（果老星宗）", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "western-astro") {
      const r = calculateWesternAstroOffline({
        solar_date: profileA.solar_date,
        time_str: profileA.time_str,
        latitude: profileA.latitude,
        longitude: profileA.longitude,
        timezone: profileA.timezone,
        dst_preference: profileA.dst_preference,
        transit_date: today,
      });
      pushCard(sid, "西洋占星（本命+流日行运）", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "vedic-core" || sid === "vedic-career" || sid === "vedic-love") {
      const r = calculateVedicChartOffline({
        solar_date: profileA.solar_date,
        time_str: profileA.time_str,
        latitude: profileA.latitude,
        longitude: profileA.longitude,
        timezone: profileA.timezone,
        dst_preference: profileA.dst_preference,
      });
      const subCtx = { chart_a: r.chart };
      const label =
        sid === "vedic-career"
          ? "吠陀事业十宫（Lahiri）"
          : sid === "vedic-love"
          ? "吠陀婚恋七宫（Lahiri）"
          : "印度吠陀占星（Lahiri）";
      pushCard(sid, label, formatChartDataChinese(sid, subCtx), subCtx);
    } else if (sid === "vedic-prashna") {
      const prashnaRes = castVedicPrashnaOffline({
        mode: calcInputs.vedicPrashna.mode,
        kp_number: calcInputs.vedicPrashna.mode === "kp249" ? validation.normalized!.kpNumber! : null,
        question: q,
        city: castCity,
        latitude: castLatitude,
        longitude: castLongitude,
        timestamp: timestampOpt,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
      });
      pushCard(
        sid,
        calcInputs.vedicPrashna.mode === "kp249" ? "印度 KP 1–249 报数卜卦" : "印度古典 Prashna 即时卜卦",
        formatChartDataChinese(sid, prashnaRes.contextJson),
        prashnaRes.contextJson
      );
    } else if (sid === "qimen-forecast") {
      const r = castDivinationOffline({
        skill_id: sid,
        question: q,
        purpose: calcInputs.qimen.purpose,
        cast_mode: calcInputs.qimen.mode,
        manual_input: calcInputs.qimen.mode === "number" ? calcInputs.qimen.manualInput : undefined,
        timestamp: timestampOpt,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
        seed: seedOverride,
      });
      pushCard(sid, "奇门遁甲", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "liuyao-divination") {
      const r = castDivinationOffline({
        skill_id: sid,
        question: q,
        intent: calcInputs.liuyao.intent,
        manual_input: calcInputs.liuyao.mode === "manual" ? calcInputs.liuyao.manualInput : undefined,
        timestamp: timestampOpt,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
        seed: seedOverride,
      });
      pushCard(sid, "六爻纳甲", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "meihua-yishu") {
      const r = castDivinationOffline({
        skill_id: sid,
        question: q,
        cast_mode: calcInputs.meihua.mode,
        manual_input:
          calcInputs.meihua.mode === "number" || calcInputs.meihua.mode === "text"
            ? calcInputs.meihua.manualInput
            : undefined,
        timestamp: timestampOpt,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
        seed: seedOverride,
      });
      pushCard(sid, "梅花易数", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "tarot") {
      const r = await drawTarotOffline(calcInputs.tarot.spread, undefined, {
        seed: seedOverride,
        timestamp: timestampOpt,
        castTimezone: effectiveCastTimezone,
        dstPreference: effectiveDstPreference,
      });
      const subCtx = {
        spread: r.spread_name,
        seed: r.seed,
        cast_time: r.cast_time,
        cast_timezone: r.cast_timezone,
        cast_utc_iso: r.cast_utc_iso,
        cards: r.cards,
      };
      pushCard(sid, "塔罗牌阵", formatChartDataChinese("tarot", subCtx), subCtx);
    } else if (sid === "xiuyao-hehun" && partnerProfile) {
      const r = calculateXiuyaoHehunOffline({
        profileA,
        profileB: partnerProfile,
        question: q,
      });
      pushCard(sid, "二十八宿宿曜合婚", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "vedic-synastry" && partnerProfile) {
      const chartA = calculateVedicChartOffline({
        solar_date: profileA.solar_date,
        time_str: profileA.time_str,
        latitude: profileA.latitude,
        longitude: profileA.longitude,
        timezone: profileA.timezone,
        dst_preference: profileA.dst_preference,
      }).chart;
      const chartB = calculateVedicChartOffline({
        solar_date: partnerProfile.solar_date,
        time_str: partnerProfile.time_str,
        latitude: partnerProfile.latitude,
        longitude: partnerProfile.longitude,
        timezone: partnerProfile.timezone,
        dst_preference: partnerProfile.dst_preference,
      }).chart;
      const subCtx = { mode: "synastry", chart_a: chartA, chart_b: chartB };
      const dstTag = (pref?: "earlier" | "later") =>
        pref === "earlier" ? " · 重叠第一次(夏令时)" : pref === "later" ? " · 重叠第二次(标准时)" : "";
      const sameNamePair = profileA.name.trim() === partnerProfile.name.trim();
      const labelA = sameNamePair ? `${profileA.name}（甲 · 档案 ${profileA.id.slice(-6)}）` : profileA.name;
      const labelB = sameNamePair
        ? `${partnerProfile.name}（乙 · 档案 ${partnerProfile.id.slice(-6)}）`
        : partnerProfile.name;
      const combinedZh = [
        `【甲方：${labelA}】`,
        `├出生参数：${profileA.solar_date} ${profileA.time_str} · ${profileA.city}（纬度 ${profileA.latitude.toFixed(2)}°，经度 ${profileA.longitude.toFixed(2)}° · 时区 ${profileA.timezone}${dstTag(profileA.dst_preference)}）`,
        formatChartDataChinese("vedic-core", { chart_a: chartA }),
        `【乙方：${labelB}】`,
        `├出生参数：${partnerProfile.solar_date} ${partnerProfile.time_str} · ${partnerProfile.city}（纬度 ${partnerProfile.latitude.toFixed(2)}°，经度 ${partnerProfile.longitude.toFixed(2)}° · 时区 ${partnerProfile.timezone}${dstTag(partnerProfile.dst_preference)}）`,
        formatChartDataChinese("vedic-core", { chart_a: chartB }),
      ].join("\n");
      pushCard(sid, "印度吠陀双人合盘", combinedZh, subCtx);
    } else if (sid === "zeri-huangli") {
      const zn = validation.normalized!.zeri!;
      const r = calculateZeriOffline({
        question: q,
        event_type: zn.eventType,
        start_date: zn.startDate,
        end_date: zn.endDate,
        strict: true,
      });
      pushCard(sid, "传统择日（黄道吉日）", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "xuankong-feixing") {
      const xn = validation.normalized!.xuankong!;
      const r = calculateXuankongOffline({
        question: q,
        period: xn.period,
        facing_mountain: xn.facingMountain,
        year: xn.annualYear,
        strict: true,
      });
      const baseText = formatChartDataChinese(sid, r.contextJson);
      const extraMetaLines = [
        xn.buildYear !== undefined ? `├实测落成/大修年份：${xn.buildYear}年（对应第 ${xn.period} 运）` : "",
        xn.compassDegree !== undefined ? `├实测罗盘向首度数：${xn.compassDegree}°` : "",
      ].filter(Boolean);
      const summary = extraMetaLines.length > 0 ? `${extraMetaLines.join("\n")}\n${baseText}` : baseText;
      pushCard(sid, "玄空飞星九宫", summary, r.contextJson);
    } else if (sid === "heluo-lishu") {
      const r = calculateHeluoOffline({ profile: profileA, question: q, target_year: anchorYear });
      pushCard(sid, "河洛理数", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "jinkoujue") {
      const r = castJinkoujueOffline({
        question: q,
        cast_mode: calcInputs.jinkoujue.mode,
        manual_input: calcInputs.jinkoujue.mode === "number" ? calcInputs.jinkoujue.manualInput : undefined,
        timestamp: timestampOpt,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
        seed: seedOverride,
      });
      pushCard(sid, "大六壬金口诀", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "lenormand") {
      const r = drawLenormandOffline({
        question: q,
        spread: calcInputs.lenormand.spread,
        seed: seedOverride,
        ...(timestampOpt || calcInputs.castAdvanced?.useCustomDateTime
          ? {
              timestamp: timestampOpt,
              cast_timezone: effectiveCastTimezone,
              dst_preference: effectiveDstPreference,
            }
          : {}),
      });
      pushCard(sid, "雷诺曼三牌", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "numerology") {
      const r = calculateNumerologyOffline({ profile: profileA, question: q, target_year: anchorYear });
      pushCard(sid, "生命灵数", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "mayan-tzolkin") {
      const r = calculateMayanTzolkinOffline({ profile: profileA, question: q });
      pushCard(sid, "玛雅 13 月亮历", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "human-design") {
      const r = calculateHumanDesignOffline({ profile: profileA, question: q });
      pushCard(sid, "人类图（Human Design）", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "xiaochengtu") {
      const r = castXiaochengtuOffline({
        question: q,
        cast_mode: calcInputs.xiaochengtu.mode,
        manual_input: calcInputs.xiaochengtu.mode === "manual" ? calcInputs.xiaochengtu.manualInput : undefined,
        timestamp: timestampOpt,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
        seed: seedOverride,
      });
      pushCard(sid, "周易小成图九宫", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "huangji-jingshi") {
      const r = calculateHuangjiJingshiOffline({
        target_year: validation.normalized!.huangjiYear!,
        question: q,
      });
      pushCard(sid, "皇极经世", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    } else if (sid === "yanqin") {
      const yqDate = calcInputs.yanqin.targetDate.trim() || undefined;
      const yqTime = calcInputs.yanqin.timeStr.trim() || undefined;
      const r = castYanqinOffline({
        question: q,
        target_date: yqDate,
        time_str: yqTime,
        timestamp: !yqDate && !yqTime ? timestampOpt : undefined,
        cast_timezone: effectiveCastTimezone,
        dst_preference: effectiveDstPreference,
      });
      pushCard(sid, "演禽（二十八宿）", formatChartDataChinese(sid, r.contextJson), r.contextJson);
    }
  }

  const reqs = getSelectionInputRequirements(selectedIds);
  const ctx: Record<string, unknown> = {
    school: "cross-system",
    target_date: `${tInfo.dateStr}（${tInfo.ganZhiYear}年 ${tInfo.ganZhiMonth}月 ${tInfo.ganZhiDay}日）`,
    systems_count: evidenceCards.length,
    evidence_cards: evidenceCards,
    ...(!manualOverrideMode && smartPlan
      ? {
          smart_cross_plan: {
            scenario_type: smartPlan.scenarioType,
            title: smartPlan.title,
            default_cross_mode: crossMode,
            missing_materials: smartPlan.missingMaterials,
          },
        }
      : {}),
  };

  const modeDisplay = CROSS_MODE_LABELS[crossMode] || "先分章再对照";
  const headerLines: string[] = [
    `## 跨术数多盘合参证据包（共联动 ${evidenceCards.length} 大体系 · ${modeDisplay}）`,
    "",
  ];
  // 仅在选中体系实际依赖本人出生资料时才展示本人档案（非生辰体系如风水/择日/纯占卜绝不混入无关生辰！）
  const fmtLatLon = (lat: number, lon: number) =>
    `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
  if (reqs.usesBirthDate) {
    const aSummary = reqs.usesBirthTime
      ? reqs.usesBirthCoords
        ? `${profileA.name}（${profileA.solar_date} ${profileA.time_str} · ${profileA.city} · ${fmtLatLon(profileA.latitude, profileA.longitude)} · ${profileA.timezone}）`
        : `${profileA.name}（${profileA.solar_date} ${profileA.time_str}）`
      : `${profileA.name}（公历 ${profileA.solar_date} · 仅用出生日期）`;
    headerLines.push(`- **甲方档案**：${aSummary}`);
  }
  if (reqs.usesPartner && partnerProfile) {
    const bSummary = reqs.usesPartnerTimeCoords
      ? `${partnerProfile.name}（${partnerProfile.solar_date} ${partnerProfile.time_str} · ${partnerProfile.city} · ${fmtLatLon(partnerProfile.latitude, partnerProfile.longitude)} · ${partnerProfile.timezone}）`
      : `${partnerProfile.name}（公历 ${partnerProfile.solar_date} · 仅用出生日期）`;
    headerLines.push(`- **乙方档案（仅限双人合盘分章使用）**：${bSummary}`);
  }
  headerLines.push(`- **锁定流日**：\`${tInfo.dateStr} ${tInfo.ganZhiDay}日\``);

  const offlineMd = [
    ...headerLines,
    "",
    ...evidenceCards.map((c, i) => {
      const header = c.chapter_title
        ? `### 分章 ${i + 1}：${c.chapter_title}（${c.system_name}）`
        : `### ${i + 1}. ${c.system_name}`;
      const metaLines = [
        c.time_scale_label ? `- **时间尺度**：${c.time_scale_label}` : "",
        c.responsibility ? `- **本分章职责**：${c.responsibility}` : "",
      ].filter(Boolean);
      return [header, ...metaLines, `${c.summary_zh.slice(0, 320)}…`].join("\n");
    }),
    "",
    "> 已在本地完成各体系独立离线排盘与证据锁定（不跨体系补数据，不预设结论）。切到 **「提示词」** 可复制 **分体系独立分析 + 各自古籍溯源 + 可选共识/分歧对照** 指令，或在 **「AI 解读」** 预览后调用个人 Key 模型。",
  ].join("\n");

  return { today, tInfo, evidenceCards, ctx, offlineMd };
}
