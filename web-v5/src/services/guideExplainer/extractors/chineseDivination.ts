import type {
  GuidedPilotFocus,
  PilotActualBasisField,
  PilotQuestionIntent,
} from "../types";
import {
  buildGlossaryTerms,
  extractValidSizhu,
  hasConflictingSystemTag,
  INTENT_LABELS,
  isPlainObject,
  isValidGanZhi,
  makeFocus,
  nonEmptyString,
  parseFiniteNumber,
  parseStrictIntInRange,
  parseValidLiuyaoMoving,
  VALID_28_MANSIONS_FULL,
  VALID_BRANCHES,
  VALID_TRIGRAMS,
  VALID_WX,
} from "../shared";

const VALID_QIZHENG_PALACES = new Set([
  "命宫", "财帛", "兄弟", "田宅", "男女", "奴仆", "夫妻", "疾厄", "迁移", "官禄", "福德", "相貌",
]);
const VALID_XIAOLIUREN_NAMES = new Set(["大安", "留连", "速喜", "赤口", "小吉", "空亡"]);
const VALID_JINKOUJUE_POSITIONS = new Set(["人元", "贵神", "将神", "地分"]);

export function extractQizhengFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["qizheng-siyu", "七政四余"])) return [];

  const rawBranch = nonEmptyString(ctx.ming_branch);
  const mingBranch = VALID_BRANCHES.has(rawBranch) ? rawBranch : "";
  const rawMansion = nonEmptyString(ctx.ming_mansion);
  const mingMansion = VALID_28_MANSIONS_FULL.has(rawMansion) ? rawMansion : "";

  const rawBodies = Array.isArray(ctx.eleven_bodies) ? ctx.eleven_bodies : [];
  interface ValidBody {
    origIdx: number;
    name: string;
    palace: string;
    mansion: string;
    branch: string;
    longitude: number | null;
    retrograde: boolean | null;
  }
  const validBodies: ValidBody[] = [];
  for (let origIdx = 0; origIdx < rawBodies.length; origIdx++) {
    const b = rawBodies[origIdx];
    if (!isPlainObject(b)) continue;
    const name = nonEmptyString(b.name);
    const palace = nonEmptyString(b.palace);
    const mansion = nonEmptyString(b.mansion);
    const branch = nonEmptyString(b.branch);
    if (!name) continue;
    const validPal = VALID_QIZHENG_PALACES.has(palace) ? palace : "";
    const validMan = VALID_28_MANSIONS_FULL.has(mansion) ? mansion : "";
    const validBr = VALID_BRANCHES.has(branch) ? branch : "";
    if (!validPal && !validMan) continue;
    const lon = parseFiniteNumber(b.longitude ?? b.lon);
    const validLon = lon !== null && lon >= 0 && lon <= 360 ? lon : null;
    const retro = typeof b.retrograde === "boolean" ? b.retrograde : null;
    validBodies.push({
      origIdx,
      name,
      palace: validPal,
      mansion: validMan,
      branch: validBr,
      longitude: validLon,
      retrograde: retro,
    });
  }

  if (!mingBranch && !mingMansion && validBodies.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  // 1. 立命宫位与立命宿
  if (mingBranch || mingMansion) {
    const basis: PilotActualBasisField[] = [];
    if (mingBranch) basis.push({ fieldPath: "ming_branch", label: "立命地支宫", value: `${mingBranch}宫` });
    if (mingMansion) basis.push({ fieldPath: "ming_mansion", label: "立命入宿", value: mingMansion });
    out.push(
      makeFocus({
        id: `qizheng_ming_${mingBranch || "none"}_${mingMansion || "none"}`,
        skillId: "qizheng-siyu",
        category: "立命主轴",
        label: [mingBranch ? `立命${mingBranch}宫` : "", mingMansion].filter(Boolean).join(" · "),
        vernacularTitle: "你的先天立命坐标与入宿底色",
        vernacularSummary: `本盘实算${mingBranch ? `立命在「${mingBranch}宫」` : "立命入宿"}${mingMansion ? `（入宿「${mingMansion}」）` : ""}。七政四余以立命宫为全盘坐标原点，用来统筹十二宫强弱与恩用仇难关系（本盘聚焦静态星宿结构）。`,
        priority: 96,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["立命宫位", "二十八宿", "七政四余"]),
        searchTerms: [mingMansion, mingBranch ? `${mingBranch}宫` : "", "立命"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《果老星宗》《宿曜经》公版原典原文，聚焦本命星宿格局。",
      })
    );
  }

  // 2. 按所问意图定位对应宫位星曜
  const intentPalaceMap: Partial<Record<PilotQuestionIntent, { palace: string; title: string; why: string }>> = {
    career: { palace: "官禄", title: "事业与职场落星（官禄宫）", why: "你当前问事业/职场，优先察看实落官禄宫的星曜与宿度。" },
    wealth: { palace: "财帛", title: "资源与求财落星（财帛宫）", why: "你当前问财运/资源，优先察看实落财帛宫的星曜。" },
    relationship: { palace: "夫妻", title: "伴侣互动落星（夫妻宫）", why: "你当前问感情/婚姻，优先察看实落夫妻宫的星曜。" },
    health: { palace: "疾厄", title: "身心负荷落星（疾厄宫）", why: "你当前问身心健康，优先察看实落疾厄宫的星曜（不可替代医疗诊断）。" },
  };
  const iRule = intentPalaceMap[intent];
  if (iRule) {
    const palHits = validBodies.filter((b) => b.palace === iRule.palace);
    if (palHits.length > 0) {
      const top = palHits[0];
      const names = palHits.map((b) => b.name).join("、");
      out.push(
        makeFocus({
          id: `qizheng_intent_${top.origIdx}_${iRule.palace}`,
          skillId: "qizheng-siyu",
          category: "所问主宫",
          label: `${iRule.palace}宫 · ${names}`,
          vernacularTitle: iRule.title,
          vernacularSummary: `${iRule.why} 本盘实有「${names}」落入${iRule.palace}宫${top.mansion ? `（代表入宿：${top.mansion}）` : ""}，解读时宜按《果老星宗》参看宫主与星宿生克。`,
          priority: 108,
          questionIntent: intent,
          questionRelevanceNote: `你提问聚焦「${INTENT_LABELS[intent]}」，已置顶实落「${iRule.palace}宫」的真实星曜。`,
          actualBasis: palHits.slice(0, 3).map((b) => ({
            fieldPath: `eleven_bodies[${b.origIdx}]`,
            label: `${b.name}落位`,
            value: `${b.palace}宫${b.mansion ? `·${b.mansion}` : ""}${b.longitude !== null ? ` (${b.longitude.toFixed(1)}°)` : ""}`,
          })),
          glossaryTerms: buildGlossaryTerms(["七政四余", "二十八宿"]),
          searchTerms: [iRule.palace, top.name, top.mansion].filter(Boolean),
          hasLocalVerbatimBooks: true,
          provenanceBoundaryNote: "可对照本地《果老星宗》《宿曜经》公版原典。",
        })
      );
    }
  }

  // 3. 太阳 / 太阴 核心星曜落宫入宿（保留合法 0.0° 与原始索引）
  for (const [starKey, prio, desc] of [
    ["太阳", 92, "太阳主外显志向、官禄声望与核心行动力。"],
    ["太阴", 89, "太阴主内在情绪、田宅安稳与人际滋养。"],
  ] as const) {
    const b = validBodies.find((x) => x.name.includes(starKey));
    if (!b) continue;
    const basis: PilotActualBasisField[] = [];
    if (b.palace) basis.push({ fieldPath: `eleven_bodies[${b.origIdx}].palace`, label: `${b.name}落宫`, value: `${b.palace}宫` });
    if (b.mansion) basis.push({ fieldPath: `eleven_bodies[${b.origIdx}].mansion`, label: "入宿", value: b.mansion });
    if (b.longitude !== null) basis.push({ fieldPath: `eleven_bodies[${b.origIdx}].longitude`, label: "实算黄经", value: `${b.longitude.toFixed(1)}°` });
    out.push(
      makeFocus({
        id: `qizheng_body_${b.origIdx}_${b.name}`,
        skillId: "qizheng-siyu",
        category: "日月星度",
        label: `${b.name}${b.palace ? `落${b.palace}宫` : ""}${b.mansion ? ` · ${b.mansion}` : ""}`,
        vernacularTitle: `${b.name}所落宫位与星宿`,
        vernacularSummary: `本盘「${b.name}」实落${b.palace ? `「${b.palace}宫」` : ""}${b.mansion ? `（入宿「${b.mansion}」）` : ""}${b.longitude !== null ? `，黄经 ${b.longitude.toFixed(1)}°` : ""}。${desc}`,
        priority: prio,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["七政四余", "二十八宿"]),
        searchTerms: [b.name, b.mansion, b.palace].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《果老星宗》《宿曜经》公版原典。",
      })
    );
  }

  // 4. 逆行五星提示（仅当显式 retrograde === true 且为五星时展示）
  const retroBodies = validBodies.filter(
    (b) => b.retrograde === true && !b.name.includes("罗睺") && !b.name.includes("计都")
  );
  if (retroBodies.length > 0) {
    const first = retroBodies[0];
    out.push(
      makeFocus({
        id: `qizheng_retro_${first.origIdx}_${first.name}`,
        skillId: "qizheng-siyu",
        category: "五星逆行",
        label: `逆行 · ${retroBodies.map((x) => x.name).join(" / ")}`,
        vernacularTitle: "盘内实测逆行行星提示",
        vernacularSummary: `天文星历实测本盘「${retroBodies.map((x) => `${x.name}${x.palace ? `(${x.palace}宫)` : ""}`).join("、")}」处于逆行状态，传统多主对应宫位事项需反复打磨、先蓄势后推进。`,
        priority: 86,
        questionIntent: intent,
        actualBasis: retroBodies.slice(0, 3).map((b) => ({
          fieldPath: `eleven_bodies[${b.origIdx}].retrograde`,
          label: `${b.name}状态`,
          value: `逆行${b.palace ? `（${b.palace}宫）` : ""}`,
        })),
        glossaryTerms: buildGlossaryTerms(["七政四余"]),
        searchTerms: ["逆行", first.name, first.palace].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《果老星宗》星曜顺逆论断原文。",
      })
    );
  }

  return out;
}

