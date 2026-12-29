import type { BirthProfile } from "../../types";
import { parseStrictWallClock } from "../../utils/timezoneUtils";
import type { EngineResult } from "../chinese/jinkoujueEngine";

const SOLAR_SEALS = [
  { num: 1, name: "红龙", color: "红", power: "诞生 · 滋养 · 存在", glyph: "🐉" },
  { num: 2, name: "白风", color: "白", power: "灵性 · 沟通 · 呼吸", glyph: "🌬️" },
  { num: 3, name: "蓝夜", color: "蓝", power: "丰盛 · 梦想 · 直觉", glyph: "🌌" },
  { num: 4, name: "黄种子", color: "黄", power: "开花 · 觉知 · 目标", glyph: "🌱" },
  { num: 5, name: "红蛇", color: "红", power: "生命力 · 生存 · 本能", glyph: "🐍" },
  { num: 6, name: "白世界桥", color: "白", power: "跨越 · 机会 · 平衡", glyph: "🌉" },
  { num: 7, name: "蓝手", color: "蓝", power: "实现 · 疗愈 · 知识", glyph: "✋" },
  { num: 8, name: "黄星星", color: "黄", power: "优雅 · 美感 · 艺术", glyph: "✨" },
  { num: 9, name: "红月", color: "红", power: "净化 · 流动 · 宇宙之水", glyph: "🌙" },
  { num: 10, name: "白狗", color: "白", power: "爱 · 忠诚 · 真心", glyph: "🐕" },
  { num: 11, name: "蓝猴", color: "蓝", power: "魔力 · 玩乐 · 灵动", glyph: "🐒" },
  { num: 12, name: "黄人", color: "黄", power: "自由意志 · 智慧 · 影响", glyph: "🧭" },
  { num: 13, name: "红天行者", color: "红", power: "探索 · 觉醒 · 空间", glyph: "🚀" },
  { num: 14, name: "白巫师", color: "白", power: "永恒 · 接纳 · 施法", glyph: "🔮" },
  { num: 15, name: "蓝鹰", color: "蓝", power: "远见 · 洞察 · 创造", glyph: "🦅" },
  { num: 16, name: "黄战士", color: "黄", power: "智慧 · 提问 · 无畏", glyph: "🛡️" },
  { num: 17, name: "红地球", color: "红", power: "导航 · 同步 · 进化", glyph: "🌍" },
  { num: 18, name: "白镜", color: "白", power: "秩序 · 映照 · 无尽", glyph: "🪞" },
  { num: 19, name: "蓝风暴", color: "蓝", power: "蜕变 · 能量 · 催化", glyph: "🌪️" },
  { num: 20, name: "黄太阳", color: "黄", power: "开悟 · 生命 · 宇宙之火", glyph: "☀️" },
];

const GALACTIC_TONES = [
  { num: 1, name: "磁性", keyword: "合一 · 目标 · 吸引" },
  { num: 2, name: "月亮", keyword: "二元 · 挑战 · 稳定" },
  { num: 3, name: "电力", keyword: "激活 · 服务 · 连接" },
  { num: 4, name: "自我存在", keyword: "定义 · 形式 · 衡量" },
  { num: 5, name: "超频", keyword: "赋能 · 统御 · 绽放" },
  { num: 6, name: "韵律", keyword: "组织 · 平衡 · 节奏" },
  { num: 7, name: "共振", keyword: "调频 · 通道 · 启发" },
  { num: 8, name: "银河", keyword: "和谐 · 诚信 · 典范" },
  { num: 9, name: "太阳", keyword: "意图 · 实现 · 脉动" },
  { num: 10, name: "行星", keyword: "显化 · 完善 · 产出" },
  { num: 11, name: "光谱", keyword: "释放 · 消融 · 解放" },
  { num: 12, name: "水晶", keyword: "合作 · 奉献 · 普及" },
  { num: 13, name: "宇宙", keyword: "安住 · 超越 · 圆满" },
];

function getSeal(n: number) {
  const idx = (((n - 1) % 20) + 20) % 20;
  return SOLAR_SEALS[idx];
}

function getTone(n: number) {
  const idx = (((n - 1) % 13) + 13) % 13;
  return GALACTIC_TONES[idx];
}

// Dreamspell（荷西·阿圭列斯 13 月亮历 / lawoftime.org 标准）：
// 每年恒定计 365 日，不计公历闰日 2 月 29 日（0.0.Hunab Ku），确保历法基准完全对齐：
// 1987-07-26 = Kin 34，2012-12-21 = Kin 207，2013-07-26 = Kin 164，2024-07-26 = Kin 19。
const NON_LEAP_MONTH_STARTS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

function dreamspellSerialDay(y: number, m: number, d: number): number {
  const safeM = Math.max(1, Math.min(12, m));
  const effDay = safeM === 2 && d === 29 ? 28 : d;
  return y * 365 + NON_LEAP_MONTH_STARTS[safeM - 1] + effDay;
}

const DREAMSPELL_ANCHOR_SERIAL = dreamspellSerialDay(2012, 12, 21); // Kin 207 蓝水晶手

