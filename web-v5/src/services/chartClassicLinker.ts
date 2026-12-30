import {
  searchDualCitations,
  type ClassicEntry,
  type FullBookExcerpt,
  type KnowledgeEntry,
  type ProjectRuleNote,
} from "./knowledgeIndex";
import {
  extractBaziFocuses,
  extractLiuyaoFocuses,
  extractZiweiFocuses,
  type ChartClassicFocus,
} from "./chartFocusExtractors";

export type { ChartClassicFocus };

export interface ClassicJumpTarget {
  bookId: string;
  bookTitle: string;
  chapterTitle?: string;
  query: string;
}

export interface LinkedClassicResolution {
  skillId: string;
  title: string;
  matched: boolean;
  /** P1-3: 严格区分是否存在逐字原典原文（公版全本或核验原典）vs 体系整理词条/释义 */
  hasVerbatimOriginal: boolean;
  hasCompiledDigest: boolean;
  chartBasisFields: string[];
  matchReason: string;
  structuralInterpretation: string;
  noMatchNotice?: string;
  classics: ClassicEntry[];
  fullBookExcerpts: FullBookExcerpt[];
  skillQuotes: KnowledgeEntry[];
  projectRules: ProjectRuleNote[];
  jumpTarget?: ClassicJumpTarget;
}

type FocusExtractor = (skillId: string, ctx: any) => ChartClassicFocus[];

function mk(
  skillId: string,
  id: string,
  label: string,
  category: string,
  priority: number,
  reason: string,
  interpretation: string,
  searchTerms: string[],
  chartBasisFields?: string[]
): ChartClassicFocus {
  return {
    id,
    skillId,
    label,
    category,
    priority,
    reason,
    interpretation,
    searchTerms: Array.from(new Set(searchTerms.map((s) => s.trim()).filter(Boolean))),
    ...(chartBasisFields && chartBasisFields.length > 0 ? { chartBasisFields } : {}),
  };
}

function extractQimenFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (ctx?.dun) {
    out.push(
      mk(
        skillId,
        `qimen_dun_${ctx.dun}`,
        `局数·${ctx.dun}`,
        "阴阳遁局",
        96,
        `由当前奇门排局字段「${ctx.dun}」（节气：${ctx.jieqi || "-"}）判定节气阴阳遁局数。`,
        `局数为全盘三奇六仪排布总纲，须配合值符、值使落宫及日干时干生克定进退。`,
        [String(ctx.dun).slice(0, 2), "阴阳遁", "奇门"],
        [`dun=${String(ctx.dun)}`, ...(ctx.jieqi ? [`jieqi=${String(ctx.jieqi)}`] : [])]
      )
    );
  }
  const palaces: any[] = Array.isArray(ctx?.palaces) ? ctx.palaces : [];
  const sortedPalaces = [...palaces].sort((a, b) => {
    const scoreOf = (p: any) =>
      (p?.shen === "值符" ? 4 : 0) + (["开门", "休门", "生门"].includes(String(p?.men)) ? 2 : 0);
    return scoreOf(b) - scoreOf(a);
  });
  const keyPalaces = sortedPalaces.filter(
    (p) => p?.men && ["开门", "休门", "生门", "死门", "惊门", "伤门", "杜门", "景门"].includes(String(p.men))
  );
  keyPalaces.slice(0, 3).forEach((p, idx) => {
    const label = `${p.palace || p.name || "宫"}·${p.men}${p.xing ? `/${p.xing}` : ""}`;
    out.push(
      mk(
        skillId,
        `qimen_pal_${idx}_${p.men}`,
        label,
        "门星组合",
        94 - idx * 3,
        `由当前奇门九宫实盘落位（${p.palace || ""}：${p.shen || ""} / ${p.xing || ""} / ${p.men}）提取。`,
        `${p.men}与${p.xing || "九星"}同宫，须审宫位五行生克与八神格局，辨其吉门得位或凶门受制。`,
        [String(p.men), ...(p.xing ? [String(p.xing)] : []), ...(p.shen ? [String(p.shen)] : [])],
        [
          `palace=${String(p.palace || "")}`,
          `men=${String(p.men)}`,
          ...(p.xing ? [`xing=${String(p.xing)}`] : []),
          ...(p.shen ? [`shen=${String(p.shen)}`] : []),
        ]
      )
    );
  });
  return out;
}

function extractMeihuaFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (ctx?.ti_yong || ctx?.relation) {
    const ty = String(ctx.ti_yong || ctx.relation);
    out.push(
      mk(
        skillId,
        `meihua_ty_${ty}`,
        `体用·${ty}`,
        "体用生克",
        100,
        `由当前梅花易数体卦与用卦五行生克结果「${ty}」判定。`,
        `梅花断卦以体为主、以用为事，体克用或用生体多顺，用克体或体生用多耗。`,
        ["体用", ty.slice(0, 4), "梅花"]
      )
    );
  }
  if (ctx?.original_hexagram || ctx?.original) {
    const orig = String(ctx.original_hexagram || ctx.original);
    const changed = String(ctx.changed_hexagram || ctx.changed || "");
    out.push(
      mk(
        skillId,
        `meihua_hex_${orig}`,
        changed ? `${orig} → ${changed}` : orig,
        "本变卦象",
        92,
        `由当前梅花本卦「${orig}」${changed ? `与变卦「${changed}」` : ""}组合提取。`,
        `本卦观现状、互卦察中程、变卦看结局，须以卦象类象合体用生克断之。`,
        [orig.replace(/卦$/, ""), orig, ...(changed ? [changed.replace(/卦$/, "")] : [])]
      )
    );
  }
  return out;
}

function extractGenericDivinationFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (ctx?.final?.name) {
    out.push(
      mk(
        skillId,
        `${skillId}_final_${ctx.final.name}`,
        `落宫·${ctx.final.name}`,
        "终宫定象",
        100,
        `由当前掌诀落宫字段「${ctx.final.name}」判定最终事态落点。`,
        `小六壬以月、日、时三步递推至终宫「${ctx.final.name}」，须合前两宫生克辨先后吉凶。`,
        [String(ctx.final.name)]
      )
    );
  }
  if (ctx?.original_hexagram || ctx?.original) {
    const orig = String(ctx.original_hexagram || ctx.original);
    out.push(
      mk(
        skillId,
        `${skillId}_orig_${orig}`,
        `本卦·${orig}`,
        "主卦象意",
        96,
        `由当前起卦本卦「${orig}」字段直接提取。`,
        `以本卦「${orig}」卦辞与动爻爻辞为纲，结合所问之事具体语境推演。`,
        [orig.replace(/卦$/, ""), orig]
      )
    );
  }
  if (ctx?.san_chuan || ctx?.chuan) {
    const sc = Array.isArray(ctx.san_chuan) ? ctx.san_chuan.join("→") : String(ctx.san_chuan || ctx.chuan);
    out.push(
      mk(
        skillId,
        `${skillId}_sanchuan`,
        `三传·${sc}`,
        "三传机枢",
        98,
        `由当前大六壬三传（初传/中传/末传）「${sc}」提取。`,
        `初传主事之发端，中传主过程演变，末传主终局归宿，须合日干贵神课体同参。`,
        ["三传", "课体", sc.slice(0, 2)]
      )
    );
  }
  if (ctx?.ke_ti || ctx?.pattern) {
    const kt = String(ctx.ke_ti || ctx.pattern);
    out.push(
      mk(
        skillId,
        `${skillId}_keti_${kt}`,
        `格局·${kt.split("（")[0]}`,
        "核心课体",
        94,
        `由当前排盘课体/格局字段「${kt}」实算命中。`,
        `「${kt}」为本局核心格局特征，主整体吉凶基调与关键转折方向。`,
        [kt.split("（")[0], kt.slice(0, 2)]
      )
    );
  }
  return out;
}

function extractAstroAndQizhengFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  const planets: any[] = Array.isArray(ctx?.natal_planets)
    ? ctx.natal_planets
    : Array.isArray(ctx?.eleven_bodies)
    ? ctx.eleven_bodies
    : Array.isArray(ctx?.planets)
    ? ctx.planets
    : [];
  planets.slice(0, 3).forEach((pl, idx) => {
    const name = String(pl?.name || "").trim();
    const sign = String(pl?.sign || pl?.house || "").trim();
    if (!name) return;
    out.push(
      mk(
        skillId,
        `${skillId}_pl_${name}_${sign}`,
        sign ? `${name}落${sign}` : name,
        idx === 0 ? "核心主曜" : "行星落位",
        96 - idx * 4,
        `由当前星盘「${name}」实算落于「${sign || "星宫"}」位置提取。`,
        `${name}在${sign || "该宫位"}体现相应能量表达方式，须结合庙旺落陷与紧相位综合判断。`,
        [name, ...(sign ? [sign] : [])]
      )
    );
  });
  const aspectsArr: any[] = Array.isArray(ctx?.natal_aspects)
    ? ctx.natal_aspects
    : Array.isArray(ctx?.aspects)
    ? ctx.aspects
    : [];
  if (aspectsArr[0]) {
    const asp = aspectsArr[0];
    const label = `${asp.p1 || asp.a || ""}${asp.aspect || asp.type || ""}${asp.p2 || asp.b || ""}`.trim();
    if (label) {
      out.push(
        mk(
          skillId,
          `${skillId}_asp_${label}`,
          `相位·${label}`,
          "关键相位",
          90,
          `由当前星盘最紧容许度相位「${label}」提取。`,
          `该紧相位为本命核心动力轴线，行运触及时易呈现显著心理或现实议题。`,
          [label, String(asp.aspect || asp.type || "相位")]
        )
      );
    }
  }
  return out;
}

function extractVedicFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  const chartA = ctx?.chart_a;
  const isKpHorary = Boolean(ctx?.kp_mapping && ctx?.kp_number);

  if (isKpHorary) {
    const kp = ctx.kp_mapping;
    const rangeLabel = kp.start_dms && kp.end_dms ? `${kp.start_dms}–${kp.end_dms}` : `${kp.degree ?? ""}°`;
    out.push(
      mk(
        skillId,
        `vedic_kp_${ctx.kp_number}`,
        `KP #${ctx.kp_number} 报数上升·${kp.sign_zh || kp.sign} ${kp.start_dms || ""}`.trim(),
        "KP 报数上升",
        100,
        `由当前 KP 报数 #${ctx.kp_number} 按 27 宿与 Vimshottari 不等比例子分区算得「${kp.sign_zh || kp.sign} ${rangeLabel}」，星座主 ${kp.sign_lord || "-"}、宿主 ${kp.star_lord || "-"}（${kp.nakshatra || "-"}）、子主 ${kp.sub_lord || "-"}，取区间起点为第一宫报数上升（独立于起盘时刻即时上升）。`,
        `KP 报数体系以所报编号对应的第一宫起点与子主星（Sub-Lord）为裁决核心；本地古籍库暂未收录 KP 原著授权文本，本处仅提供项目整理规则说明，不伪造古籍原典引文。`,
        ["KP", String(kp.sub_lord || ""), "报数", "子主星"]
      )
    );
  } else if (chartA?.lagna_ascendant?.sign) {
    const lagna = chartA.lagna_ascendant;
    out.push(
      mk(
        skillId,
        `vedic_lagna_${lagna.sign}`,
        `上升·${lagna.sign}${lagna.nakshatra ? `（${lagna.nakshatra}）` : ""}`,
        "恒星上升",
        100,
        `由 Lahiri 岁差恒星盘实算上升点（Lagna）落于「${lagna.sign}」提取。`,
        `吠陀占星以恒星上升定十二宫宫主星与命主格局，是判断全盘吉凶根基的首要坐标。`,
        [String(lagna.sign), ...(lagna.nakshatra ? [String(lagna.nakshatra)] : []), "上升", "Lagna"]
      )
    );
  }
  if (chartA?.planets?.moon?.sign) {
    const moon = chartA.planets.moon;
    out.push(
      mk(
        skillId,
        `vedic_moon_${moon.sign}_${moon.nakshatra || ""}`,
        `月亮·${moon.sign}${moon.nakshatra ? `·${moon.nakshatra}` : ""}`,
        "月亮星宿",
        96,
        `由恒星盘月亮（Chandra）实算落「${moon.sign}」及 27 星宿「${moon.nakshatra || ""}」提取。`,
        isKpHorary
          ? `KP 报数卜卦盘中，月亮落座与 27 星宿主要用于观察近期过境应期与问事心境，不用于本命 120 年大运。`
          : `月亮星宿（Janma Nakshatra）决定 Vimshottari 大运起运主星与内在情绪节律。`,
        [String(moon.nakshatra || ""), String(moon.sign), "月亮", "Nakshatra"]
      )
    );
  }
  if (ctx?.tajika_contact) {
    const tc = String(ctx.tajika_contact);
    out.push(
      mk(
        skillId,
        `vedic_tajika_${tc.slice(0, 8)}`,
        `Tajika·${tc.split("（")[0]}`,
        "卜卦相位",
        98,
        `由当前 Prashna 即时提问盘月亮与木星 Tajika 接触相位实算判定。`,
        `Tajika 入相（Ithasala）主事易成，分离（Easarapha）主时机已过或需另择机缘。`,
        [tc.split("（")[0], "Tajika", "Prashna"]
      )
    );
  }
  if (ctx?.source === "uploaded_chart_image") {
    out.push(
      mk(
        skillId,
        "vedic_reader_img",
        "上传吠陀星盘识图",
        "识图解析",
        90,
        "当前会话由上传星盘图片经视觉模型解析生成，未包含结构化行星经度数据。",
        "识图类分析以图像中可见宫位、行星与大运文字为准，无结构化经度时不强行挂接未验证原典。",
        ["吠陀星盘", "上升"]
      )
    );
  }
  return out;
}

function extractTarotFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (!ctx || typeof ctx !== "object" || Array.isArray(ctx)) return out;
  const school = typeof ctx.school === "string" ? ctx.school.trim() : "";
  if (school && school !== "tarot") return out;
  const cards: unknown[] = Array.isArray(ctx.cards) ? ctx.cards : [];
  const seedStr =
    typeof ctx.seed === "string"
      ? ctx.seed.trim()
      : typeof ctx.seed === "number" && Number.isFinite(ctx.seed)
      ? String(ctx.seed)
      : "";

  for (let origIdx = 0; origIdx < cards.length && out.length < 4; origIdx++) {
    const c = cards[origIdx] as any;
    if (!c || typeof c !== "object" || Array.isArray(c)) continue;
    const name =
      typeof c.name_zh === "string" && c.name_zh.trim()
        ? c.name_zh.trim()
        : typeof c.name === "string" && c.name.trim()
        ? c.name.trim()
        : "";
    if (!name) continue;
    const rawOri = typeof c.orientation === "string" ? c.orientation.trim() : "";
    const ori = rawOri === "正位" || rawOri === "逆位" ? rawOri : "";
    const pos = typeof c.position === "string" ? c.position.trim() : "";
    const explicitIsMajor = typeof c.is_major === "boolean" ? c.is_major : null;
    const terms: string[] = [name];
    if (typeof c.name_en === "string" && c.name_en.trim()) terms.push(c.name_en.trim());
    if (explicitIsMajor === true) {
      terms.push("大阿卡纳");
    } else if (explicitIsMajor === false) {
      for (const suit of ["权杖", "圣杯", "宝剑", "星币"]) {
        if (name.startsWith(suit)) terms.push(suit);
      }
      if (/侍从|骑士|王后|国王/.test(name)) terms.push("宫廷牌");
      else terms.push("数字牌");
    } else {
      for (const suit of ["权杖", "圣杯", "宝剑", "星币"]) {
        if (name.startsWith(suit)) terms.push(suit);
      }
    }
    if (ori === "逆位") terms.push("逆位");

    const basisFields: string[] = [`cards[${origIdx}].name_zh=${name}`];
    if (ori) basisFields.push(`cards[${origIdx}].orientation=${ori}`);
    if (pos) basisFields.push(`cards[${origIdx}].position=${pos}`);
    if (seedStr) basisFields.push(`seed=${seedStr}`);

    out.push(
      mk(
        skillId,
        `tarot_card_${origIdx}_${name}`,
        `${pos ? `${pos}·` : ""}${name}${ori ? `（${ori}）` : ""}`,
        "牌阵核心牌",
        100 - origIdx * 4,
        `由当前实抽第 ${origIdx + 1} 张「${name}${ori ? `·${ori}` : ""}」${seedStr ? `（随机码：${seedStr}）` : ""}提取。`,
        `「${name}」${pos ? `落于「${pos}」` : ""}${ori ? `且呈${ori}` : ""}，需结合前后牌张元素呼应判断当下主题与阻碍。`,
        terms,
        basisFields
      )
    );
  }
  return out;
}

function extractNewSystemFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (skillId === "jinkoujue" && Array.isArray(ctx?.four_positions)) {
    ctx.four_positions.slice(0, 4).forEach((p: any, idx: number) => {
      const sym = String(p?.symbol || "").split("（")[0].trim();
      if (!sym) return;
      out.push(
        mk(
          skillId,
          `jk_${idx}_${sym}`,
          `${p.role || `位${idx + 1}`}·${sym}`,
          "四位格局",
          98 - idx * 3,
          `由当前金口诀四位（人元/贵神/将神/地分）实盘落位「${p.role}：${sym}」提取。`,
          `金口诀以四位上下生克与用爻定吉凶，${p.role}「${sym}」直接参与课内旺衰克战。`,
          [sym, String(p.role || "金口诀")]
        )
      );
    });
  } else if (skillId === "xuankong-feixing") {
    const pat = String(ctx?.pattern || ctx?.facing_mountain || "").trim();
    if (pat) {
      out.push(
        mk(
          skillId,
          `xk_${pat}`,
          `${ctx?.period ? `${ctx.period}运·` : ""}${pat.split("（")[0]}`,
          "飞星格局",
          100,
          `由当前玄空飞星元运（${ctx?.period || ""}运）与向首（${ctx?.facing_mountain || ""}）实算格局提取。`,
          `玄空重当运山向飞星旺衰与「旺山旺向 / 上山下水」辨识，须结合峦头实景校验。`,
          [pat.split("（")[0], "玄空", "飞星"]
        )
      );
    }
  } else if (skillId === "lingqijing" && ctx?.hex_name) {
    const hn = String(ctx.hex_name);
    out.push(
      mk(
        skillId,
        `lqj_${hn}`,
        `灵棋卦·${hn}`,
        "灵棋本卦",
        100,
        `由当前十二枚灵棋实掷三才数所成「${hn}」直接提取。`,
        `灵棋经以象辞与颜注定事态进退，须合所问具体时机参断。`,
        [hn.replace(/卦$/, ""), hn]
      )
    );
  } else if (skillId === "heluo-lishu" && ctx?.pre_hex?.name) {
    const pre = String(ctx.pre_hex.name);
    const post = String(ctx?.post_hex?.name || "");
    out.push(
      mk(
        skillId,
        `heluo_${pre}`,
        post ? `先天${pre} · 后天${post}` : `先天卦·${pre}`,
        "前后天卦",
        100,
        `由生辰八字化天地数实算先天卦「${pre}」${post ? `与后天卦「${post}」` : ""}提取。`,
        `河洛理数以先天卦统前半生、后天卦统后半生，并以元堂爻为当下行运枢纽。`,
        [pre.slice(0, 2), pre, ...(post ? [post.slice(0, 2)] : []), "河洛"]
      )
    );
  } else if (skillId === "xiuyao-hehun") {
    const rel = String(ctx?.relation?.type || "").trim();
    const mA = String(ctx?.person_a?.mansion || "").trim();
    if (rel) {
      out.push(
        mk(
          skillId,
          `xy_rel_${rel}`,
          `合婚关系·${rel}`,
          "二十七宿关系",
          100,
          `由双方本命宿（${mA || "甲方"} × ${ctx?.person_b?.mansion || "乙方"}）查二十七宿表实算命中「${rel}」。`,
          `《宿曜经》以荣亲、安坏、危成、友衰、业胎、命之星论相处模式与互补张力。`,
          [rel.slice(0, 2), rel, ...(mA ? [mA] : [])]
        )
      );
    }
  } else if (skillId === "zeri-huangli" && ctx?.event_type) {
    const ev = String(ctx.event_type);
    const topDay = Array.isArray(ctx?.top_days) ? ctx.top_days[0] : Array.isArray(ctx?.best_days) ? ctx.best_days[0] : null;
    out.push(
      mk(
        skillId,
        `zeri_${ev}`,
        topDay ? `${ev}·首选${topDay.zhixing || topDay.jian_chu || topDay.date}` : `择日·${ev}`,
        "建除宜忌",
        100,
        `由当前择吉事项「${ev}」扫描 30 日建除十二神与黄黑道宜忌实算提取。`,
        `传统择日重「用事合建除、避冲煞与黑道」，首选日仍须避开命主本命年支相冲。`,
        [ev, ...(topDay?.zhixing ? [String(topDay.zhixing)] : []), ...(topDay?.jian_chu ? [String(topDay.jian_chu)] : []), "建除"]
      )
    );
  } else if (skillId === "lenormand" && Array.isArray(ctx?.cards)) {
    ctx.cards.slice(0, 3).forEach((c: any, idx: number) => {
      const nm = String(c?.name || c?.card || "").trim();
      if (!nm) return;
      out.push(
        mk(
          skillId,
          `len_${idx}_${nm}`,
          `第${idx + 1}牌·${nm}`,
          "雷诺曼牌组",
          100 - idx * 4,
          `由当前 36 牌洗牌实抽第 ${idx + 1} 张「${c?.num ? `#${c.num} ` : ""}${nm}」提取。`,
          `雷诺曼重牌与牌的相邻连读（主词+修饰词），「${nm}」须与邻牌合参具体事件走向。`,
          [nm],
          [
            `cards[${idx}].name=${nm}`,
            ...(c?.num ? [`cards[${idx}].num=${String(c.num)}`] : []),
            ...(c?.suit ? [`cards[${idx}].suit=${String(c.suit)}`] : []),
          ]
        )
      );
    });
  } else if (skillId === "runes" && Array.isArray(ctx?.runes)) {
    ctx.runes.slice(0, 3).forEach((r: any, idx: number) => {
      const nm = String(r?.zh || r?.name || "").trim();
      if (!nm) return;
      const ori = String(r?.orientation || (r?.reversed ? "逆位" : "正位"));
      out.push(
        mk(
          skillId,
          `rune_${idx}_${nm}`,
          `${nm}（${ori}）`,
          "古弗萨克符文",
          100 - idx * 4,
          `由当前 24 枚符文实抽第 ${idx + 1} 位「${r?.glyph ? `${r.glyph} ` : ""}${nm}·${ori}」提取。`,
          `卢恩符文「${nm}」代表当前能量原型，正逆位区分显化顺畅度与内在功课。`,
          [nm],
          [
            `runes[${idx}].zh=${nm}`,
            `runes[${idx}].orientation=${ori}`,
            ...(r?.glyph ? [`runes[${idx}].glyph=${String(r.glyph)}`] : []),
          ]
        )
      );
    });
  } else if (skillId === "geomancy" && ctx?.shield?.judge?.zh) {
    const judge = String(ctx.shield.judge.zh).split("（")[0];
    const reconciler = ctx?.shield?.reconciler?.zh ? String(ctx.shield.reconciler.zh).split("（")[0] : "";
    const rightW = ctx?.shield?.right_witness?.zh ? String(ctx.shield.right_witness.zh).split("（")[0] : "";
    const leftW = ctx?.shield?.left_witness?.zh ? String(ctx.shield.left_witness.zh).split("（")[0] : "";
    out.push(
      mk(
        skillId,
        `geo_judge_${judge}`,
        `法官符·${judge}`,
        "地占盾牌裁决",
        100,
        `由四母异或推导四女、四侄、两证人（${rightW || "-"} / ${leftW || "-"}）最终生成法官符「${judge}」。`,
        `地占盾牌以法官符定最终局势裁决，并结合调解人符察后续余波。`,
        [judge],
        [
          `shield.judge.zh=${String(ctx.shield.judge.zh)}`,
          ...(rightW ? [`shield.right_witness.zh=${String(ctx.shield.right_witness.zh)}`] : []),
          ...(leftW ? [`shield.left_witness.zh=${String(ctx.shield.left_witness.zh)}`] : []),
        ]
      )
    );
    if (reconciler && reconciler !== judge) {
      out.push(
        mk(
          skillId,
          `geo_reconciler_${reconciler}`,
          `调解人符·${reconciler}`,
          "地占盾牌转机",
          95,
          `由法官符「${judge}」与第一母按位异或实算生成调解人符「${reconciler}」。`,
          `调解人符揭示终断之外的现实转机与收尾方式。`,
          [reconciler],
          [`shield.reconciler.zh=${String(ctx.shield.reconciler.zh)}`]
        )
      );
    }
  } else if (skillId === "numerology" && ctx?.primary_title) {
    const pt = String(ctx.primary_title).split(" · ")[0];
    out.push(
      mk(
        skillId,
        `num_${pt}`,
        `主命数·${pt}`,
        "生命灵数核心",
        100,
        `由命主公历生日逐位归约实算主命数「${pt}」提取。`,
        `主命数揭示人生核心课题与天赋主轴，需结合九宫连线与流年个人数参断。`,
        [pt, "生命灵数"]
      )
    );
  } else if (skillId === "mayan-tzolkin" && ctx?.seal?.name) {
    const seal = String(ctx.seal.name);
    out.push(
      mk(
        skillId,
        `mayan_${seal}`,
        `${ctx?.kin_title || seal}`,
        "星系印记",
        100,
        `由出生公历日期换算 260 Kin 实得图腾「${seal}」提取。`,
        `玛雅 13 月亮历以太阳图腾与银河调性构成个人能量底色，并联动五大神谕指引方向。`,
        [seal, ...(ctx?.kin_title ? [String(ctx.kin_title)] : [])]
      )
    );
  } else if (skillId === "human-design" && ctx?.energy_type) {
    const et = String(ctx.energy_type).split("（")[0];
    out.push(
      mk(
        skillId,
        `hd_${et}`,
        `类型·${et}`,
        "人类图类型与权威",
        100,
        `由出生时刻与 88° 设计太阳弧实算能量类型「${et}」提取。`,
        `人类图以类型策略与内在权威为决策第一准则，减少非自己主题带来的阻力。`,
        [et, ...(ctx?.authority ? [String(ctx.authority).split("（")[0]] : [])]
      )
    );
  }
  return out;
}

function extractKanxiangFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  const feats: any[] = Array.isArray(ctx?.features) ? ctx.features : [];
  feats.slice(0, 3).forEach((f, idx) => {
    const lb = String(f?.label || f?.name || "").trim();
    if (!lb) return;
    out.push(
      mk(
        skillId,
        `kx_${idx}_${lb}`,
        `相理特征·${lb}`,
        "视觉特征点",
        96 - idx * 4,
        `由当前看相视觉标注坐标特征「${lb}」提取。`,
        `相学贵在神骨气色整体配合，局部特征「${lb}」仅作参考，不可孤立定论。`,
        [lb, "相法"]
      )
    );
  });
  return out;
}

function extractRareTreasuryFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (skillId === "xiaochengtu") {
    const palaces: any[] = Array.isArray(ctx?.palaces) ? ctx.palaces : [];
    const center = palaces.find((p) => p.luoshu === 5);
    if (center) {
      out.push(
        mk(
          skillId,
          `xct_center_${center.heaven_trigram}`,
          `中宫合枢·${center.heaven_trigram}${center.heaven_symbol}（${center.hepi}）`,
          "中宫主轴",
          100,
          `由小成图实盘中宫天盘「${center.heaven_trigram}」及四象「${center.hepi}」直接提取。`,
          `中宫为小成图九宫太极主轴，天盘落「${center.heaven_trigram}」呈「${center.hepi}」象，统摄四正四隅开合进退。`,
          ["中宫", String(center.hepi), String(center.heaven_trigram), "小成图"]
        )
      );
    }
    const movingPalaces = palaces.filter((p) => p.is_moving_focus && p.luoshu !== 5);
    movingPalaces.slice(0, 3).forEach((p, idx) => {
      out.push(
        mk(
          skillId,
          `xct_pal_${p.luoshu}_${p.heaven_trigram}`,
          `${p.palace_name}·天盘${p.heaven_trigram}（${p.hepi}）`,
          p.role || "九宫落位",
          95 - idx * 3,
          `由小成图洛书${p.luoshu}${p.palace_name}（地盘${p.earth_trigram}/天盘${p.heaven_trigram}/${p.wx_relation}）提取。`,
          `${p.source_label}落${p.palace_name}呈「${p.hepi}」象，${p.wx_relation}，为本次问事动变焦点。`,
          [String(p.hepi), String(p.heaven_trigram), String(p.role || "四正"), "小成图"]
        )
      );
    });
    return out;
  }

  if (skillId === "yapai-shenshu") {
    if (ctx?.overall_grade) {
      out.push(
        mk(
          skillId,
          `yapai_grade_${ctx.formed_count}`,
          `成副格局·${ctx.overall_grade}`,
          "三副成副",
          98,
          `由 32 扇骨牌上中下三副成副数（${ctx.formed_count}/3）与总点数（${ctx.total_dots}）提取。`,
          `牙牌神数以三副成副与文武牌势定吉凶；因无开源 125 签古诗全本，仅据真实成副规则直断，不编造古诗。`,
          ["牙牌神数", String(ctx.overall_grade)]
        )
      );
    }
    return out;
  }

  if (skillId === "huangji-jingshi") {
    if (ctx?.year_gua) {
      out.push(
        mk(
          skillId,
          `hjjs_year_${ctx.target_year}_${ctx.year_gua}`,
          `${ctx.target_year}值年卦·${ctx.year_gua}`,
          "元会值年",
          100,
          `由皇极经世 ${ctx.target_year} 年（${ctx.year_ganzhi}）世卦「${ctx.shi_gua}」/旬卦「${ctx.xun_gua}」/值年卦「${ctx.year_gua}」提取。`,
          `邵雍《皇极经世书》以元会运世统摄宏观气候，当年值年卦为「${ctx.year_gua}」，承接前年「${ctx.prev_year_gua}」启次年「${ctx.next_year_gua}」。`,
          ["皇极经世", "元会运世", "值年卦", String(ctx.year_gua)]
        )
      );
    }
    return out;
  }

  if (skillId === "huangji-guice") {
    if (ctx?.ce_shu) {
      out.push(
        mk(
          skillId,
          `hjgc_ce_${ctx.ce_shu}`,
          `大衍轨策·${ctx.ce_shu}策/${ctx.gui_shu}轨`,
          "太玄大衍",
          98,
          `由四柱太玄天数(${ctx.heaven_sum})、地数(${ctx.earth_sum})与阳爻${ctx.yang_yao}/阴爻${ctx.yin_yao}算得大衍策数 ${ctx.ce_shu}。`,
          `结合扬雄太玄数与《系辞》大衍之数观先天体用；古音《声音唱和图》反切表未内置，已标缺。`,
          ["大衍", "策数", "轨数", "太玄数"]
        )
      );
    }
    return out;
  }

  if (skillId === "yanqin") {
    if (ctx?.day_mansion?.fullName && ctx?.hour_mansion?.fullName) {
      out.push(
        mk(
          skillId,
          `yanqin_host_${ctx.hour_mansion.name}`,
          `主禽${ctx.hour_mansion.fullName} vs 客禽${ctx.fanqin_mansion?.fullName || ""}`,
          "主客禽星",
          100,
          `由值日宿「${ctx.day_mansion.fullName}」、时禽「${ctx.hour_mansion.fullName}」与翻禽「${ctx.fanqin_mansion?.fullName || ""}」提取。`,
          `${ctx.host_guest_relation || "主客生克"}；${ctx.is_daytime ? "昼占" : "夜占"}须合禽性栖息喜忌断彼我攻守。`,
          ["演禽", "二十八宿", String(ctx.day_mansion.fullName), String(ctx.hour_mansion.fullName)]
        )
      );
    }
    return out;
  }

  if (skillId === "cezi") {
    if (ctx?.characters) {
      out.push(
        mk(
          skillId,
          `cezi_chars_${ctx.characters}`,
          `所测汉字・「${ctx.characters}」`,
          "字形十法",
          100,
          `由所测汉字「${ctx.characters}」与占时四柱「${ctx.sizhu || ""}」提取。`,
          `依程省《测字秘牒》十法紧扣「${ctx.characters}」真实偏旁结构拆字；未收录生僻字不猜测笔画。`,
          ["测字", "十法", "拆字", "梅花字卦"]
        )
      );
    }
    return out;
  }

  return out;
}