export function extractDayanYijingFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["dayan-yijing", "大衍筮法"])) return [];

  const orig = nonEmptyString(ctx.original_hexagram);
  const changed = nonEmptyString(ctx.changed_hexagram);
  const hasMovingArr = Array.isArray(ctx.moving_lines);
  const rawMoving = hasMovingArr ? (ctx.moving_lines as unknown[]) : [];
  const validMoving = rawMoving
    .map((m) => parseValidLiuyaoMoving(m))
    .filter((x): x is { num: number | null; label: string } => x !== null);
  const explicitStatic = hasMovingArr && rawMoving.length === 0;

  const rawLines = Array.isArray(ctx.lines) ? (ctx.lines as unknown[]) : [];
  const validLines = rawLines
    .map((v, origIdx) => ({ v: parseStrictIntInRange(v, 6, 9), origIdx }))
    .filter((x): x is { v: number; origIdx: number } => x.v !== null);

  const gz = extractValidSizhu(ctx.gan_zhi);
  if (!orig && validLines.length === 0) return [];

  const out: GuidedPilotFocus[] = [];
  if (orig) {
    const hasMove = validMoving.length > 0;
    const hasValidChange = Boolean(changed && !changed.includes("无动爻") && !changed.includes("静卦"));
    const mvDesc = validMoving.map((m) => m.label).join("、");
    const basis: PilotActualBasisField[] = [{ fieldPath: "original_hexagram", label: "本卦", value: orig }];
    if (hasMove) basis.push({ fieldPath: "moving_lines", label: "动爻", value: mvDesc });
    else if (explicitStatic) basis.push({ fieldPath: "moving_lines", label: "动爻", value: "无（静卦）" });
    if (hasMove && hasValidChange) basis.push({ fieldPath: "changed_hexagram", label: "之卦（变卦）", value: changed });
    if (gz) basis.push({ fieldPath: "gan_zhi", label: "起卦干支", value: gz });

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你关注事业/职场抉择，大衍筮法重在通过本卦与动爻辞看进退节奏与取舍原则。",
      wealth: "你关注财务/资源问题，宜依卦辞盈虚消息衡量守成或投入时机。",
      relationship: "你关注感情/人际互动，宜对照卦象内外相应与动爻变向观察磨合方式。",
      timing_event: "你关注单次具体事件进展，大衍筮法聚焦当次事态脉络，不套用本命长程运限。",
    };

    out.push(
      makeFocus({
        id: `dayan_hex_${orig}_${hasMove ? mvDesc : explicitStatic ? "static" : "orig"}`,
        skillId: "dayan-yijing",
        category: hasMove ? "大衍动变" : explicitStatic ? "大衍静卦" : "大衍本卦",
        label: hasMove
          ? hasValidChange
            ? `${orig} → ${changed}（${mvDesc}动）`
            : `${orig}（${mvDesc}动）`
          : explicitStatic
          ? `${orig}（静卦）`
          : orig,
        vernacularTitle: hasMove
          ? "古法十八变成卦与核心动爻"
          : explicitStatic
          ? "古法十八变成卦（六爻安静）"
          : "古法十八变实录本卦",
        vernacularSummary: hasMove
          ? `依《系辞》四营十八变成「${orig}」，${mvDesc}发动${hasValidChange ? `化为之卦「${changed}」` : ""}。传统断法先看本卦主旨，再重点核对动爻爻辞。`
          : explicitStatic
          ? `成卦「${orig}」六爻皆静，传统依本卦卦辞整体取义，代表当下局面相对定型。`
          : `本盘实录本卦「${orig}」（未含动变明细，仅按实有本卦对照《周易》卦辞）。`,
        priority: 102,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms([
          "四营十八变",
          "本卦",
          ...(hasMove ? ["动爻", ...(hasValidChange ? ["变卦"] : [])] : explicitStatic ? ["静卦"] : []),
        ]),
        searchTerms: [orig.replace(/卦$/, ""), orig, ...(hasMove && hasValidChange ? [changed.replace(/卦$/, "")] : [])].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地公版《周易》全本卦辞与爻辞原文，聚焦当次问事，不引入本命多年运限。",
      })
    );
  }

  if (validLines.length > 0) {
    const oldLines = validLines.filter((x) => x.v === 6 || x.v === 9);
    out.push(
      makeFocus({
        id: `dayan_lines_${validLines.map((x) => x.v).join("")}`,
        skillId: "dayan-yijing",
        category: "六爻数值",
        label: `成卦爻值 · ${validLines.map((x) => x.v).join(",")}`,
        vernacularTitle: "老阳老阴与少阳少阴构成",
        vernacularSummary: `实录六爻数值为「${validLines.map((x) => `第${x.origIdx + 1}爻=${x.v}`).join("、")}」${oldLines.length > 0 ? `，其中含 ${oldLines.length} 个变爻（6 老阴 / 9 老阳）` : "，全为不变之少阳/少阴"}。`,
        priority: 86,
        questionIntent: intent,
        actualBasis: validLines.slice(0, 6).map((x) => ({
          fieldPath: `lines[${x.origIdx}]`,
          label: `第${x.origIdx + 1}爻`,
          value: String(x.v),
        })),
        glossaryTerms: buildGlossaryTerms(["四营十八变"]),
        searchTerms: [orig.replace(/卦$/, ""), "大衍"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地公版《周易》原文。",
      })
    );
  }

  return out;
}

