import { SKILL_CATALOG } from "./skillRegistry";

export interface ModuleAliasEntry {
  skillId: string;
  canonicalName: string;
  aliases: readonly string[];
}

export interface ModuleFamilyAliasEntry {
  familyId: string;
  label: string;
  skillIds: readonly string[];
  aliases: readonly string[];
}

export interface ModuleMentionMatch {
  start: number;
  end: number;
  matchedText: string;
  skillIds: string[];
  isFamily: boolean;
  displayLabel: string;
}

const TRAD_CHARS =
  "術數羅數門圖極軌餘曆擇飛靈連經測訣盤宮衛韋萬與專題雙體頭學無對準時間問進選點長發關係氣運勢戀愛親儀變傳課籤號國漢書簡繁視覺紙風鐵聖陰陽歲歷雜綜廣總別裡這麼還說話請讓給較適確實際應該會來從為處備項種條節動靜轉換離獨職財寶貴賢優區圍範邊線網級組構統計驗證據資訊錄檔案庫藏閣釋義評價論斷決劃規則保護險難答復試競爭勝敗機遇緣夢願望慮憂煩惱順禍壽祿權沖榮壞辭註疏箋輯彙編訂校勘補遺續叢檢閱讀寫記載述講詞頁冊鈔殘佚偽託虛詳細淺輕緩急後遠內東廳廚辦廠鋪務單們哪麼樣因卻並與於幫替把讓叫將願敢應須愛喜歡厭棄捨開閉斷絕攔擋免刪減擠踢換調修添揀採納獲取見觀察聽詢訪尋探探討議談簽買賣購貸還賠賺虧損潤錢幣銀銅鋼礦產商貿貨價費稅債賭醫療藥痛傷檢診律師訴訟審罪責罰殺輕個開幫黃";
const SIMP_CHARS =
  "术数罗数门图极轨余历择飞灵连经测诀盘宫卫韦万与专题双体头学无对准时间问进选点长发关系气运势恋爱亲仪变传课签号国汉书简繁视觉纸风铁圣阴阳岁历杂综广总别里这么还说话请让给较适确实际应该会来从为处备项种条节动静转换离独职财宝贵贤优区围范边线网级组构统计验证据资讯录档案库藏阁释义评价论断决划规则保护险难答复试竞争胜败机遇缘梦愿望虑忧烦恼顺祸寿禄权冲荣坏辞注疏笺辑汇编订校勘补遗续丛检阅读写记载述讲词页册钞残佚伪托虚详细浅轻缓急后远内东厅厨办厂铺务单们哪么样因却并与于帮替把让叫将愿敢应须爱喜欢厌弃舍开闭断绝拦挡免删减挤踢换调修添拣采纳获取见观察听询访寻探探讨议谈签买卖购贷还赔赚亏损润钱币银铜钢矿产商贸货价费税债赌医疗药痛伤检诊律师诉讼审罪责罚杀轻个开帮黄";

const TRAD_TO_SIMP_MAP = new Map<string, string>();
for (let i = 0; i < Math.min(TRAD_CHARS.length, SIMP_CHARS.length); i++) {
  TRAD_TO_SIMP_MAP.set(TRAD_CHARS[i], SIMP_CHARS[i]);
}

/**
 * 将繁体汉字逐字映射为简体、ASCII 转为小写，保持与原文严格 1:1 字符索引对齐，
 * 仅用于离线正则/别名匹配，绝不改动用户原始提问与确认文本。
 */
export function normalizeTextForMatching(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const mapped = TRAD_TO_SIMP_MAP.get(ch);
    out += mapped !== undefined ? mapped : ch.toLowerCase();
  }
  return out;
}

/**
 * 覆盖全部 41 个术数模块的独立别名字典（简体、俗称、缩写与英文名；繁体通过 normalizeTextForMatching 自动覆盖）
 */
