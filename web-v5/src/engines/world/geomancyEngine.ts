import type { DstPreference } from "../../types";
import type { EngineResult } from "../chinese/jinkoujueEngine";
import { createSeededRng, resolveCastMoment } from "../../utils/seededRandom";

export interface GeomancyFigure {
  bits: [number, number, number, number]; // 1 = 单点(奇), 0 = 双点(偶)
  zh: string;
  element: string;
  planet: string;
  polarity: "吉" | "中" | "凶";
  meaning: string;
}

// 中世纪地占术经典 16 符象（键为 4 行奇偶位：1=●，0=● ●）
const GEOMANCY_FIGURES: Record<string, GeomancyFigure> = {
  "1111": { bits: [1, 1, 1, 1], zh: "道路（Via）", element: "水", planet: "月亮", polarity: "中", meaning: "变动、旅程、独自前行、快速转化" },
  "0000": { bits: [0, 0, 0, 0], zh: "众人（Populus）", element: "水", planet: "月亮", polarity: "中", meaning: "群体、顺应大势、镜面反射、缺乏主动性" },
  "0110": { bits: [0, 1, 1, 0], zh: "结合（Conjunctio）", element: "风", planet: "水星", polarity: "吉", meaning: "重逢、合作签约、资源汇合、找回失物" },
  "1001": { bits: [1, 0, 0, 1], zh: "牢狱（Carcer）", element: "土", planet: "土星", polarity: "凶", meaning: "受限、延迟、固守现状、需耐心破局" },
  "0011": { bits: [0, 0, 1, 1], zh: "大吉（Fortuna Major）", element: "火", planet: "太阳", polarity: "吉", meaning: "强大庇佑、内在实力凸显、长久成功" },
  "1100": { bits: [1, 1, 0, 0], zh: "小吉（Fortuna Minor）", element: "火", planet: "太阳", polarity: "吉", meaning: "外援相助、短期突破、宜速战速决" },
  "0101": { bits: [0, 1, 0, 1], zh: "获得（Acquisitio）", element: "风", planet: "木星", polarity: "吉", meaning: "进财获益、达成所愿、资源增长" },
  "1010": { bits: [1, 0, 1, 0], zh: "失去（Amissio）", element: "土", planet: "金星", polarity: "凶", meaning: "支出损耗、放手止损、感情或财物流出" },
  "1000": { bits: [1, 0, 0, 0], zh: "欢喜（Laetitia）", element: "风", planet: "木星", polarity: "吉", meaning: "喜悦升迁、好消息降临、向上生长" },
  "0001": { bits: [0, 0, 0, 1], zh: "悲伤（Tristitia）", element: "土", planet: "土星", polarity: "凶", meaning: "沉重压抑、考验耐力、宜沉潜夯实根基" },
  "1101": { bits: [1, 1, 0, 1], zh: "少年（Puer）", element: "火", planet: "火星", polarity: "中", meaning: "冲劲果敢、行动力强、须防鲁莽争执" },
  "1011": { bits: [1, 0, 1, 1], zh: "少女（Puella）", element: "水", planet: "金星", polarity: "吉", meaning: "和谐优雅、人缘美满、柔和化解冲突" },
  "0010": { bits: [0, 0, 1, 0], zh: "纯白（Albus）", element: "水", planet: "水星", polarity: "吉", meaning: "清明智慧、和平妥善、利文书与学习" },
  "0100": { bits: [0, 1, 0, 0], zh: "赤红（Rubeus）", element: "火", planet: "火星", polarity: "凶", meaning: "激烈冲突、反转警示、反常条件下有利" },
  "0111": { bits: [0, 1, 1, 1], zh: "龙头（Caput Draconis）", element: "土", planet: "北交点", polarity: "吉", meaning: "良性开端、入口通道、向上突破契机" },
  "1110": { bits: [1, 1, 1, 0], zh: "龙尾（Cauda Draconis）", element: "火", planet: "南交点", polarity: "凶", meaning: "阶段收尾、告别旧局、宜了结而非新开" },
};

function bitsKey(bits: [number, number, number, number]): string {
  return bits.join("");
}

function getFigure(bits: [number, number, number, number]): GeomancyFigure {
  return GEOMANCY_FIGURES[bitsKey(bits)] || GEOMANCY_FIGURES["1111"];
}

function addFigures(a: GeomancyFigure, b: GeomancyFigure): GeomancyFigure {
  // 地占术相加规则：奇+奇=偶(0)，偶+偶=偶(0)，奇+偶=奇(1)（即按位异或）
  const next: [number, number, number, number] = [
    (a.bits[0] + b.bits[0]) % 2,
    (a.bits[1] + b.bits[1]) % 2,
    (a.bits[2] + b.bits[2]) % 2,
    (a.bits[3] + b.bits[3]) % 2,
  ];
  return getFigure(next);
}

function randomMotherBits(): [number, number, number, number] {
  const buf = new Uint8Array(4);
  crypto.getRandomValues(buf);
  return [buf[0] & 1, buf[1] & 1, buf[2] & 1, buf[3] & 1];
}

function renderDots(bits: [number, number, number, number]): string {
  return bits.map((b) => (b === 1 ? "●" : "●●")).join(" / ");
}