export function extractLianshanFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["lianshan-yi", "连山易"])) return [];

  const hex = nonEmptyString(ctx.hexagram);
  const rawUpper = nonEmptyString(ctx.upper);
  const upper = VALID_TRIGRAMS.has(rawUpper) ? rawUpper : "";
  const rawLower = nonEmptyString(ctx.lower);
  const lower = VALID_TRIGRAMS.has(rawLower) ? rawLower : "";
  const mv = parseStrictIntInRange(ctx.moving_line, 1, 6);

  if (!hex && (!upper || !lower)) return [];

  const basis: PilotActualBasisField[] = [];
  if (hex) basis.push({ fieldPath: "hexagram", label: "连山成卦", value: hex });
  if (upper) basis.push({ fieldPath: "upper", label: "上卦", value: upper });
  if (lower) basis.push({ fieldPath: "lower", label: "下卦", value: lower });
  if (mv !== null) basis.push({ fieldPath: "moving_line", label: "动爻", value: `第${mv}爻` });

  const relMap: Partial<Record<PilotQuestionIntent, string>> = {
    career: "你当前问事业/推进，连山以艮山止蓄为首，适合审视当下该暂停蓄力还是择机转折。",
    relationship: "你当前问关系互动，可借上下卦内外对应观察双方边界与节奏。",
    timing_event: "你当前问近期节点，重点看实录动爻提示的阶段转换点。",
  };

  return [
    makeFocus({
      id: `lianshan_${hex || `${upper}${lower}`}_${mv ?? "nomv"}`,
      skillId: "lianshan-yi",
      category: "艮首成卦",
      label: `${hex || `${upper}上${lower}下`}${mv !== null ? `（第${mv}爻动）` : ""}`,
      vernacularTitle: "连山古易象数主旨与转折位",
      vernacularSummary: `本次排得「${hex || `${upper}上${lower}下`}」${upper && lower ? `（上${upper}下${lower}）` : ""}${mv !== null ? `，动在第 ${mv} 爻` : ""}。先秦《连山》原典早已散佚，本模块作为象数思路参考，重点借上下卦意象观察蓄势与转折。`,
      priority: 100,
      questionIntent: intent,
      questionRelevanceNote: relMap[intent],
      actualBasis: basis,
      glossaryTerms: buildGlossaryTerms(["艮首古易", "本卦", ...(mv !== null ? ["动爻"] : [])]),
      searchTerms: [hex.replace(/卦$/, ""), upper, lower].filter(Boolean),
      hasLocalVerbatimBooks: true,
      provenanceBoundaryNote: "先秦《连山》原典已佚，本地仅对照公版《周易》卦象参看，严禁伪造先秦连山古文。",
    }),
  ];
}