export const MODULE_ALIAS_ENTRIES: readonly ModuleAliasEntry[] = [
  // 1. 命理综合 (5)
  {
    skillId: "bazi",
    canonicalName: "四柱八字",
    aliases: ["四柱八字", "问真细盘", "问真八字", "生辰八字", "子平八字", "子平四柱", "八字命理", "批八字", "八字", "四柱", "子平", "bazi"],
  },
  {
    skillId: "ziwei",
    canonicalName: "紫微斗数",
    aliases: ["紫微斗数", "紫薇斗数", "吉真飞星", "紫微命盘", "紫薇命盘", "紫微", "紫薇", "斗数", "ziwei"],
  },
  {
    skillId: "qizheng-siyu",
    canonicalName: "七政四余",
    aliases: ["七政四余", "果老星宗", "七政星盘", "七政", "四余", "qizheng"],
  },
  {
    skillId: "western-astro",
    canonicalName: "西洋占星",
    aliases: [
      "西洋占星",
      "西方占星",
      "星座星盘",
      "本命星盘",
      "心理星盘",
      "回归黄道",
      "星座盘",
      "占星盘",
      "西占",
      "星盘",
      "星座",
      "western astro",
      "western astrology",
      "astrology",
    ],
  },
  {
    skillId: "mingyu",
    canonicalName: "命宇综合",
    aliases: ["命宇综合", "48项术数", "命宇", "mingyu"],
  },
  // 2. 周易与三式 (8)
  {
    skillId: "liuyao-divination",
    canonicalName: "六爻纳甲",
    aliases: ["六爻纳甲", "纳甲六爻", "六爻占卜", "摇卦六爻", "铜钱摇卦", "六爻", "纳甲", "liuyao"],
  },
  {
    skillId: "dayan-yijing",
    canonicalName: "大衍筮法",
    aliases: ["大衍筮法", "周易十八变", "四营十八变", "大衍", "筮法", "dayan"],
  },
  {
    skillId: "lianshan-yi",
    canonicalName: "连山易",
    aliases: ["连山易", "艮首古易", "连山", "lianshan"],
  },
  {
    skillId: "meihua-yishu",
    canonicalName: "梅花易数",
    aliases: ["梅花易数", "梅花心易", "梅花易", "梅花卦", "梅花", "meihua"],
  },
  {
    skillId: "xiaoliuren-divination",
    canonicalName: "小六壬速占",
    aliases: ["小六壬速占", "小六壬", "诸葛马前课", "马前课", "xiaoliuren"],
  },
  {
    skillId: "qimen-forecast",
    canonicalName: "奇门遁甲",
    aliases: ["奇门遁甲", "时家奇门", "奇门排盘", "奇门局", "奇门", "qimen"],
  },
  {
    skillId: "liuren-skill",
    canonicalName: "大六壬",
    aliases: ["大六壬", "三传四课", "六壬神课", "daliuren"],
  },
  {
    skillId: "taiyi-skill",
    canonicalName: "太乙神数",
    aliases: ["太乙神数", "太乙神算", "太乙", "taiyi"],
  },
  // 3. 印度吠陀占星 (8)
  {
    skillId: "vedic-calculator",
    canonicalName: "吠陀星盘计算器",
    aliases: ["吠陀星盘计算器", "印度星盘计算器", "jyotish计算器", "吠陀计算器", "vedic calculator"],
  },
  {
    skillId: "vedic-reader",
    canonicalName: "吠陀星盘识图",
    aliases: ["吠陀星盘识图", "印度星盘识图", "星盘截图识图", "星盘识图", "vedic reader"],
  },
  {
    skillId: "vedic-core",
    canonicalName: "吠陀本命核心",
    aliases: ["吠陀本命核心", "吠陀本命", "印度本命", "吠陀命盘", "吠陀星盘", "印度星盘", "jyotish", "vedic core"],
  },
  {
    skillId: "vedic-career",
    canonicalName: "吠陀事业与财富",
    aliases: ["吠陀事业与财富", "吠陀事业盘", "吠陀事业", "印度事业盘", "印占事业", "vedic career"],
  },
  {
    skillId: "vedic-love",
    canonicalName: "吠陀感情与婚姻",
    aliases: ["吠陀感情与婚姻", "吠陀感情盘", "吠陀感情", "吠陀婚姻", "印度感情盘", "印占感情", "vedic love"],
  },
  {
    skillId: "vedic-prashna",
    canonicalName: "吠陀卜卦",
    aliases: ["吠陀卜卦", "印度卜卦", "印度问卜", "吠陀问卜", "印占卜卦", "kp249", "kp卜卦", "kp问卜", "prashna", "vedic prashna"],
  },
  {
    skillId: "vedic-rectifier",
    canonicalName: "吠陀生时校准",
    aliases: ["吠陀生时校准", "生时校准", "出生时间校准", "btr", "vedic rectifier"],
  },
  {
    skillId: "vedic-synastry",
    canonicalName: "吠陀双人合盘",
    aliases: ["吠陀双人合盘", "印度双人合盘", "吠陀合盘", "印度合盘", "印占合盘", "synastry", "vedic synastry"],
  },
  // 4. 塔罗 (1)
  {
    skillId: "tarot",
    canonicalName: "塔罗抽牌",
    aliases: ["塔罗抽牌", "韦特塔罗", "塔罗牌阵", "塔罗牌", "塔罗", "tarot"],
  },
  // 5. 相术 (1)
  {
    skillId: "tenpai-kanxiang",
    canonicalName: "AI 拍照看相",
    aliases: ["ai拍照看相", "拍照看相", "看面相", "看手相", "看相", "面相", "手相", "骨相", "体相", "相术", "kanxiang"],
  },
  // 6. 中国传统硬核新术数 (6)
  {
    skillId: "jinkoujue",
    canonicalName: "大六壬金口诀",
    aliases: ["大六壬金口诀", "金口诀", "孙膑预测学", "jinkoujue"],
  },
  {
    skillId: "xuankong-feixing",
    canonicalName: "玄空飞星风水",
    aliases: ["玄空飞星风水", "玄空飞星", "玄空风水", "飞星风水", "飞星", "风水", "xuankong"],
  },
  {
    skillId: "lingqijing",
    canonicalName: "灵棋经",
    aliases: ["灵棋经", "灵棋古占", "灵棋", "lingqijing"],
  },
  {
    skillId: "heluo-lishu",
    canonicalName: "河洛理数",
    aliases: ["河洛理数", "河洛命卦", "河洛", "heluo"],
  },
  {
    skillId: "xiuyao-hehun",
    canonicalName: "二十八宿·宿曜合婚",
    aliases: ["二十八宿合婚", "宿曜合婚", "宿曜关系", "宿曜星占", "星宿合婚", "27宿合婚", "宿曜", "xiuyao"],
  },
  {
    skillId: "zeri-huangli",
    canonicalName: "传统择日黄历",
    aliases: ["传统择日", "择日黄历", "黄道吉日", "老黄历", "择吉日", "择日", "黄历", "通书", "zeri"],
  },
  // 7. 西方 & 世界级热门占卜体系 (6)
  {
    skillId: "lenormand",
    canonicalName: "雷诺曼牌",
    aliases: ["雷诺曼牌", "雷诺曼", "雷诺漫", "雷诺门", "lenormand"],
  },
  {
    skillId: "runes",
    canonicalName: "北欧卢恩符文",
    aliases: ["北欧卢恩符文", "卢恩符文", "古弗萨克", "卢恩", "符文", "runes", "rune"],
  },
  {
    skillId: "geomancy",
    canonicalName: "中世纪地占术",
    aliases: ["中世纪地占术", "地占盾牌盘", "地占术", "地占", "geomancy"],
  },
  {
    skillId: "numerology",
    canonicalName: "生命灵数",
    aliases: ["生命灵数", "毕达哥拉斯灵数", "灵数九宫格", "灵数", "numerology"],
  },
  {
    skillId: "mayan-tzolkin",
    canonicalName: "玛雅 13 月亮历",
    aliases: ["玛雅13月亮历", "玛雅十三月亮历", "玛雅星系印记", "玛雅神谕", "玛雅历", "玛雅", "tzolkin", "mayan"],
  },
  {
    skillId: "human-design",
    canonicalName: "人类图",
    aliases: ["人类图", "human design", "hd图", "humandesign"],
  },
  // 8. 冷门术数藏经阁 (6)
  {
    skillId: "xiaochengtu",
    canonicalName: "小成图九宫",
    aliases: ["周易小成图", "小成图九宫", "小成图", "xiaochengtu"],
  },
  {
    skillId: "yapai-shenshu",
    canonicalName: "牙牌神数",
    aliases: ["牙牌神数", "天九骨牌", "骨牌神数", "牙牌", "yapai"],
  },
  {
    skillId: "huangji-jingshi",
    canonicalName: "皇极经世",
    aliases: ["皇极经世", "元会运世", "huangji jingshi"],
  },
  {
    skillId: "huangji-guice",
    canonicalName: "皇极轨策",
    aliases: ["皇极轨策", "太玄大衍数", "轨策", "huangji guice"],
  },
  {
    skillId: "yanqin",
    canonicalName: "演禽",
    aliases: ["二十八宿禽星", "禽星易见", "翻禽倒将", "禽星课", "演禽", "yanqin"],
  },
  {
    skillId: "cezi",
    canonicalName: "传统测字",
    aliases: ["传统测字", "程省测字", "测字术", "测字", "拆字", "cezi"],
  },
];

