import { Solar } from "lunar-javascript";
import type { EngineResult } from "./jinkoujueEngine";

// 常用高频测字汉字康熙笔画参考表（按笔画分组构建，零重复键；未收录字明确标缺，不编造笔画）
const KANGXI_GROUPS: Array<[number, string]> = [
  [1, "一乙"],
  [2, "二人入八几刀力十卜又"],
  [3, "三上下久凡口土士夕大女子寸小山川工己干才"],
  [4, "不中丹之五井仁今元公六内分化升午友反天太夫少引心手文方日月木水火王"],
  [5, "世主仙代令以出功加北半去古句可右四外失平必正永玉生用田白目石立民本司巧"],
  [6, "交亦休光全共再冲合吉同名向回因地在多好如存守安年收早曲有朱次此死百竹米羊老考耳自至行西羽"],
  [7, "成江亨位住何余作你利别助君否含吴告坐壮妙妥孝完宏局希序延弄形忍志忘忙戒我改攻更材村杜李求灾秀究系良见走足身车步言辰初"],
  [8, "事佩来找忠快扶技决沉沙没东佳依侣促保具典制刻协味命和固奇尚居幸承政明易松林果欣武炎知社空表金长门雨青非虎"],
  [9, "建亮信宣思星春昭科秋省祈盈重美贞计革音风飞食首香面泰"],
  [10, "气员花财修兼刚城家容师展峰恒恩时晋洁洪活流珍真眠益秘笑素航配酒针高鬼马骨破神祖祝起贡"],
  [11, "众启处健商国堂崇敏望梅研章细终许访设货贪迎近返邦野鱼鹿麦闭问雪顶"],
  [12, "劳买创博善喜富尊强景智朝期杰涵渊清现理登盛程童策结翔胜能评词贵费贺越述量钧钦闲间闷防雄雅集雯云黄黑"],
  [13, "乱义圆想意感敬新业照熙爱盟睦经群裕解试诗话详资路载阻附雷预颂鼓鼎"],
  [14, "华境梦实寿畅荣歌温源瑞硕碧端精维绿聚诚语豪貌轻透逐递途通速造逢连铭银闻阁降限需齐鸣凤"],
  [15, "乐养剑庆毅满德慧瑶莹落著论贤质赋赏赐趣踏辉部郭院除锋锐震黎"],
  [16, "机运亲兴战晓润潮燕瑾颖融衡诺谋谐遇遍道都醒钱钢锦阴陆陈陶陷龙龟静霍霖雕"],
  [17, "戏声应择聪联莲繁谦谢赛遥阳阶隆霜霞鲜鸿钟"],
  [18, "医丰礼谨镇颜题骑"],
  [19, "愿稳绘辞迁选遗赠镜难韵鹏"],
  [20, "宝继耀腾蓝藏觉译赢避释露"],
  [21, "续艺跃铁险随魔鹤"],
  [22, "权欢边铸隐"],
  [23, "体变验麟"],
  [24, "灵鹰"],
  [25, "观"],
  [26, "赞"],
];

const KANGXI_STROKES: Record<string, number> = {};
for (const [strokes, chars] of KANGXI_GROUPS) {
  for (const ch of chars) {
    KANGXI_STROKES[ch] = strokes;
  }
}

const BAGUA_NAMES = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
const BAGUA_SYMBOLS = ["☰", "☱", "☲", "☳", "☴", "☵", "☶", "☷"];
const BAGUA_WX = ["金", "金", "火", "木", "木", "水", "土", "土"];

const CEZI_TEN_METHODS = [
  "装头（加部首于上）",
  "接脚（添部首于下）",
  "穿心（从字中剖入）",
  "包笼（外框涵纳之象）",
  "破解（拆字成部件观象）",
  "添笔（加一笔成新字）",
  "减笔（去一笔成新字）",
  "对关（取首尾字形关合）",
  "摘字（摘取关键偏旁直断）",
  "观梅（兼取当时日辰方位外应）",
];

function strokeToWuxing(strokes: number): string {
  const tail = strokes % 10;
  if (tail === 1 || tail === 2) return "木";
  if (tail === 3 || tail === 4) return "火";
  if (tail === 5 || tail === 6) return "土";
  if (tail === 7 || tail === 8) return "金";
  return "水";
}