export function extractMeihuaFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["meihua-yishu", "梅花易数"])) return [];

  const orig = nonEmptyString(ctx.original);
  const hu = nonEmptyString(ctx.mutual_hu);
  const changed = nonEmptyString(ctx.changed);
  const mv = parseStrictIntInRange(ctx.moving_line, 1, 6);
  const rawTi = nonEmptyString(ctx.ti_trigram);
  const tiTri = VALID_TRIGRAMS.has(rawTi) ? rawTi : "";
  const rawTiEl = nonEmptyString(ctx.ti_element);
  const tiEl = VALID_WX.has(rawTiEl) ? rawTiEl : "";
  const rawYong = nonEmptyString(ctx.yong_trigram);
  const yongTri = VALID_TRIGRAMS.has(rawYong) ? rawYong : "";
  const rawYongEl = nonEmptyString(ctx.yong_element);
  const yongEl = VALID_WX.has(rawYongEl) ? rawYongEl : "";
  const rel = nonEmptyString(ctx.relation);

  if (!orig && !tiTri && !yongTri && !rel) return [];
  const out: GuidedPilotFocus[] = [];

  if (tiTri || yongTri || rel) {
    const basis: PilotActualBasisField[] = [];
    if (tiTri) basis.push({ fieldPath: "ti_trigram", label: "体卦（代表自己）", value: `${tiTri}${tiEl ? `(${tiEl})` : ""}` });
    if (yongTri) basis.push({ fieldPath: "yong_trigram", label: "用卦（代表事态）", value: `${yongTri}${yongEl ? `(${yongEl})` : ""}` });
    if (rel) basis.push({ fieldPath: "relation", label: "体用生克", value: rel });

    const relNoteMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问工作/面试/合作，体卦看自身状态，用卦看岗位或对方条件，体用生克直指难易度。",
      wealth: "你问求财/收益，用生体与体克用通常利推进，体生用则需防范投入大于回报。",
      relationship: "你问感情互动，体用比和或相生利于磨合，相克则需留意沟通摩擦。",
      timing_event: "你问近期具体事件，梅花易数以体用生克为核心抓手，不套用本命长程大运。",
    };

    out.push(
      makeFocus({
        id: `meihua_tiyong_${tiTri || "x"}_${yongTri || "y"}`,
        skillId: "meihua-yishu",
        category: "体用生克",
        label: [
          tiTri ? `体${tiTri}${tiEl ? `(${tiEl})` : ""}` : "",
          yongTri ? `用${yongTri}${yongEl ? `(${yongEl})` : ""}` : "",
          rel ? rel.split("（")[0] : "",
        ]
          .filter(Boolean)
          .join(" · "),
        vernacularTitle: "梅花核心：自己与所问事态的五行生克",
        vernacularSummary: `${tiTri ? `体卦为「${tiTri}${tiEl ? `·${tiEl}` : ""}」（代表你方），` : ""}${yongTri ? `用卦为「${yongTri}${yongEl ? `·${yongEl}` : ""}」（代表所问对象/事情），` : ""}${rel ? `判定为「${rel}」` : "请结合五行生克衡量助力与阻力"}。`,
        priority: 108,
        questionIntent: intent,
        questionRelevanceNote: relNoteMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["体用生克"]),
        searchTerms: ["体用", rel.split("（")[0], tiTri, yongTri].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《梅花易数》（部分卷目原文·缺卷四至五已标缺）与《周易》全本原文。",
      })
    );
  }

  if (orig) {
    const basis: PilotActualBasisField[] = [{ fieldPath: "original", label: "本卦（现状）", value: orig }];
    if (hu) basis.push({ fieldPath: "mutual_hu", label: "互卦（过程）", value: hu });
    if (changed) basis.push({ fieldPath: "changed", label: "变卦（结果）", value: changed });
    if (mv !== null) basis.push({ fieldPath: "moving_line", label: "动爻", value: `第${mv}爻` });
    out.push(
      makeFocus({
        id: `meihua_hex_${orig}_${changed || "none"}_${mv ?? "nomv"}`,
        skillId: "meihua-yishu",
        category: "本互变卦",
        label: [orig, hu ? `互${hu}` : "", changed ? `变${changed}` : ""].filter(Boolean).join(" → "),
        vernacularTitle: "事情的现状、中间过程与后续走向",
        vernacularSummary: `本卦「${orig}」看眼下开端${hu ? `，互卦「${hu}」看中间演变` : ""}${changed ? `，变卦「${changed}」看最终落点` : ""}${mv !== null ? `（第 ${mv} 爻动）` : ""}。`,
        priority: 96,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["本卦", ...(hu ? ["互卦"] : []), ...(changed ? ["变卦"] : []), ...(mv !== null ? ["动爻"] : [])]),
        searchTerms: [orig.replace(/卦$/, ""), ...(changed ? [changed.replace(/卦$/, "")] : []), "体用"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《梅花易数》（部分卷目已标缺）与《周易》全本原文。",
      })
    );
  }

  return out;
}