/**
 * 体系族类别名（例如用户说“不要印度占星”“不看占星”“不看六壬”）
 */
export const MODULE_FAMILY_ALIASES: readonly ModuleFamilyAliasEntry[] = [
  {
    familyId: "vedic_all",
    label: "印度吠陀占星",
    skillIds: [
      "vedic-core",
      "vedic-career",
      "vedic-love",
      "vedic-prashna",
      "vedic-synastry",
      "vedic-calculator",
      "vedic-reader",
      "vedic-rectifier",
    ],
    aliases: ["印度吠陀占星", "印度占星", "吠陀占星", "印度吠陀", "印占", "吠陀"],
  },
  {
    familyId: "astrology_all",
    label: "占星类体系",
    skillIds: [
      "western-astro",
      "vedic-core",
      "vedic-career",
      "vedic-love",
      "vedic-prashna",
      "vedic-synastry",
      "vedic-calculator",
      "vedic-reader",
      "vedic-rectifier",
      "qizheng-siyu",
    ],
    aliases: ["占星术", "占星学", "占星"],
  },
  {
    familyId: "liuren_all",
    label: "六壬系术数",
    skillIds: ["liuren-skill", "xiaoliuren-divination", "jinkoujue"],
    aliases: ["六壬"],
  },
  {
    familyId: "sanshi_all",
    label: "古代三式",
    skillIds: ["taiyi-skill", "qimen-forecast", "liuren-skill"],
    aliases: ["三式"],
  },
  {
    familyId: "cards_oracle",
    label: "牌卡类占卜",
    skillIds: ["tarot", "lenormand"],
    aliases: ["牌卡", "抽牌"],
  },
  {
    familyId: "synastry_all",
    label: "双人合盘体系",
    skillIds: ["xiuyao-hehun", "vedic-synastry"],
    aliases: ["双人合盘", "合盘", "合婚"],
  },
];