function computeKin(solarDate: string): { kin: number; isLeapDay: boolean } {
  const wall = parseStrictWallClock(solarDate, "12:00");
  if (!wall) {
    throw new Error(`玛雅历出生公历日期无效（${solarDate}），严禁静默归一化或回退默认日期。`);
  }
  const { year: sy, month: sm, day: sd } = wall;
  const isLeapDay = sm === 2 && sd === 29;
  const diffDays = dreamspellSerialDay(sy, sm, sd) - DREAMSPELL_ANCHOR_SERIAL;
  const kin = ((((207 - 1 + diffDays) % 260) + 260) % 260) + 1;
  return { kin, isLeapDay };
}

export function calculateMayanTzolkinOffline(params: {
  profile: BirthProfile;
  question: string;
}): EngineResult {
  const { kin, isLeapDay } = computeKin(params.profile.solar_date);
  const toneNum = ((kin - 1) % 13) + 1;
  const sealNum = ((kin - 1) % 20) + 1;

  const mainSeal = getSeal(sealNum);
  const mainTone = getTone(toneNum);

  // 波符（Wavespell）：本 13 天周期的第 1 天图腾
  const waveStartKin = kin - (toneNum - 1);
  const waveSeal = getSeal(((waveStartKin - 1) % 20) + 1);

  // 五大神谕（Dreamspell 标准算式）
  const guideOffsets: Record<number, number> = { 1: 0, 2: 12, 3: 4, 4: 16, 0: 8 };
  const guideSeal = getSeal(sealNum + guideOffsets[toneNum % 5]);
  const supportNum = (19 - sealNum + 20) % 20 || 20;
  const supportSeal = getSeal(supportNum);
  const challengeSeal = getSeal(sealNum + 10);
  const hiddenSeal = getSeal(21 - sealNum);
  const hiddenTone = getTone(14 - toneNum);

  const kinTitle = `Kin ${kin} · ${mainTone.name}的${mainSeal.name}`;

  const oracle = {
    main: { role: "主印记（核心本质）", label: `${mainTone.name}的${mainSeal.name}`, glyph: mainSeal.glyph, power: mainSeal.power },
    guide: { role: "指引力量（上方方向）", label: `${mainTone.name}的${guideSeal.name}`, glyph: guideSeal.glyph, power: guideSeal.power },
    support: { role: "支持力量（右侧助力）", label: `${mainTone.name}的${supportSeal.name}`, glyph: supportSeal.glyph, power: supportSeal.power },
    challenge: { role: "挑战力量（左侧拓展）", label: `${mainTone.name}的${challengeSeal.name}`, glyph: challengeSeal.glyph, power: challengeSeal.power },
    hidden: { role: "隐藏推动（下方潜能）", label: `${hiddenTone.name}的${hiddenSeal.name}`, glyph: hiddenSeal.glyph, power: hiddenSeal.power },
  };

  const contextJson: Record<string, unknown> = {
    system: "玛雅 13 月亮历（Tzolk'in 260 Kin）",
    school: "Dreamspell 13 Moon Calendar（荷西·阿圭列斯体系，闰日 2/29 记为 0.0.Hunab Ku 不计入 260 日循环；不同于传统玛雅长纪年 GMT 584283）",
    is_leap_day: isLeapDay,
    question: params.question,
    profile_name: params.profile.name,
    solar_date: params.profile.solar_date,
    kin,
    kin_title: kinTitle,
    tone: mainTone,
    seal: mainSeal,
    wavespell: `${waveSeal.name}波符（${waveSeal.power}）`,
    oracle,
  };

  const offlineMarkdown = [
    "### 玛雅 13 月亮历 · 星系印记与五大神谕",
    `- **出生日期**：${params.profile.solar_date}（${params.profile.name}）`,
    `- **星系印记**：${mainSeal.glyph} **${kinTitle}**`,
    `- **银河调性**：第 ${mainTone.num} 调性 · **${mainTone.name}**（${mainTone.keyword}）`,
    `- **所在波符**：${waveSeal.glyph} **${waveSeal.name}波符**（潜意识生命主题：${waveSeal.power}）`,
    "",
    "| 神谕方位 | 印记图腾 | 能量关键词 |",
    "| --- | --- | --- |",
    `| 上方 · 指引 | ${oracle.guide.glyph} **${oracle.guide.label}** | ${oracle.guide.power} |`,
    `| 中心 · 主印记 | ${oracle.main.glyph} **${oracle.main.label}** | ${oracle.main.power} |`,
    `| 右侧 · 支持 | ${oracle.support.glyph} **${oracle.support.label}** | ${oracle.support.power} |`,
    `| 左侧 · 挑战 | ${oracle.challenge.glyph} **${oracle.challenge.label}** | ${oracle.challenge.power} |`,
    `| 下方 · 隐藏推动 | ${oracle.hidden.glyph} **${oracle.hidden.label}** | ${oracle.hidden.power} |`,
    "",
    "> 提示：以上为本地离线玛雅星系印记盘，可点击上方「AI 深度解读」剖析个人天赋、合盘能量与流年印记共振。",
  ].join("\n");

  return { contextJson, offlineMarkdown };
}