export function extractXiaoliurenFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["xiaoliuren-divination", "小六壬"])) return [];

  const finalObj = isPlainObject(ctx.final) ? ctx.final : null;
  const finalName = finalObj ? nonEmptyString(finalObj.name) : "";
  const validFinalName = VALID_XIAOLIUREN_NAMES.has(finalName) ? finalName : "";

  const rawSteps = Array.isArray(ctx.steps) ? (ctx.steps as unknown[]) : [];
  const validSteps = rawSteps
    .map((s, origIdx) => {
      if (!isPlainObject(s)) return null;
      const name = nonEmptyString(s.name);
      if (!VALID_XIAOLIUREN_NAMES.has(name)) return null;
      const element = nonEmptyString(s.element);
      const nature = nonEmptyString(s.nature);
      return { origIdx, name, element: VALID_WX.has(element) ? element : "", nature };
    })
    .filter((x): x is { origIdx: number; name: string; element: string; nature: string } => x !== null);

  if (!validFinalName && validSteps.length === 0) return [];
  const out: GuidedPilotFocus[] = [];

  if (validFinalName && finalObj) {
    const el = VALID_WX.has(nonEmptyString(finalObj.element)) ? nonEmptyString(finalObj.element) : "";
    const nature = nonEmptyString(finalObj.nature);
    const summary = nonEmptyString(finalObj.summary);
    const basis: PilotActualBasisField[] = [{ fieldPath: "final.name", label: "落宫主象", value: validFinalName }];
    if (el) basis.push({ fieldPath: "final.element", label: "五行", value: el });
    if (nature) basis.push({ fieldPath: "final.nature", label: "吉凶倾向", value: nature });

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问工作/职场小事，重点看终宫是否宜主动推进或先避口舌延误。",
      wealth: "你问求财/交易，空亡与赤口需先核清条款，大安/速喜/小吉更利落实。",
      relationship: "你问感情/沟通，留连主缓、赤口防争执、小吉与速喜利和合传讯。",
      timing_event: "你问近期小事进展，小六壬聚焦当次速占，不延伸至长程本命周期。",
    };

    out.push(
      makeFocus({
        id: `xlr_final_${validFinalName}`,
        skillId: "xiaoliuren-divination",
        category: "终宫主断",
        label: `${validFinalName}${nature ? `（${nature}）` : ""}`,
        vernacularTitle: `小六壬落宫核心提示：${validFinalName}`,
        vernacularSummary: `本次终落「${validFinalName}」${el ? `（五行属${el}${nature ? ` · ${nature}` : ""}）` : ""}${summary ? `：${summary}` : "。适合作为单次小事的轻量节奏参考。"}`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["小六壬六宫"]),
        searchTerms: [validFinalName, "小六壬"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《玉匣记》公版原文与六宫整理口诀，无匹配不硬配。",
      })
    );
  }

  if (validSteps.length > 0) {
    out.push(
      makeFocus({
        id: `xlr_steps_${validSteps.map((s) => `${s.origIdx}_${s.name}`).join("_")}`,
        skillId: "xiaoliuren-divination",
        category: "三传轨迹",
        label: validSteps.map((s) => s.name).join(" → "),
        vernacularTitle: "事情起承转合的掌诀节奏",
        vernacularSummary: `三传依次经过「${validSteps.map((s) => s.name).join(" → ")}」，用来观察从开端、过程到落点的顺滞变化。`,
        priority: 92,
        questionIntent: intent,
        actualBasis: validSteps.map((s) => ({
          fieldPath: `steps[${s.origIdx}].name`,
          label: `第${s.origIdx + 1}步`,
          value: s.name,
        })),
        glossaryTerms: buildGlossaryTerms(["小六壬六宫"]),
        searchTerms: validSteps.map((s) => s.name),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《玉匣记》原文与通行六宫口诀。",
      })
    );
  }

  return out;
}