let lastGeoSig = "";

export function castGeomancyOffline(params: {
  question: string;
  seed?: number;
  timestamp?: string;
  cast_timezone?: string;
  dst_preference?: DstPreference;
}): EngineResult {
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
  // 1. 生成四母（Mothers 1..4），传 seed 时严格确定性，未传时带防连续重复
  let mBits: Array<[number, number, number, number]> = [];
  if (typeof params.seed === "number") {
    const rng = createSeededRng(params.seed);
    const nextMother = (): [number, number, number, number] => [
      rng.nextBit(),
      rng.nextBit(),
      rng.nextBit(),
      rng.nextBit(),
    ];
    mBits = [nextMother(), nextMother(), nextMother(), nextMother()];
  } else {
    let tries = 0;
    do {
      mBits = [randomMotherBits(), randomMotherBits(), randomMotherBits(), randomMotherBits()];
      tries += 1;
    } while (mBits.map(bitsKey).join("-") === lastGeoSig && tries < 6);
    lastGeoSig = mBits.map(bitsKey).join("-");
  }

  const mothers = mBits.map(getFigure);

  // 2. 四母横读转置得四女（Daughters 5..8）
  const daughters: GeomancyFigure[] = [0, 1, 2, 3].map((row) =>
    getFigure([
      mothers[0].bits[row],
      mothers[1].bits[row],
      mothers[2].bits[row],
      mothers[3].bits[row],
    ])
  );

  // 3. 两两相加得四侄（Nieces 9..12）
  const nieces: GeomancyFigure[] = [
    addFigures(mothers[0], mothers[1]),
    addFigures(mothers[2], mothers[3]),
    addFigures(daughters[0], daughters[1]),
    addFigures(daughters[2], daughters[3]),
  ];

  // 4. 两证人（右证人 = 侄1+侄2，左证人 = 侄3+侄4）
  const rightWitness = addFigures(nieces[0], nieces[1]);
  const leftWitness = addFigures(nieces[2], nieces[3]);

  // 5. 法官（Judge = 右证人 + 左证人）
  const judge = addFigures(rightWitness, leftWitness);

  // 6. 调解人（Reconciler = 法官 + 第一母）
  const reconciler = addFigures(judge, mothers[0]);

  const serialize = (role: string, fig: GeomancyFigure) => ({
    role,
    zh: fig.zh,
    element: fig.element,
    planet: fig.planet,
    polarity: fig.polarity,
    meaning: fig.meaning,
    bits: fig.bits,
    dots: renderDots(fig.bits),
  });

  const shield = {
    mothers: mothers.map((f, i) => serialize(`第 ${i + 1} 母`, f)),
    daughters: daughters.map((f, i) => serialize(`第 ${i + 1} 女`, f)),
    nieces: nieces.map((f, i) => serialize(`第 ${i + 1} 侄`, f)),
    right_witness: serialize("右证人（问卜方）", rightWitness),
    left_witness: serialize("左证人（所问事）", leftWitness),
    judge: serialize("法官（核心终断）", judge),
    reconciler: serialize("调解人（补充转机）", reconciler),
  };

  const contextJson: Record<string, unknown> = {
    system: "中世纪地占术（15 位完整盾牌盘）",
    question: params.question,
    ...(cm ? { cast_time: cm.timeStr, cast_timezone: cm.castTimezone, cast_utc_iso: cm.utcIso } : {}),
    shield,
  };

  const offlineMarkdown = [
    "### 中世纪地占术 · 15 位完整盾牌盘",
    `- **法官终断**：**${judge.zh}**（${judge.polarity} · ${judge.element}象 · ${judge.planet}）— ${judge.meaning}`,
    `- **调解人提示**：**${reconciler.zh}**（${reconciler.polarity}）— ${reconciler.meaning}`,
    "",
    "| 盾牌层级 | 符象名称 | 点阵（火/风/水/土） | 属性 | 象意 |",
    "| --- | --- | --- | :---: | --- |",
    `| 右证人（问卜方） | **${rightWitness.zh}** | ${renderDots(rightWitness.bits)} | ${rightWitness.polarity} | ${rightWitness.meaning} |`,
    `| 左证人（所问事） | **${leftWitness.zh}** | ${renderDots(leftWitness.bits)} | ${leftWitness.polarity} | ${leftWitness.meaning} |`,
    `| 法官（核心结论） | **${judge.zh}** | ${renderDots(judge.bits)} | ${judge.polarity} | ${judge.meaning} |`,
    `| 调解人（破局点） | **${reconciler.zh}** | ${renderDots(reconciler.bits)} | ${reconciler.polarity} | ${reconciler.meaning} |`,
    "",
    `- **四母**：${mothers.map((f) => f.zh.split("（")[0]).join(" · ")}`,
    `- **四女**：${daughters.map((f) => f.zh.split("（")[0]).join(" · ")}`,
    `- **四侄**：${nieces.map((f) => f.zh.split("（")[0]).join(" · ")}`,
    "",
    "> 提示：地占术由四母推演至法官与调解人，逻辑严密；可点击上方「AI 深度解读」做完整的宫位与行动力精断。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