interface CompiledAliasToken {
  alias: string;
  isAscii: boolean;
  skillIds: string[];
  isFamily: boolean;
  displayLabel: string;
}

const COMPILED_ALIAS_TOKENS: CompiledAliasToken[] = (() => {
  const list: CompiledAliasToken[] = [];
  for (const entry of MODULE_ALIAS_ENTRIES) {
    for (const rawAlias of entry.aliases) {
      const alias = normalizeTextForMatching(rawAlias.trim());
      if (!alias) continue;
      list.push({
        alias,
        isAscii: /^[a-z0-9 _-]+$/.test(alias),
        skillIds: [entry.skillId],
        isFamily: false,
        displayLabel: entry.canonicalName,
      });
    }
  }
  for (const fam of MODULE_FAMILY_ALIASES) {
    for (const rawAlias of fam.aliases) {
      const alias = normalizeTextForMatching(rawAlias.trim());
      if (!alias) continue;
      list.push({
        alias,
        isAscii: /^[a-z0-9 _-]+$/.test(alias),
        skillIds: [...fam.skillIds],
        isFamily: true,
        displayLabel: fam.label,
      });
    }
  }
  // 最长匹配优先；长度相同时具体单模块优先于宽泛族类
  list.sort((a, b) => {
    if (b.alias.length !== a.alias.length) return b.alias.length - a.alias.length;
    if (a.isFamily !== b.isFamily) return a.isFamily ? 1 : -1;
    return 0;
  });
  return list;
})();

function isAsciiWordChar(ch: string | undefined): boolean {
  return Boolean(ch && /[a-z0-9]/i.test(ch));
}

/**
 * 在归一化后的文本片段中按「最长非重叠匹配」识别所有 41 术数与族类别名。
 * ASCII 别名强制词边界检查，防止子串误判。
 */
export function findModuleMentionsInText(rawText: string): ModuleMentionMatch[] {
  const norm = normalizeTextForMatching(rawText);
  if (!norm) return [];

  const occupied = new Uint8Array(norm.length);
  const matches: ModuleMentionMatch[] = [];

  for (const token of COMPILED_ALIAS_TOKENS) {
    let searchFrom = 0;
    while (searchFrom <= norm.length - token.alias.length) {
      const idx = norm.indexOf(token.alias, searchFrom);
      if (idx === -1) break;
      const end = idx + token.alias.length;
      searchFrom = idx + 1;

      if (token.isAscii) {
        if (isAsciiWordChar(norm[idx - 1]) || isAsciiWordChar(norm[end])) {
          continue;
        }
      }

      let overlap = false;
      for (let i = idx; i < end; i++) {
        if (occupied[i]) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;

      for (let i = idx; i < end; i++) {
        occupied[i] = 1;
      }

      matches.push({
        start: idx,
        end,
        matchedText: rawText.slice(idx, end),
        skillIds: [...token.skillIds],
        isFamily: token.isFamily,
        displayLabel: token.displayLabel,
      });
    }
  }

  matches.sort((a, b) => a.start - b.start);
  return matches;
}

export function getSkillDisplayName(skillId: string): string {
  const fromCatalog = SKILL_CATALOG.find((s) => s.id === skillId)?.name;
  if (fromCatalog) return fromCatalog;
  return MODULE_ALIAS_ENTRIES.find((m) => m.skillId === skillId)?.canonicalName || skillId;
}

export function getSkillShortLabel(skillId: string): string {
  return MODULE_ALIAS_ENTRIES.find((m) => m.skillId === skillId)?.canonicalName || getSkillDisplayName(skillId);
}
