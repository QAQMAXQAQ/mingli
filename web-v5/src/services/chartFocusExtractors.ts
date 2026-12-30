export interface ChartClassicFocus {
  id: string;
  skillId: string;
  label: string;
  category: string;
  priority: number;
  reason: string;
  interpretation: string;
  searchTerms: string[];
  /** P1-3: 触发该焦点的真实盘面字段路径与取值（可逐条回查，严禁凭空编造） */
  chartBasisFields?: string[];
}

const STEM_WUXING: Record<string, string> = {
  甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土",
  己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水",
};

const BRANCH_CLASH_PAIRS: Array<[string, string]> = [
  ["子", "午"], ["丑", "未"], ["寅", "申"], ["卯", "酉"], ["辰", "戌"], ["巳", "亥"],
];

const BRANCH_COMBINE_PAIRS: Array<[string, string, string]> = [
  ["子", "丑", "土"], ["寅", "亥", "木"], ["卯", "戌", "火"],
  ["辰", "酉", "金"], ["巳", "申", "水"], ["午", "未", "火土"],
];

function detectBranchRelations(branches: string[]): Array<{ label: string; kind: string; term: string }> {
  const out: Array<{ label: string; kind: string; term: string }> = [];
  const uniq = new Set(branches.filter(Boolean));
  for (const [a, b] of BRANCH_CLASH_PAIRS) {
    if (uniq.has(a) && uniq.has(b)) {
      out.push({ label: `${a}${b}相冲`, kind: "地支六冲", term: `${a}${b}冲` });
    }
  }
  for (const [a, b, wx] of BRANCH_COMBINE_PAIRS) {
    if (uniq.has(a) && uniq.has(b)) {
      out.push({ label: `${a}${b}六合(${wx})`, kind: "地支六合", term: `${a}${b}合` });
    }
  }
  return out;
}

function addFocus(list: ChartClassicFocus[], item: ChartClassicFocus): void {
  if (!item.label.trim() || item.searchTerms.length === 0) return;
  if (list.some((x) => x.id === item.id || x.label === item.label)) return;
  list.push(item);
}

export function extractBaziFocuses(skillId: string, bazi: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (!bazi) return out;
  const pillars = bazi.pillars || {};
  const dm = String(bazi.day_master || pillars.day?.gan || "").trim();
  const dmWx = STEM_WUXING[dm] || "";
  const monthZhi = String(pillars.month?.zhi || "").trim();
  const monthGan = String(pillars.month?.gan || "").trim();

  if (dm && monthZhi) {
    const dmFull = dmWx ? `${dm}${dmWx}` : dm;
    addFocus(out, {
      id: `bazi_dm_month_${dm}_${monthZhi}`,
      skillId,
      label: `日主${dmFull}·生于${monthZhi}月`,
      category: "日主月令",
      priority: 100,
      reason: `由当前四柱日干「${dm}」与月令地支「${monthZhi}」真实组合判定，调候与得令为核心纲领。`,
      interpretation: `本盘以${dmFull}为日主、${monthZhi}月为提纲（月柱 ${monthGan}${monthZhi}），应先观月令寒暖燥湿与日主旺衰，再定格局用神。`,
      searchTerms: [`${dmFull}`, `${dm}生${monthZhi}月`, `${monthZhi}月`, `${dm}日`, dm],
    });
  } else if (dm) {
    const dmFull = dmWx ? `${dm}${dmWx}` : dm;
    addFocus(out, {
      id: `bazi_dm_${dm}`,
      skillId,
      label: `日主${dmFull}`,
      category: "日主核心",
      priority: 95,
      reason: `由当前八字日主「${dmFull}」字段直接提取。`,
      interpretation: `日主${dmFull}为命局核心坐标，需结合四柱透干十神与地支根气论强弱。`,
      searchTerms: [dmFull, dm],
    });
  }

  const branches = ["year", "month", "day", "hour"].map((k) => String(pillars[k]?.zhi || "")).filter(Boolean);
  const autoRels = detectBranchRelations(branches);
  const rawRels: string[] = Array.isArray(bazi.relations) ? bazi.relations.map(String) : [];

  autoRels.slice(0, 2).forEach((r, idx) => {
    addFocus(out, {
      id: `bazi_rel_${r.label}`,
      skillId,
      label: r.label,
      category: "冲合刑害",
      priority: 92 - idx * 2,
      reason: `由当前四柱地支（${branches.join(" ")}）实算命中${r.kind}「${r.label}」。`,
      interpretation: `四柱见${r.label}，主宫位与十神气机发生牵动，流年大运再引动时易见明显事件节点。`,
      searchTerms: [r.term, r.kind, r.label.slice(0, 2), "冲合"],
    });
  });

  if (autoRels.length === 0 && rawRels.length > 0) {
    const topRel = rawRels[0];
    addFocus(out, {
      id: `bazi_raw_rel_${topRel}`,
      skillId,
      label: topRel,
      category: "冲合刑害",
      priority: 90,
      reason: `由当前盘面刑冲合害字段命中「${topRel}」。`,
      interpretation: `命局存在「${topRel}」组合，需重点考察受牵动宫位与岁运引动时机。`,
      searchTerms: [topRel, topRel.slice(0, 2), "冲合"],
    });
  }

  const tenGodEntries: Array<{ pos: string; name: string }> = [];
  for (const [k, posLabel] of [
    ["month", "月干"],
    ["hour", "时干"],
    ["year", "年干"],
  ] as const) {
    const ss = String(pillars[k]?.shi_shen_gan || "").trim();
    if (ss && ss !== "元男" && ss !== "元女" && ss !== "日主") {
      tenGodEntries.push({ pos: posLabel, name: ss });
    }
  }
  tenGodEntries.slice(0, 2).forEach((tg, idx) => {
    addFocus(out, {
      id: `bazi_shishen_${tg.pos}_${tg.name}`,
      skillId,
      label: `${tg.pos}透${tg.name}`,
      category: "十神格局",
      priority: 85 - idx * 3,
      reason: `由当前四柱${tg.pos}实透十神「${tg.name}」提取，主外显心性与格局取象。`,
      interpretation: `${tg.pos}透出${tg.name}，须察其是否得月令通根以及是否受克制或化泄。`,
      searchTerms: [tg.name, `${tg.name}格`],
    });
  });

  const shenshaList: string[] = [];
  for (const k of ["day", "year", "month", "hour"]) {
    const arr = pillars[k]?.shen_sha;
    if (Array.isArray(arr)) {
      for (const s of arr) {
        const clean = String(s).trim();
        if (clean && !shenshaList.includes(clean)) shenshaList.push(clean);
      }
    }
  }
  shenshaList.slice(0, 2).forEach((ss, idx) => {
    addFocus(out, {
      id: `bazi_shensha_${ss}`,
      skillId,
      label: `神煞·${ss}`,
      category: "神煞参考",
      priority: 74 - idx * 2,
      reason: `由当前四柱神煞字段实际命中「${ss}」。`,
      interpretation: `神煞「${ss}」作辅助取象，须以日主五行喜忌与格局清浊为先，不可单凭神煞定吉凶。`,
      searchTerms: [ss],
    });
  });

  return out;
}

