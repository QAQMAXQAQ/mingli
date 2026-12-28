import { Solar } from "lunar-javascript";
import type { BirthProfile } from "../../types";
import type { EngineResult } from "./jinkoujueEngine";

// 扬雄《太玄经》干支太玄数：甲己子午九，乙庚丑未八，丙辛寅申七，丁壬卯酉六，戊癸辰戌五，巳亥属四
const TAIXUAN_NUM: Record<string, number> = {
  甲: 9, 己: 9, 子: 9, 午: 9,
  乙: 8, 庚: 8, 丑: 8, 未: 8,
  丙: 7, 辛: 7, 寅: 7, 申: 7,
  丁: 6, 壬: 6, 卯: 6, 酉: 6,
  戊: 5, 癸: 5, 辰: 5, 戌: 5,
  巳: 4, 亥: 4,
};

// 先天八卦：乾1 兑2 离3 震4 巽5 坎6 艮7 坤8
const XIANTIAN_BAGUA = [
  { num: 1, name: "乾", symbol: "☰", yangCount: 3, yinCount: 0, wx: "金" },
  { num: 2, name: "兑", symbol: "☱", yangCount: 2, yinCount: 1, wx: "金" },
  { num: 3, name: "离", symbol: "☲", yangCount: 2, yinCount: 1, wx: "火" },
  { num: 4, name: "震", symbol: "☳", yangCount: 1, yinCount: 2, wx: "木" },
  { num: 5, name: "巽", symbol: "☴", yangCount: 2, yinCount: 1, wx: "木" },
  { num: 6, name: "坎", symbol: "☵", yangCount: 1, yinCount: 2, wx: "水" },
  { num: 7, name: "艮", symbol: "☶", yangCount: 1, yinCount: 2, wx: "土" },
  { num: 8, name: "坤", symbol: "☷", yangCount: 0, yinCount: 3, wx: "土" },
];

function parseDateTime(solarDate: string, timeStr: string) {
  const [y, m, d] = solarDate.split("-").map(Number);
  const [hh, mm] = (timeStr || "12:00").split(":").map(Number);
  return {
    y: Number.isFinite(y) ? y : 1995,
    m: Number.isFinite(m) ? m : 6,
    d: Number.isFinite(d) ? d : 15,
    hh: Number.isFinite(hh) ? hh : 12,
    mm: Number.isFinite(mm) ? mm : 0,
  };
}

