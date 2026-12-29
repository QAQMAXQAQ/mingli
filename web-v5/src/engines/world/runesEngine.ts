import type { DstPreference } from "../../types";
import type { EngineResult } from "../chinese/jinkoujueEngine";
import { createSeededRng, resolveCastMoment } from "../../utils/seededRandom";

export interface RuneStone {
  num: number;
  glyph: string;
  name: string;
  zh: string;
  aett: string;
  reversible: boolean;
  upright: string;
  reversed: string;
}

export const ELDER_FUTHARK_RUNES: RuneStone[] = [
  { num: 1, glyph: "ᚠ", name: "Fehu", zh: "财富符", aett: "弗雷家族", reversible: true, upright: "流动财富、丰收、新资源启动", reversed: "财务损耗、错失良机、贪多嚼不烂" },
  { num: 2, glyph: "ᚢ", name: "Uruz", zh: "原牛符", aett: "弗雷家族", reversible: true, upright: "强健体魄、原始生命力、突破瓶颈", reversed: "精力透支、动力不足、固执硬冲" },
  { num: 3, glyph: "ᚦ", name: "Thurisaz", zh: "荆棘符", aett: "弗雷家族", reversible: true, upright: "防卫反击、破冰契机、果断立界", reversed: "冲动招损、草率决策、潜在暗礁" },
  { num: 4, glyph: "ᚨ", name: "Ansuz", zh: "神谕符", aett: "弗雷家族", reversible: true, upright: "灵感智慧、贵人指点、顺畅沟通", reversed: "误解偏差、信息失真、沟通受阻" },
  { num: 5, glyph: "ᚱ", name: "Raidho", zh: "车轮符", aett: "弗雷家族", reversible: true, upright: "顺利推进、远行迁徙、节奏合拍", reversed: "行程延误、计划受阻、节奏紊乱" },
  { num: 6, glyph: "ᚲ", name: "Kenaz", zh: "火炬符", aett: "弗雷家族", reversible: true, upright: "明晰洞察、创意绽放、技艺精进", reversed: "思路受限、灵感枯竭、真相暂隐" },
  { num: 7, glyph: "ᚷ", name: "Gebo", zh: "赠礼符", aett: "弗雷家族", reversible: false, upright: "等价交换、双赢合作、缘分馈赠", reversed: "等价交换、双赢合作、缘分馈赠" },
  { num: 8, glyph: "ᚹ", name: "Wunjo", zh: "喜悦符", aett: "弗雷家族", reversible: true, upright: "和谐满足、团队同心、愿望达成", reversed: "短暂低落、期望过高、分歧待解" },
  { num: 9, glyph: "ᚺ", name: "Hagalaz", zh: "冰雹符", aett: "海姆达尔家族", reversible: false, upright: "突发剧变、打破旧局、浴火重生", reversed: "突发剧变、打破旧局、浴火重生" },
  { num: 10, glyph: "ᚾ", name: "Nauthiz", zh: "匮乏符", aett: "海姆达尔家族", reversible: true, upright: "必要磨砺、延迟满足、聚焦刚需", reversed: "急于求成、情绪焦虑、自我设限" },
  { num: 11, glyph: "ᛁ", name: "Isa", zh: "寒冰符", aett: "海姆达尔家族", reversible: false, upright: "暂停冻结、冷静沉淀、静观其变", reversed: "暂停冻结、冷静沉淀、静观其变" },
  { num: 12, glyph: "ᛃ", name: "Jera", zh: "丰年符", aett: "海姆达尔家族", reversible: false, upright: "水到渠成、季节轮回、收获善果", reversed: "水到渠成、季节轮回、收获善果" },
  { num: 13, glyph: "ᛇ", name: "Eihwaz", zh: "紫杉符", aett: "海姆达尔家族", reversible: false, upright: "韧性守护、穿越低谷、长远耐力", reversed: "韧性守护、穿越低谷、长远耐力" },
  { num: 14, glyph: "ᛈ", name: "Perthro", zh: "命运杯符", aett: "海姆达尔家族", reversible: true, upright: "隐藏机遇、命运转折、意外揭晓", reversed: "变数难测、秘密暴露、忌赌运气" },
  { num: 15, glyph: "ᛉ", name: "Algiz", zh: "麋鹿守护符", aett: "海姆达尔家族", reversible: true, upright: "强力庇护、直觉预警、化险为夷", reversed: "防线松懈、过度敏感、慎防轻信" },
  { num: 16, glyph: "ᛊ", name: "Sowilo", zh: "太阳符", aett: "海姆达尔家族", reversible: false, upright: "光明胜利、元气满满、目标明朗", reversed: "光明胜利、元气满满、目标明朗" },
  { num: 17, glyph: "ᛏ", name: "Tiwaz", zh: "战神符", aett: "提尔家族", reversible: true, upright: "公正胜利、意志坚定、勇于担当", reversed: "斗志受挫、僵持不下、判断失衡" },
  { num: 18, glyph: "ᛒ", name: "Berkano", zh: "桦树符", aett: "提尔家族", reversible: true, upright: "滋养新生、项目孕育、温柔成长", reversed: "成长缓慢、家庭琐事、需耐心培育" },
  { num: 19, glyph: "ᛖ", name: "Ehwaz", zh: "骏马符", aett: "提尔家族", reversible: true, upright: "默契协作、稳步前进、信任伙伴", reversed: "配合失调、急躁冒进、渴望变动" },
  { num: 20, glyph: "ᛗ", name: "Mannaz", zh: "人本符", aett: "提尔家族", reversible: true, upright: "自我觉察、社群互助、理性协作", reversed: "孤立疏离、固执己见、人际隔阂" },
  { num: 21, glyph: "ᛚ", name: "Laguz", zh: "水流符", aett: "提尔家族", reversible: true, upright: "顺势而行、直觉敏锐、情感流动", reversed: "情绪泛滥、逃避现实、缺乏方向" },
  { num: 22, glyph: "ᛜ", name: "Ingwaz", zh: "丰饶种子符", aett: "提尔家族", reversible: false, upright: "蓄势待发、阶段圆满、内在蜕变", reversed: "蓄势待发、阶段圆满、内在蜕变" },
  { num: 23, glyph: "ᛞ", name: "Dagaz", zh: "破晓符", aett: "提尔家族", reversible: false, upright: "黎明觉醒、重大转机、豁然开朗", reversed: "黎明觉醒、重大转机、豁然开朗" },
  { num: 24, glyph: "ᛟ", name: "Othala", zh: "祖产符", aett: "提尔家族", reversible: true, upright: "家族根基、不动产、传承与归属", reversed: "旧习束缚、产权争议、需要断舍离" },
];