export const CHART_LINK_RULE_REGISTRY: Record<string, FocusExtractor> = {
  bazi: (id, ctx) => extractBaziFocuses(id, ctx?.bazi),
  ziwei: (id, ctx) => extractZiweiFocuses(id, ctx?.ziwei),
  "bazi-ziwei": (id, ctx) => [...extractBaziFocuses(id, ctx?.bazi), ...extractZiweiFocuses(id, ctx?.ziwei)],
  mingyu: (id, ctx) => [...extractBaziFocuses(id, ctx?.bazi), ...extractZiweiFocuses(id, ctx?.ziwei)],
  "qizheng-siyu": extractAstroAndQizhengFocuses,
  "western-astro": extractAstroAndQizhengFocuses,
  "liuyao-divination": extractLiuyaoFocuses,
  "dayan-yijing": extractLiuyaoFocuses,
  "lianshan-yi": extractLiuyaoFocuses,
  "meihua-yishu": extractMeihuaFocuses,
  "qimen-forecast": extractQimenFocuses,
  "liuren-skill": extractGenericDivinationFocuses,
  "xiaoliuren-divination": extractGenericDivinationFocuses,
  "taiyi-skill": extractGenericDivinationFocuses,
  tarot: extractTarotFocuses,
  "tenpai-kanxiang": extractKanxiangFocuses,
  jinkoujue: extractNewSystemFocuses,
  "xuankong-feixing": extractNewSystemFocuses,
  lingqijing: extractNewSystemFocuses,
  "heluo-lishu": extractNewSystemFocuses,
  "xiuyao-hehun": extractNewSystemFocuses,
  "zeri-huangli": extractNewSystemFocuses,
  lenormand: extractNewSystemFocuses,
  runes: extractNewSystemFocuses,
  geomancy: extractNewSystemFocuses,
  numerology: extractNewSystemFocuses,
  "mayan-tzolkin": extractNewSystemFocuses,
  "human-design": extractNewSystemFocuses,
  xiaochengtu: extractRareTreasuryFocuses,
  "yapai-shenshu": extractRareTreasuryFocuses,
  "huangji-jingshi": extractRareTreasuryFocuses,
  "huangji-guice": extractRareTreasuryFocuses,
  yanqin: extractRareTreasuryFocuses,
  cezi: extractRareTreasuryFocuses,
  "vedic-calculator": extractVedicFocuses,
  "vedic-reader": extractVedicFocuses,
  "vedic-core": extractVedicFocuses,
  "vedic-career": extractVedicFocuses,
  "vedic-love": extractVedicFocuses,
  "vedic-prashna": extractVedicFocuses,
  "vedic-rectifier": extractVedicFocuses,
  "vedic-synastry": extractVedicFocuses,
  "cross-system": (_id, ctx) => {
    const cards: any[] = Array.isArray(ctx?.evidence_cards) ? ctx.evidence_cards : [];
    return cards.slice(0, 6).map((c, idx) =>
      mk(
        String(c.system_id || "cross-system"),
        `cross_${idx}_${c.system_id}`,
        String(c.system_name || c.system_id || `体系${idx + 1}`),
        "合参分体系",
        95 - idx * 2,
        `来自本次多盘合参锁定证据卡「${c.system_name}」，点击将严格检索该子体系原典。`,
        `多盘合参须先分体系独立取象、各自溯源古籍，再做横向对照与分歧标注。`,
        Array.isArray(c.chart_terms) && c.chart_terms.length > 0
          ? c.chart_terms
          : [String(c.system_name || "").split("（")[0]]
      )
    );
  },
};