export function calculateHuangjiGuiceOffline(params: {
  profile: BirthProfile;
  question: string;
}): EngineResult {
  const { y, m, d, hh, mm } = parseDateTime(params.profile.solar_date, params.profile.time_str);
  const solar = Solar.fromYmdHms(y, m, d, hh, mm, 0);
  const ec = solar.getLunar().getEightChar();

  const pillars = [
    { label: "年柱", gz: ec.getYear() },
    { label: "月柱", gz: ec.getMonth() },
    { label: "日柱", gz: ec.getDay() },
    { label: "时柱", gz: ec.getTime() },
  ].map((p) => {
    const stem = p.gz.charAt(0);
    const branch = p.gz.charAt(1);
    const sNum = TAIXUAN_NUM[stem] || 5;
    const bNum = TAIXUAN_NUM[branch] || 5;
    return {
      ...p,
      stem,
      branch,
      stem_taixuan: sNum,
      branch_taixuan: bNum,
      pillar_sum: sNum + bNum,
    };
  });

  // 天干太玄总和为天数（体数基准），地支太玄总和为地数（用数基准）
  const heavenSum = pillars.reduce((s, p) => s + p.stem_taixuan, 0);
  const earthSum = pillars.reduce((s, p) => s + p.branch_taixuan, 0);
  const totalTaixuan = heavenSum + earthSum;

  // 先天八卦起体卦（上卦由天数 mod 8）与用卦（下卦由地数 mod 8）
  const upperGua = XIANTIAN_BAGUA[((heavenSum - 1) % 8 + 8) % 8];
  const lowerGua = XIANTIAN_BAGUA[((earthSum - 1) % 8 + 8) % 8];
  const totalYangYao = upperGua.yangCount + lowerGua.yangCount;
  const totalYinYao = upperGua.yinCount + lowerGua.yinCount;

  // 《周易·系辞》大衍策数：乾之策二百一十六（老阳 36 × 6），坤之策百四十有四（老阴 24 × 6）
  // 轨数：阳爻轨 128、阴爻轨 112（邵子先天轨策常用比例，阳策 36 / 阴策 24）
  const ceShu = totalYangYao * 36 + totalYinYao * 24;
  const guiShu = totalYangYao * 128 + totalYinYao * 112;
  // 四柱太玄综合策（以千百十个位对应年/月/日/时基数，标明为太玄大衍合参）
  const baseNumber =
    pillars[0].pillar_sum * 1000 +
    pillars[1].pillar_sum * 100 +
    pillars[2].pillar_sum * 10 +
    pillars[3].pillar_sum;

  const guaName = `${upperGua.name}上${lowerGua.name}下（${upperGua.symbol}${lowerGua.symbol}）`;
  const sizhu = pillars.map((p) => p.gz).join(" ");

  const summaryZh = [
    `【皇极轨策（太玄大衍数）】生辰：${params.profile.solar_date} ${params.profile.time_str}（四柱：${sizhu}）`,
    `太玄数：天干天数=${heavenSum}，地支地数=${earthSum}，总太玄数=${totalTaixuan}（${pillars.map((p) => `${p.label}${p.gz}=${p.stem_taixuan}+${p.branch_taixuan}`).join("｜")}）`,
    `先天轨策卦：${guaName}（阳爻${totalYangYao}·阴爻${totalYinYao}）｜大衍策数=${ceShu}策｜轨数=${guiShu}｜四柱合成基数=${baseNumber}`,
    `文献缺口说明：明清《声音唱和图》古音三十六字母/四声反切全表未内置（避免伪造古音表），当前严格依据扬雄太玄数与《系辞》大衍策数推演。`,
  ].join("\n");

  const offlineMarkdown = [
    `## 皇极轨策 · 太玄大衍数排盘`,
    ``,
    `- **四柱干支**：\`${sizhu}\`（公历 ${params.profile.solar_date} ${params.profile.time_str}）`,
    `- **天干太玄总和（天数）**：${heavenSum} → 上卦 **${upperGua.name} ${upperGua.symbol}**（${upperGua.wx}）`,
    `- **地支太玄总和（地数）**：${earthSum} → 下卦 **${lowerGua.name} ${lowerGua.symbol}**（${lowerGua.wx}）`,
    `- **大衍策数**：阳爻 ${totalYangYao} × 36 + 阴爻 ${totalYinYao} × 24 = **${ceShu} 策**`,
    `- **轨数**：阳爻 ${totalYangYao} × 128 + 阴爻 ${totalYinYao} × 112 = **${guiShu} 轨**`,
    `- **四柱太玄基数**：\`${baseNumber}\``,
    ``,
    `### 四柱太玄拆解`,
    `| 柱位 | 干支 | 天干太玄数 | 地支太玄数 | 柱合计 |`,
    `|---|---|---|---|---|`,
    ...pillars.map((p) => `| ${p.label} | ${p.gz} | ${p.stem_taixuan} | ${p.branch_taixuan} | ${p.pillar_sum} |`),
    ``,
    `> 文献透明度说明：本模块采用经公开文献验证的扬雄太玄干支数与《周易·系辞》大衍轨策公式计算；明清《皇极经世·声音唱和图》古音反切全表未内置，已明确标缺，绝不伪造声韵表。`,
  ].join("\n");

  return {
    contextJson: {
      system: "huangji-guice",
      system_name: "皇极轨策",
      school: "太玄干支数 + 《系辞》大衍轨策数",
      sizhu,
      pillars,
      heaven_sum: heavenSum,
      earth_sum: earthSum,
      total_taixuan: totalTaixuan,
      upper_gua: upperGua,
      lower_gua: lowerGua,
      yang_yao: totalYangYao,
      yin_yao: totalYinYao,
      ce_shu: ceShu,
      gui_shu: guiShu,
      base_number: baseNumber,
      classic_gap: "未内置《声音唱和图》古音三十六字母反切全表（避免伪造古音表）",
      question: params.question,
      summary_zh: summaryZh,
    },
    offlineMarkdown,
  };
}