export function extractLiurenFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["liuren-skill", "大六壬"])) return [];

  const rawRi = nonEmptyString(ctx.ri_gan_zhi);
  const riGz = isValidGanZhi(rawRi) ? rawRi : "";
  const rawYj = nonEmptyString(ctx.yue_jiang);
  const yj = VALID_BRANCHES.has(rawYj) ? rawYj : "";
  const rawSc = nonEmptyString(ctx.shi_chen);
  const sc = VALID_BRANCHES.has(rawSc) ? rawSc : "";
  const rawChuan = Array.isArray(ctx.san_chuan) ? (ctx.san_chuan as unknown[]) : [];
  const validChuan = rawChuan
    .map((c, origIdx) => {
      const s = nonEmptyString(c);
      return VALID_BRANCHES.has(s) ? { origIdx, zhi: s } : null;
    })
    .filter((x): x is { origIdx: number; zhi: string } => x !== null);
  const sizhu = extractValidSizhu(ctx.sizhu);

  if (!yj && !sc && validChuan.length === 0 && !riGz) return [];
  const out: GuidedPilotFocus[] = [];

  if (validChuan.length > 0) {
    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问职场/合作脉络，三传分别对应事情发端（初传）、过程变数（中传）与终局落点（末传）。",
      relationship: "你问感情/人际纠葛，大六壬擅长通过三传先后演化还原双方真实态度变化。",
      wealth: "你问求财/交易，须看初传发用是否通畅、末传归宿是否落空或耗损。",
      timing_event: "你问单次具体事件，三传顺序直观呈现推进脉络，不套用本命多年大运。",
    };
    const stageNames = ["初传", "中传", "末传"];
    out.push(
      makeFocus({
        id: `liuren_sanchuan_${validChuan.map((c) => `${c.origIdx}_${c.zhi}`).join("_")}`,
        skillId: "liuren-skill",
        category: "三传演变",
        label: `三传 · ${validChuan.map((c) => c.zhi).join(" → ")}`,
        vernacularTitle: "事情的起因、过程与最终归宿（三传）",
        vernacularSummary: `本课实录三传为「${validChuan.map((c, i) => `${stageNames[c.origIdx] || `第${i + 1}传`}${c.zhi}`).join(" → ")}」，用来串联单次事件从开端发用到收尾落点的演变轨迹。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: validChuan.map((c) => ({
          fieldPath: `san_chuan[${c.origIdx}]`,
          label: stageNames[c.origIdx] || `三传[${c.origIdx}]`,
          value: c.zhi,
        })),
        glossaryTerms: buildGlossaryTerms(["三传", "月将加时"]),
        searchTerms: ["三传", ...validChuan.map((c) => c.zhi), riGz].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《大六壬指南》（部分卷目原文·缺卷四至五已标缺）。",
      })
    );
  }

  if (yj || sc || riGz) {
    const basis: PilotActualBasisField[] = [];
    if (riGz) basis.push({ fieldPath: "ri_gan_zhi", label: "日干支", value: riGz });
    if (yj) basis.push({ fieldPath: "yue_jiang", label: "过中气月将", value: `${yj}将` });
    if (sc) basis.push({ fieldPath: "shi_chen", label: "占时", value: `${sc}时` });
    if (sizhu) basis.push({ fieldPath: "sizhu", label: "起课四柱", value: sizhu });
    out.push(
      makeFocus({
        id: `liuren_yuejiang_${yj || "none"}_${sc || "none"}_${riGz || "none"}`,
        skillId: "liuren-skill",
        category: "月将加时",
        label: [riGz ? `${riGz}日` : "", yj ? `${yj}将` : "", sc ? `加${sc}时` : ""].filter(Boolean).join(" · "),
        vernacularTitle: "大六壬立课天地盘基准",
        vernacularSummary: `本课按太阳视黄经过中气换将定盘${yj && sc ? `，以「${yj}将」加临「${sc}时」` : ""}${riGz ? `（日干支：${riGz}）` : ""}，确立全盘主客与神将方位。`,
        priority: 95,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["月将加时", "三传"]),
        searchTerms: ["月将", riGz, yj].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《大六壬指南》（部分卷目已标缺）。",
      })
    );
  }

  return out;
}

export function extractTaiyiFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["taiyi-skill", "太乙神数"])) return [];

  const year = parseStrictIntInRange(ctx.year, 1, 3000);
  const jiNian = parseFiniteNumber(ctx.ji_nian);
  const juShu = parseStrictIntInRange(ctx.ju_shu, 1, 72);
  const zhuSuan = parseStrictIntInRange(ctx.zhu_suan, 0, 100);
  const keSuan = parseStrictIntInRange(ctx.ke_suan, 0, 100);
  const zhuKe = nonEmptyString(ctx.zhu_ke);

  if (year === null && juShu === null && zhuSuan === null && keSuan === null) return [];
  const out: GuidedPilotFocus[] = [];

  if (zhuSuan !== null || keSuan !== null || zhuKe) {
    const basis: PilotActualBasisField[] = [];
    if (zhuSuan !== null) basis.push({ fieldPath: "zhu_suan", label: "主算", value: String(zhuSuan) });
    if (keSuan !== null) basis.push({ fieldPath: "ke_suan", label: "客算", value: String(keSuan) });
    if (zhuKe) basis.push({ fieldPath: "zhu_ke", label: "主客态势", value: zhuKe });

    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你关注事业大势，主客算用于对照宜守正稳推还是顺势应变，不能替代个人本命细节。",
      wealth: "你关注宏观资源趋势，宜借主客强弱判断防守与主动出击的权重。",
    };

    out.push(
      makeFocus({
        id: `taiyi_zhuke_${zhuSuan ?? "x"}_${keSuan ?? "y"}`,
        skillId: "taiyi-skill",
        category: "主客算势",
        label: [
          zhuSuan !== null ? `主算${zhuSuan}` : "",
          keSuan !== null ? `客算${keSuan}` : "",
          zhuKe ? zhuKe.split("（")[0] : "",
        ]
          .filter(Boolean)
          .join(" / "),
        vernacularTitle: "守正主导（主）与主动应变（客）的力量对照",
        vernacularSummary: `${zhuSuan !== null && keSuan !== null ? `本局实算主算 ${zhuSuan}、客算 ${keSuan}` : "本局主客对比"}${zhuKe ? `，判势为「${zhuKe}」` : ""}。太乙神数属宏观年份大势模型，聚焦主客强弱与年度大局。`,
        priority: 104,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["主客算", "太乙积年"]),
        searchTerms: ["主算", "客算", "太乙"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《太乙金镜式经》公版原典原文，仅论宏观态势。",
      })
    );
  }

  if (year !== null || juShu !== null) {
    const basis: PilotActualBasisField[] = [];
    if (year !== null) basis.push({ fieldPath: "year", label: "推演年份", value: `${year}年` });
    if (juShu !== null) basis.push({ fieldPath: "ju_shu", label: "太乙局数", value: `第${juShu}局` });
    if (jiNian !== null && Number.isInteger(jiNian)) basis.push({ fieldPath: "ji_nian", label: "太乙积年", value: String(jiNian) });
    out.push(
      makeFocus({
        id: `taiyi_year_${year ?? "x"}_${juShu ?? "y"}`,
        skillId: "taiyi-skill",
        category: "积年定局",
        label: [year !== null ? `${year}年` : "", juShu !== null ? `第${juShu}局` : ""].filter(Boolean).join(" · "),
        vernacularTitle: "年度太乙排局坐标",
        vernacularSummary: `依太乙积年法定位${year !== null ? ` ${year} 年` : ""}${juShu !== null ? `入第 ${juShu} 局` : ""}，用于观察该年大局周期与主客基调。`,
        priority: 94,
        questionIntent: intent,
        actualBasis: basis,
        glossaryTerms: buildGlossaryTerms(["太乙积年"]),
        searchTerms: ["太乙", "积年", "局"].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《太乙金镜式经》公版原文。",
      })
    );
  }

  return out;
}

export function extractJinkoujueFocuses(
  ctx: Record<string, unknown>,
  _question: string,
  intent: PilotQuestionIntent
): GuidedPilotFocus[] {
  if (!isPlainObject(ctx)) return [];
  if (hasConflictingSystemTag(ctx, ["jinkoujue", "金口诀", "大六壬金口诀"])) return [];

  const rawPos = Array.isArray(ctx.four_positions) ? (ctx.four_positions as unknown[]) : [];
  interface ValidPos {
    origIdx: number;
    position: string;
    symbol: string;
    element: string;
    role: string;
  }
  const validPos: ValidPos[] = [];
  for (let origIdx = 0; origIdx < rawPos.length; origIdx++) {
    const p = rawPos[origIdx];
    if (!isPlainObject(p)) continue;
    const position = nonEmptyString(p.position);
    const symbol = nonEmptyString(p.symbol);
    if (!VALID_JINKOUJUE_POSITIONS.has(position) || !symbol) continue;
    const rawEl = nonEmptyString(p.element);
    const element = VALID_WX.has(rawEl) ? rawEl : "";
    const role = nonEmptyString(p.role);
    validPos.push({ origIdx, position, symbol, element, role });
  }

  const yongYao = nonEmptyString(ctx.yong_yao);
  const yueJiang = nonEmptyString(ctx.yue_jiang);
  const guiRenMode = nonEmptyString(ctx.gui_ren_mode);
  const rels = Array.isArray(ctx.relations)
    ? (ctx.relations as unknown[]).map((r) => nonEmptyString(r)).filter((s) => Boolean(s) && /人元|贵神|将神|地分/.test(s))
    : [];

  if (validPos.length === 0 && !yongYao) return [];
  const out: GuidedPilotFocus[] = [];

  if (yongYao) {
    const relMap: Partial<Record<PilotQuestionIntent, string>> = {
      career: "你问职场/合作，先抓用爻所指核心位，再核对贵神与将神是否相生得助。",
      wealth: "你问求财/资源，金口诀常以将神察内情财禄、地分看最终落脚。",
      relationship: "你问感情/人际，可看人元与贵神、将神与地分之间是相生比和还是相克。",
      timing_event: "你问单次具体事件，金口诀四位直击事体表里，不展开多年大运。",
    };
    out.push(
      makeFocus({
        id: `jkj_yongyao_${yongYao.slice(0, 12)}`,
        skillId: "jinkoujue",
        category: "课体用爻",
        label: yongYao,
        vernacularTitle: "本课最核心的断事抓手（用爻）",
        vernacularSummary: `本课用爻定位为「${yongYao}」${yueJiang ? `（月将：${yueJiang}${guiRenMode ? ` · ${guiRenMode}` : ""}）` : ""}。用白话说：四位里能量最突出的落点就是用爻，先从这里看成败主因。`,
        priority: 106,
        questionIntent: intent,
        questionRelevanceNote: relMap[intent],
        actualBasis: [
          { fieldPath: "yong_yao", label: "课体用爻", value: yongYao },
          ...(yueJiang ? [{ fieldPath: "yue_jiang", label: "月将", value: yueJiang }] : []),
          ...(guiRenMode ? [{ fieldPath: "gui_ren_mode", label: "贵人起例", value: guiRenMode }] : []),
        ],
        glossaryTerms: buildGlossaryTerms(["课体用爻", "四位立课"]),
        searchTerms: ["用爻", "金口诀", yueJiang].filter(Boolean),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《大六壬指南》（部分卷目已标缺）与金口诀整理释义（与原文严格分层）。",
      })
    );
  }

  if (validPos.length > 0) {
    out.push(
      makeFocus({
        id: `jkj_four_${validPos.map((p) => `${p.origIdx}_${p.position}`).join("_")}`,
        skillId: "jinkoujue",
        category: "四位立课",
        label: validPos.map((p) => `${p.position}${p.symbol.split("（")[0]}`).join(" · "),
        vernacularTitle: "人元、贵神、将神、地分四层全貌",
        vernacularSummary: `实立四位为：${validPos.map((p) => `${p.position}=${p.symbol}${p.element ? `(${p.element})` : ""}`).join("；")}。上两层看外象与贵助，下两层看内情核心与最终落脚。`,
        priority: 96,
        questionIntent: intent,
        actualBasis: validPos.map((p) => ({
          fieldPath: `four_positions[${p.origIdx}]`,
          label: p.position,
          value: `${p.symbol}${p.element ? `（${p.element}）` : ""}`,
        })),
        glossaryTerms: buildGlossaryTerms(["四位立课"]),
        searchTerms: validPos.map((p) => p.symbol.split("（")[0]).slice(0, 3),
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《大六壬指南》及金口诀整理释义。",
      })
    );
  }

  if (rels.length > 0) {
    out.push(
      makeFocus({
        id: `jkj_rel_${rels.length}`,
        skillId: "jinkoujue",
        category: "四位生克",
        label: rels[0].slice(0, 28),
        vernacularTitle: "四位之间的相生相克阻力点",
        vernacularSummary: `课内实测生克关系：${rels.slice(0, 2).join("；")}。上下相生主顺畅有援，相克则标出推进中的核心卡点。`,
        priority: 88,
        questionIntent: intent,
        actualBasis: rels.slice(0, 4).map((r, idx) => ({
          fieldPath: `relations[${idx}]`,
          label: `生克关系${idx + 1}`,
          value: r,
        })),
        glossaryTerms: buildGlossaryTerms(["四位立课"]),
        searchTerms: ["金口诀", "贵神", "将神"],
        hasLocalVerbatimBooks: true,
        provenanceBoundaryNote: "可对照本地《大六壬指南》及金口诀整理释义。",
      })
    );
  }

  return out;
}