export function extractZiweiFocuses(skillId: string, ziwei: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  if (!ziwei || typeof ziwei !== "object" || Array.isArray(ziwei)) return out;
  const palaces: any[] = Array.isArray(ziwei.palaces) ? ziwei.palaces : [];
  const ming = palaces.find((p) => p && typeof p === "object" && (p.name === "命宫" || p.is_ming === true));
  const hasMajorArr = Boolean(ming && Array.isArray(ming.major_stars));
  const majorStars: string[] = hasMajorArr
    ? ming.major_stars
        .map((s: any) => (typeof s === "string" ? s.trim() : s && typeof s === "object" && typeof s.name === "string" ? s.name.trim() : ""))
        .filter(Boolean)
    : [];

  if (majorStars.length > 0) {
    const starLabel = majorStars.slice(0, 2).join("·");
    addFocus(out, {
      id: `ziwei_ming_${starLabel}`,
      skillId,
      label: `命宫主星·${starLabel}`,
      category: "命宫主星",
      priority: 100,
      reason: `由当前紫微盘命宫（${ziwei.ming_palace || ming?.earthly_branch || "命宫"}）实坐主星「${starLabel}」判定。`,
      interpretation: `命宫坐${starLabel}，决定先天禀赋与行事底色，须兼看三方四正（财帛、官禄、迁移）会照吉煞。`,
      searchTerms: [...majorStars.slice(0, 2), "命宫"],
    });
  } else if (ming && hasMajorArr && ming.major_stars.length === 0) {
    addFocus(out, {
      id: "ziwei_ming_empty",
      skillId,
      label: "命宫无正曜（借对宫）",
      category: "命宫格局",
      priority: 98,
      reason: `当前紫微盘命宫主星为空，依紫微斗数成例须借迁移宫主星参断。`,
      interpretation: `命无正曜主适应力强且易受环境与迁移宫主星影响，需重点对照迁移宫星曜庙旺。`,
      searchTerms: ["命无正曜", "迁移宫", "命宫"],
    });
  }

  const mutagens: any[] = Array.isArray(ziwei.birth_mutagens) ? ziwei.birth_mutagens : [];
  let mutCount = 0;
  for (let idx = 0; idx < mutagens.length && mutCount < 2; idx++) {
    const m = mutagens[idx];
    if (!m || typeof m !== "object") continue;
    const star = typeof m.star === "string" ? m.star.trim() : "";
    const mut = typeof m.mutagen === "string" ? m.mutagen.trim() : "";
    if (!star || !mut) continue;
    addFocus(out, {
      id: `ziwei_sihua_${star}_${mut}`,
      skillId,
      label: `${star}${mut}`,
      category: "生年四化",
      priority: 94 - mutCount * 3,
      reason: `由当前生年干四化表实算命中「${star}${mut}」。`,
      interpretation: `生年${mut}落于${star}，为全盘气机枢纽之一，须察其所落宫位及大限流年叠宫引动。`,
      searchTerms: [`${star}${mut}`, star, mut],
    });
    mutCount++;
  }

  if (ziwei.five_elements_class) {
    const cls = String(ziwei.five_elements_class);
    addFocus(out, {
      id: `ziwei_wxj_${cls}`,
      skillId,
      label: `五行局·${cls}`,
      category: "五行局",
      priority: 80,
      reason: `由当前紫微盘五行局字段「${cls}」直接提取，决定紫微星落宫与起运岁数。`,
      interpretation: `${cls}为起大限与安紫微星之根基，宜对照命身宫星曜刚柔综合权衡。`,
      searchTerms: [cls, "五行局"],
    });
  }

  return out;
}