export function castCeziOffline(params: {
  characters: string;
  question: string;
  timestamp?: string;
}): EngineResult {
  const cleaned = (params.characters || "").replace(/[^\u4e00-\u9fff]/g, "").slice(0, 4);
  const chars = cleaned.length > 0 ? cleaned.split("") : ["吉"];

  const now = params.timestamp ? new Date(params.timestamp) : new Date();
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const solar = Solar.fromYmdHms(
    safeNow.getFullYear(),
    safeNow.getMonth() + 1,
    safeNow.getDate(),
    safeNow.getHours(),
    safeNow.getMinutes(),
    safeNow.getSeconds()
  );
  const ec = solar.getLunar().getEightChar();
  const sizhu = `${ec.getYear()} ${ec.getMonth()} ${ec.getDay()} ${ec.getTime()}`;
  const hourBranchNum = Math.floor(((safeNow.getHours() + 1) % 24) / 2) + 1; // 1..12

  const charDetails = chars.map((ch) => {
    const known = KANGXI_STROKES[ch];
    const verified = typeof known === "number";
    const strokes = verified ? known : null;
    return {
      char: ch,
      kangxi_strokes: strokes,
      stroke_verified: verified,
      wuxing: strokes ? strokeToWuxing(strokes) : "未核定（未内置该字康熙笔画）",
    };
  });

  const allVerified = charDetails.every((c) => c.stroke_verified && c.kangxi_strokes !== null);
  const verifiedTotal = charDetails.reduce((s, c) => s + (c.kangxi_strokes || 0), 0);

  let meihuaMapping: {
    available: boolean;
    upper_gua?: string;
    lower_gua?: string;
    moving_line?: number;
    note: string;
  };

  if (allVerified && verifiedTotal > 0) {
    const mid = Math.max(1, Math.floor(charDetails.length / 2));
    const upperNum =
      charDetails.length === 1
        ? charDetails[0].kangxi_strokes!
        : charDetails.slice(0, mid).reduce((s, c) => s + (c.kangxi_strokes || 0), 0);
    const lowerNum =
      charDetails.length === 1
        ? hourBranchNum
        : charDetails.slice(mid).reduce((s, c) => s + (c.kangxi_strokes || 0), 0);
    const uIdx = ((upperNum - 1) % 8 + 8) % 8;
    const lIdx = ((lowerNum - 1) % 8 + 8) % 8;
    const mov = ((upperNum + lowerNum + hourBranchNum - 1) % 6 + 6) % 6 + 1;
    meihuaMapping = {
      available: true,
      upper_gua: `${BAGUA_NAMES[uIdx]}${BAGUA_SYMBOLS[uIdx]}（${BAGUA_WX[uIdx]}）`,
      lower_gua: `${BAGUA_NAMES[lIdx]}${BAGUA_SYMBOLS[lIdx]}（${BAGUA_WX[lIdx]}）`,
      moving_line: mov,
      note:
        charDetails.length === 1
          ? `单字以笔画数(${upperNum})为上卦、时辰序(${hourBranchNum})为下卦，合时辰取第${mov}爻动`
          : `多字前后分上下卦(${upperNum}/${lowerNum})，合时辰序(${hourBranchNum})取第${mov}爻动`,
    };
  } else {
    meihuaMapping = {
      available: false,
      note: "所测汉字包含未内置康熙笔画的生僻字，为避免伪造笔画数，跳过自动起卦，请直接依字形结构与程省十法拆字。",
    };
  }

  const timeStr = `${safeNow.getFullYear()}-${String(safeNow.getMonth() + 1).padStart(2, "0")}-${String(safeNow.getDate()).padStart(2, "0")} ${String(safeNow.getHours()).padStart(2, "0")}:${String(safeNow.getMinutes()).padStart(2, "0")}`;

  const summaryZh = [
    `【传统测字 · 程省十法与梅花字占】所测汉字：「${chars.join("")}」｜占时：${timeStr}（四柱：${sizhu}）`,
    `逐字信息：${charDetails.map((c) => `「${c.char}」${c.stroke_verified ? `${c.kangxi_strokes}画·${c.wuxing}` : "康熙笔画待核"}`).join("；")}`,
    meihuaMapping.available
      ? `梅花字卦：上卦${meihuaMapping.upper_gua} · 下卦${meihuaMapping.lower_gua} · 动爻第${meihuaMapping.moving_line}爻（${meihuaMapping.note}）`
      : `梅花字卦：${meihuaMapping.note}`,
    `拆字法则依据：程省《测字秘牒》十法（装头、接脚、穿心、包笼、破解、添笔、减笔、对关、摘字、观梅）。`,
  ].join("\n");

  const offlineMarkdown = [
    `## 传统测字 · 字象与梅花字占`,
    ``,
    `- **所测汉字**：**「${chars.join("")}」**`,
    `- **问事时间**：${timeStr}（四柱：\`${sizhu}\`）`,
    `- **逐字康熙笔画与五行**：${charDetails.map((c) => `「${c.char}」${c.stroke_verified ? `**${c.kangxi_strokes}画**（${c.wuxing}）` : "未内置康熙笔画（不伪造）"}`).join(" ｜ ")}`,
    `- **梅花起卦映射**：${meihuaMapping.available ? `上卦 **${meihuaMapping.upper_gua}** · 下卦 **${meihuaMapping.lower_gua}** · 第 **${meihuaMapping.moving_line}** 爻动（${meihuaMapping.note}）` : meihuaMapping.note}`,
    ``,
    `### 程省《测字秘牒》拆字十法框架`,
    CEZI_TEN_METHODS.map((m, i) => `${i + 1}. ${m}`).join("\n"),
    ``,
    `> 文献透明度说明：离线笔画表内置高频常用字康熙笔画；未收录字一律明确标缺而非猜测估算，避免错误起卦。`,
  ].join("\n");

  return {
    contextJson: {
      system: "cezi",
      system_name: "传统测字",
      school: "程省《测字秘牒》十法 + 梅花字占",
      characters: chars.join(""),
      char_details: charDetails,
      all_strokes_verified: allVerified,
      verified_total_strokes: allVerified ? verifiedTotal : null,
      meihua_mapping: meihuaMapping,
      ten_methods: CEZI_TEN_METHODS,
      cast_time: timeStr,
      sizhu,
      classic_gap: "仅内置常用高频字康熙笔画表，未内置八万字全量康熙字典部首拆解库",
      question: params.question,
      summary_zh: summaryZh,
    },
    offlineMarkdown,
  };
}