export function extractChartClassicFocuses(
  skillId: string,
  contextJson: Record<string, unknown> | undefined | null
): ChartClassicFocus[] {
  if (!contextJson || typeof contextJson !== "object") return [];
  const fn = CHART_LINK_RULE_REGISTRY[skillId] || extractGenericDivinationFocuses;
  const list = fn(skillId, contextJson);
  return list.sort((a, b) => b.priority - a.priority).slice(0, 8);
}

export async function resolveClassicForFocus(
  skillId: string,
  focus: ChartClassicFocus,
  contextJson?: Record<string, unknown>,
  question?: string
): Promise<LinkedClassicResolution> {
  const effectiveSkillId = focus.skillId || skillId;
  const dual = await searchDualCitations(effectiveSkillId, focus.searchTerms, {
    strict: true,
    contextJson,
    question,
  });
  const matched = dual.fullBookExcerpts.length > 0 || dual.classics.length > 0;
  const hasVerbatimOriginal =
    dual.fullBookExcerpts.length > 0 ||
    dual.classics.some((c) => c.provenance_tier !== "compiled_reference_digest");
  const hasCompiledDigest = dual.classics.some((c) => c.provenance_tier === "compiled_reference_digest");
  const firstFull = dual.fullBookExcerpts[0];

  return {
    skillId: effectiveSkillId,
    title: `${focus.category} · ${focus.label}`,
    matched,
    hasVerbatimOriginal,
    hasCompiledDigest,
    chartBasisFields: focus.chartBasisFields ? [...focus.chartBasisFields] : [],
    matchReason: focus.reason,
    structuralInterpretation: focus.interpretation,
    noMatchNotice: matched
      ? undefined
      : "当前本体系古籍库未检索到与该盘面组合直接对应的可靠原典出处；已按严格隔离原则不强行匹配其他体系典籍，亦不编造引文。",
    classics: dual.classics,
    fullBookExcerpts: dual.fullBookExcerpts,
    skillQuotes: dual.skillQuotes,
    projectRules: dual.projectRules,
    jumpTarget: firstFull
      ? {
          bookId: firstFull.bookId,
          bookTitle: firstFull.bookTitle,
          chapterTitle: firstFull.chapterTitle,
          query: firstFull.matchedTerm || focus.searchTerms[0] || focus.label,
        }
      : undefined,
  };
}