export function extractLiuyaoFocuses(skillId: string, ctx: any): ChartClassicFocus[] {
  const out: ChartClassicFocus[] = [];
  const orig = String(ctx?.original_hexagram || "").trim();
  const changed = String(ctx?.changed_hexagram || "").trim();
  const moving: any[] = Array.isArray(ctx?.moving_lines) ? ctx.moving_lines : [];

  if (moving.length > 0 && orig) {
    const mvDesc = moving.map((m) => (typeof m === "number" ? `第${m}爻` : String(m))).join("、");
    addFocus(out, {
      id: `liuyao_moving_${orig}_${changed || "none"}`,
      skillId,
      label: changed ? `${orig}之${changed}（${mvDesc}动）` : `${orig}（${mvDesc}动）`,
      category: "动爻变卦",
      priority: 100,
      reason: `由当前摇卦动爻（${mvDesc}）与本卦「${orig}」${changed ? `→变卦「${changed}」` : ""}真实组合判定。`,
      interpretation: `卦以动爻为机枢：本卦表当下态势，动爻指变化触发点，变卦示趋势落点，须以用神旺衰生克裁断。`,
      searchTerms: [orig.replace(/卦$/, ""), orig, ...(changed ? [changed.replace(/卦$/, "")] : []), "动爻", "用神"],
    });
  } else if (orig) {
    addFocus(out, {
      id: `liuyao_static_${orig}`,
      skillId,
      label: `${orig}（静卦）`,
      category: "本卦静象",
      priority: 96,
      reason: `当前卦象无动爻（静卦），以本卦「${orig}」世应旺衰与日辰月建生克为主。`,
      interpretation: `六爻静卦无动变牵扯，专看用神与世爻在月建、日辰下之旺相休囚及暗动、旬空。`,
      searchTerms: [orig.replace(/卦$/, ""), orig, "静卦", "世应"],
    });
  }

  const lines: any[] = Array.isArray(ctx?.lines) ? ctx.lines : [];
  const shiLine = lines.find((l) => l?.is_shi || String(l?.shi_ying || "").includes("世"));
  const yingLine = lines.find((l) => l?.is_ying || String(l?.shi_ying || "").includes("应"));
  if (shiLine || yingLine) {
    const shiTxt = shiLine ? `${shiLine.liu_qin || ""}${shiLine.zhi || ""}${shiLine.liu_shen ? `(${shiLine.liu_shen})` : ""}` : "世爻";
    const yingTxt = yingLine ? `${yingLine.liu_qin || ""}${yingLine.zhi || ""}` : "应爻";
    addFocus(out, {
      id: `liuyao_shiying_${shiTxt}_${yingTxt}`,
      skillId,
      label: `世应·${shiTxt} / ${yingTxt}`,
      category: "世应关系",
      priority: 90,
      reason: `由当前卦盘世爻「${shiTxt}」与应爻「${yingTxt}」实盘落位提取。`,
      interpretation: `世为己方、应为所问对象或环境，世应生合主顺、冲克主阻，仍须兼参所占之事的专属用神。`,
      searchTerms: ["世应", ...(shiLine?.liu_qin ? [String(shiLine.liu_qin)] : []), ...(shiLine?.liu_shen ? [String(shiLine.liu_shen)] : [])],
    });
  }

  return out;
}