const RUNE_SPREADS: Record<string, { label: string; positions: string[] }> = {
  single: { label: "单符神谕（当下核心指引）", positions: ["核心神谕"] },
  three: { label: "诺恩三女神时间流", positions: ["过去（乌尔德）", "现在（薇儿丹蒂）", "未来（诗蔻蒂）"] },
  five: { label: "奥丁五符十字阵", positions: ["现状核心", "内在挑战", "过往根源", "隐藏助力", "最终走向"] },
};

function secureShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  const rand = new Uint32Array(copy.length);
  crypto.getRandomValues(rand);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = rand[i] % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function secureBit(): boolean {
  const arr = new Uint8Array(1);
  crypto.getRandomValues(arr);
  return (arr[0] & 1) === 1;
}

let lastRuneSig = "";

export function castRunesOffline(params: {
  question: string;
  spread?: "single" | "three" | "five";
  seed?: number;
  timestamp?: string;
  cast_timezone?: string;
  dst_preference?: DstPreference;
}): EngineResult {
  const spreadKey = params.spread || "three";
  const meta = RUNE_SPREADS[spreadKey] || RUNE_SPREADS.three;
  const count = meta.positions.length;
  const hasCastTime =
    params.timestamp !== undefined ||
    params.cast_timezone !== undefined ||
    params.dst_preference !== undefined;
  const cm = hasCastTime
    ? resolveCastMoment({
        timestamp: params.timestamp,
        castTimezone: params.cast_timezone,
        dstPreference: params.dst_preference,
      })
    : null;

  let drawn: Array<Omit<RuneStone, "reversed"> & { position: string; reversed: boolean; orientation: string; meaning: string }> = [];

  if (typeof params.seed === "number") {
    const rng = createSeededRng(params.seed);
    const picked = rng.shuffle(ELDER_FUTHARK_RUNES).slice(0, count);
    drawn = picked.map((r, idx) => {
      const isRev = r.reversible ? rng.nextBit() === 1 : false;
      return {
        ...r,
        position: meta.positions[idx],
        reversed: isRev,
        orientation: !r.reversible ? "对称正位" : isRev ? "逆位" : "正位",
        meaning: isRev ? r.reversed : r.upright,
      };
    });
  } else {
    let sig = "";
    let tries = 0;

    do {
      const picked = secureShuffle(ELDER_FUTHARK_RUNES).slice(0, count);
      drawn = picked.map((r, idx) => {
        const isRev = r.reversible ? secureBit() : false;
        return {
          ...r,
          position: meta.positions[idx],
          reversed: isRev,
          orientation: !r.reversible ? "对称正位" : isRev ? "逆位" : "正位",
          meaning: isRev ? r.reversed : r.upright,
        };
      });
      sig = drawn.map((d) => `${d.num}:${d.reversed ? 1 : 0}`).join(",");
      tries += 1;
    } while (sig === lastRuneSig && tries < 6);
    lastRuneSig = sig;
  }

  const contextJson: Record<string, unknown> = {
    system: "北欧卢恩符文（24 古弗萨克）",
    question: params.question,
    ...(cm ? { cast_time: cm.timeStr, cast_timezone: cm.castTimezone, cast_utc_iso: cm.utcIso } : {}),
    spread_key: spreadKey,
    spread: meta.label,
    runes: drawn,
  };

  const offlineMarkdown = [
    `### 北欧卢恩符文 · ${meta.label}`,
    "",
    "| 符位 | 符文 | 中文名 | 正逆位 | 核心神谕含义 |",
    "| --- | :---: | --- | :---: | --- |",
    ...drawn.map(
      (r) => `| ${r.position} | **${r.glyph}** | ${r.zh}（${r.aett}） | ${r.orientation} | ${r.meaning} |`
    ),
    "",
    "> 提示：24 古弗萨克符文包含 8 枚天然对称无逆位符文；可点击上方「AI 深度解读」结合三大家族能量与所问事项展开细解。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