export async function resolveClassicForChartLookup(
  skillId: string,
  title: string,
  terms: string[],
  contextJson?: Record<string, unknown>,
  question?: string
): Promise<LinkedClassicResolution> {
  const cleanTerms = Array.from(new Set(terms.map((t) => t.trim()).filter(Boolean)));
  const focuses = extractChartClassicFocuses(skillId, contextJson);
  const matchedFocus = focuses.find((f) =>
    cleanTerms.some((t) => f.label.includes(t) || f.searchTerms.includes(t))
  );

  const dual = await searchDualCitations(skillId, cleanTerms, {
    strict: true,
    contextJson,
    question,
  });
  const matched = dual.fullBookExcerpts.length > 0 || dual.classics.length > 0;
  const hasVerbatimOriginal =
    dual.fullBookExcerpts.length > 0 ||
    dual.classics.some((c) => c.provenance_tier !== "compiled_reference_digest");
  const hasCompiledDigest = dual.classics.some((c) => c.provenance_tier === "compiled_reference_digest");
  const firstFull = dual.fullBookExcerpts[0];

  const defaultInterpretation = hasVerbatimOriginal
    ? `以上为当前盘面「${title}」的结构定位；下方公版全本与核验原典与解读释义严格分离。`
    : hasCompiledDigest
    ? `以上为当前盘面「${title}」的结构定位；本体系本地暂未收录原书逐字古籍，下方仅提供体系整理词条与释义（非原典原文），严禁冒充古文引文。`
    : `以上为当前盘面「${title}」的结构定位；本地未命中可靠原典出处，严禁编造或跨体系借用。`;

  return {
    skillId,
    title,
    matched,
    hasVerbatimOriginal,
    hasCompiledDigest,
    chartBasisFields: matchedFocus?.chartBasisFields ? [...matchedFocus.chartBasisFields] : [],
    matchReason:
      matchedFocus?.reason ||
      `由当前盘面点击要素「${title}」（检索词：${cleanTerms.slice(0, 4).join("、") || title}）严格限定本体系书库联动命中。`,
    structuralInterpretation: matchedFocus?.interpretation || defaultInterpretation,
    noMatchNotice: matched
      ? undefined
      : "当前本体系古籍库未检索到与该盘面要素直接对应的可靠原典出处；已按严格隔离原则不强行匹配其他体系典籍，亦不编造引文。",
    classics: dual.classics,
    fullBookExcerpts: dual.fullBookExcerpts,
    skillQuotes: dual.skillQuotes,
    projectRules: dual.projectRules,
    jumpTarget: firstFull
      ? {
          bookId: firstFull.bookId,
          bookTitle: firstFull.bookTitle,
          chapterTitle: firstFull.chapterTitle,
          query: firstFull.matchedTerm || cleanTerms[0] || title,
        }
      : undefined,
  };
}
