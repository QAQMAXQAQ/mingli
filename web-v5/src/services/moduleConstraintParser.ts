import {
  findModuleMentionsInText,
  getSkillDisplayName,
  normalizeTextForMatching,
  type ModuleMentionMatch,
} from "../registry/moduleAliasesV5";
import type { ClarifyModuleConstraints, ModuleConstraintConflict } from "../types";

export interface PolarityAndConstraintParseResult {
  /** 仅保留正向未否定的片段（供意图识别与偏好加分使用，负向词绝不泄漏） */
  positiveText: string;
  /** 在 positiveText 基础上剥离“只想看/仅看/优先看 + 术数名”引导前缀后的纯议题文本（用于避免指定工具名干扰问题用途判断） */
  intentText: string;
  /** 识别出的所有否定/排除片段 */
  negatedSegments: string[];
  /** 已排除的主题标签（感情/面试/长期等） */
  negatedTopics: string[];
  /** 41 术数级别的排除/优先/仅限/冲突结构化约束 */
  moduleConstraints: ClarifyModuleConstraints;
}

const NEGATED_TOPIC_LABELS: ReadonlyArray<[RegExp, string]> = [
  [/感情|婚恋|婚姻|恋爱|伴侣|桃花|分手|复合/, "感情/婚恋"],
  [/面试|复试|终面|笔试|offer|跳槽/, "近期面试/求职"],
  [/未来\s*[3-9三四五六七八九十]?\s*年|前后\s*5\s*年|五年|5年|十年|大运|大限|长期/, "未来多年/长期大运"],
  [/短期|近期|下周|这周|眼前/, "短期/单次事件"],
  [/合盘|合婚|双人|双方/, "双人合盘"],
  [/择日|黄历|吉日|选日子|挑日子/, "日期选择"],
  [/事业|工作|职业|创业/, "事业/工作"],
];

const MATERIAL_CLAUSE_RE =
  /(?:(?:不知道|没有|没(?:有)?准确|缺|不清楚|不方便提供|还没测|只知道|只记得).{0,18}(?:出生时间|出生时刻|生辰|时辰|几点|出生日期|生日|坐向|朝向|元运|落成)|连(?:公历|农历|准确)?(?:出生时间|出生时刻|出生日期|生日|时辰|坐向|朝向|元运)(?:都|也)(?:不知道|不确定|没有|记不清))/;

const TENTATIVE_LEAD_RE = /^(?:我)?(?:本来|原本|一开始|起初|先前|之前|原本想|本来想|本来不|原本不)/;

const REVISION_CUE_RE =
  /^(?:但是?|不过|可是|然而|后来|现在|结果|改一下|算了|想了想|反倒|还是|改看|改用|改为|换成|换看)/;

const AMBIVALENT_CONFLICT_RE = /^(?:但又|却又|又想|又只|同时又)/;

const EXCLUDE_LEAD_RE =
  /^(?:改一下[，,\s]*)?(?:但是?|不过|可是|然而|而且|并且|且|也|既|并|而|现在|其实)?(?:我)?(?:不是(?:想)?(?:问|看|用|为了|要|指|算|推)?|并非|并不是|别(?:给我|帮我)?(?:看|用|算|测|推|推荐)?|不要(?:给我|帮我)?(?:看|用|推|推荐)?|不用(?:看|用|推|算)?|不必(?:看|用)?|无须|无需|不问|不看|不排|不推|不选|不用|不想(?:问|看|用|选|推|算|测)|不打算(?:看|用|问)?|没打算|不考虑|不涉及|排除|去掉|避开|跳过|屏蔽|除了?|除开)/;

const POST_NEGATION_RE =
  /(?:都|全|均|一律|也|就)?(?:别|不要|不用|不|免|跳过|排除|算了)(?:看|用|推|推荐|考虑|算|测|要|排|抽|摇)?(?:了|吧)?$/;

const EXCEPT_WRAPPER_RE = /(?:除了?|除开).{1,36}(?:之外|以外|外)$/;

const ONLY_CUE_RE =
  /(?:只(?:想|要|打算|准备|愿意)?(?:看|用|选|要|查|算|测|占|排|摇|抽|推|留|保留)|仅(?:看|用|限|选|要|保留|推荐|考虑)|单看|只留|只限|只要)/g;

const PREFER_CUE_RE =
  /(?:优先(?:看|用|选|推|考虑)?|更想(?:看|用|选)|更倾向(?:看|用|于)?|倾向(?:看|用|于)?|偏好|改看|改用|改为|换成|换看|还是(?:看|用)|而是(?:想)?(?:看|用)|想(?:用|看|试试|通过|从))/g;

const GENERIC_NO_OTHERS_RE =
  /^(?:其他|别的|其余|另外)(?:的)?(?:都)?(?:不用|不要|别推|别看|不看|不考虑|免了|算了)(?:了|吧)?$/;

/**
 * 过滤通用话题词避免被误作“显式指定单一术数”（例如“我想择日开业”“想看新房风水”“想看我们合盘”），
 * 除非紧邻显式“只看/仅限/优先”操作符，或处于排除语句中。
 */
const TOPIC_LIKE_POSITIVE_ALIASES = new Set(["择日", "黄道吉日", "风水", "合盘", "合婚", "双人合盘"]);

function splitIntoAtomicSubClauses(rawText: string): string[] {
  const norm = normalizeTextForMatching(rawText);
  const punctParts: Array<{ start: number; end: number }> = [];
  let cursor = 0;
  const punctRe = /[，。！？；,!?;]+/g;
  let m: RegExpExecArray | null;
  while ((m = punctRe.exec(norm)) !== null) {
    if (m.index > cursor) {
      punctParts.push({ start: cursor, end: m.index });
    }
    cursor = m.index + m[0].length;
  }
  if (cursor < norm.length) {
    punctParts.push({ start: cursor, end: norm.length });
  }

  const atomic: string[] = [];

  for (const part of punctParts) {
    const rawSeg = rawText.slice(part.start, part.end).trim();
    if (!rawSeg) continue;
    const normSeg = normalizeTextForMatching(rawSeg);

    // 若整句是资料缺失句，检查后面是否连着显式模块否定/指定（如“没有出生时间不要八字”）
    if (MATERIAL_CLAUSE_RE.test(normSeg)) {
      const trailingConstraint = normSeg.match(
        /(?<=出生时间|出生时刻|生辰|时辰|几点|出生日期|生日|坐向|朝向|元运|落成)\s*(?=(?:不要|不用|不看|不想看|不考虑|别推|只看|只想看|仅看|优先看))/
      );
      if (trailingConstraint && trailingConstraint.index !== undefined && trailingConstraint.index > 0) {
        const left = rawSeg.slice(0, trailingConstraint.index).trim();
        const right = rawSeg.slice(trailingConstraint.index).trim();
        if (left) atomic.push(left);
        if (right) atomic.push(right);
      } else {
        atomic.push(rawSeg);
      }
      continue;
    }

    // 句内切分转折/否定/仅限边界，同时保留“不要八字、紫微和西占”这类并列列表完整在同一子句内
    const splitPoints: number[] = [];
    const boundaryRe =
      /(?:但是?|不过|可是|然而|而是|但又|却又|想了想还是|算了还是|还是看|还是用|现在不想|现在不看|改看|改用|改为|换成|换看|只想(?:看|用|选|要|查|算|测|占|排|摇|抽|推|留|了解|知道|问)|只看|只用|仅看|仅用|仅限|优先(?:看|用|选|推)|更想(?:看|用)|不要|不用|不考虑|不想(?:看|用|问|选|推)|不看|不问|不推|别(?:给我|帮我)?(?:看|用|推|推荐|算|测)|排除|除了?)/g;

    let bm: RegExpExecArray | null;
    while ((bm = boundaryRe.exec(normSeg)) !== null) {
      const idx = bm.index;
      if (idx <= 0) continue;
      const before = normSeg.slice(0, idx);
      const after = normSeg.slice(idx);
      const prevChar = normSeg[idx - 1];

      // 避免把“我不想看”“但现在不想看”“想了想还是看”“也别推”“既不想看”的前导连词/时间词切碎
      if (
        /^(?:我|其实|改一下|本来|原本|但是?|不过|可是|然而|后来|现在|结果|想了想|算了|也|并|既|且|又|而|而且|并且)+$/.test(
          before.trim()
        )
      ) {
        continue;
      }
      // 避免切碎后置否定（如“八字、紫微都别看”“星盘和塔罗都不要”）
      if (
        POST_NEGATION_RE.test(after.trim()) &&
        findModuleMentionsInText(rawSeg.slice(idx)).length === 0
      ) {
        continue;
      }
      if (/[、和与跟或]/.test(prevChar)) {
        // 如“不看六爻、不看梅花”或“不要八字和不要紫微” -> 同极性连续并列不切，异极性才切
        const leftIsExclude = EXCLUDE_LEAD_RE.test(before.trim());
        const rightToken = bm[0];
        const rightIsExclude = EXCLUDE_LEAD_RE.test(rightToken);
        if (leftIsExclude && rightIsExclude) continue;
      }
      // 避免把“但现在不想看”在“现在不想”处重复切开
      if (/(?:但是?|不过|可是|然而|改一下|想了想|算了)$/.test(before.trim())) {
        continue;
      }
      // 避免把“而不是”/“但不要”切成空壳
      if (/(?:但|却|也|又|并|既|就|才)$/.test(before.trim())) {
        continue;
      }
      // 避免在“下周面试只想用 prashna”处把“下周面试”和“只想用 prashna”割裂（保留同一正向句以便识别事件+仅限）
      if (
        /^(?:只想(?:看|用|选|要|查|算|测|占|排|摇|抽|推|留)|只看|只用|仅看|仅用|仅限)/.test(bm[0]) &&
        !EXCLUDE_LEAD_RE.test(before.trim()) &&
        findModuleMentionsInText(before).length === 0
      ) {
        continue;
      }
      splitPoints.push(idx);
    }

    if (splitPoints.length === 0) {
      atomic.push(rawSeg);
    } else {
      let prev = 0;
      for (const sp of splitPoints) {
        if (sp > prev) {
          const piece = rawSeg.slice(prev, sp).trim();
          if (piece) atomic.push(piece);
          prev = sp;
        }
      }
      const tail = rawSeg.slice(prev).trim();
      if (tail) atomic.push(tail);
    }
  }

  return atomic;
}

interface AtomicClauseAnalysis {
  raw: string;
  norm: string;
  polarity: "exclude" | "only" | "prefer" | "positive";
  mentions: ModuleMentionMatch[];
  isMaterialClause: boolean;
  isTentative: boolean;
  isRevision: boolean;
  isAmbivalentConflict: boolean;
  isGenericNoOthers: boolean;
}

function hasCueNearFirstMention(norm: string, cueRe: RegExp, firstMentionStart: number): boolean {
  cueRe.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = cueRe.exec(norm)) !== null) {
    const cueEnd = m.index + m[0].length;
    const gap = firstMentionStart - cueEnd;
    if (gap >= 0 && gap <= 8) {
      const between = norm.slice(cueEnd, firstMentionStart);
      if (!/[，。！？；,.!?;]/.test(between)) {
        return true;
      }
    }
  }
  return false;
}

function analyzeAtomicClause(raw: string): AtomicClauseAnalysis {
  const norm = normalizeTextForMatching(raw).trim();
  const isMaterialClause = MATERIAL_CLAUSE_RE.test(norm);
  const mentions = findModuleMentionsInText(raw);
  const isTentative = TENTATIVE_LEAD_RE.test(norm);
  const isAmbivalentConflict = AMBIVALENT_CONFLICT_RE.test(norm);
  const isRevision = !isAmbivalentConflict && REVISION_CUE_RE.test(norm);
  const isGenericNoOthers = GENERIC_NO_OTHERS_RE.test(norm);

  if (isMaterialClause) {
    return {
      raw,
      norm,
      polarity: "positive",
      mentions: [],
      isMaterialClause: true,
      isTentative,
      isRevision,
      isAmbivalentConflict,
      isGenericNoOthers: false,
    };
  }

  if (isGenericNoOthers) {
    return {
      raw,
      norm,
      polarity: "exclude",
      mentions: [],
      isMaterialClause: false,
      isTentative,
      isRevision,
      isAmbivalentConflict,
      isGenericNoOthers: true,
    };
  }

  const strippedTentative = norm.replace(/^(?:我)?(?:本来|原本|一开始|起初|先前|之前)/, "").trim();
  const strippedRevision = strippedTentative
    .replace(/^(?:但是?|不过|可是|然而|后来|现在|结果|改一下|其实|也|并|既|且|又|而)+/, "")
    .trim();

  // 1. 显式排除句（前置否定 / 除了...之外 / 后置“都别看/都不要”）
  const isLeadExclude =
    EXCLUDE_LEAD_RE.test(norm) ||
    EXCLUDE_LEAD_RE.test(strippedTentative) ||
    EXCLUDE_LEAD_RE.test(strippedRevision);

  const isExceptWrapper = EXCEPT_WRAPPER_RE.test(norm);

  const isPostExclude =
    mentions.length > 0 &&
    (() => {
      const lastEnd = mentions[mentions.length - 1].end;
      const tail = norm.slice(lastEnd).trim();
      return tail.length > 0 && tail.length <= 12 && POST_NEGATION_RE.test(tail);
    })();

  if (isLeadExclude || isExceptWrapper || isPostExclude) {
    return {
      raw,
      norm,
      polarity: "exclude",
      mentions,
      isMaterialClause: false,
      isTentative,
      isRevision,
      isAmbivalentConflict,
      isGenericNoOthers: false,
    };
  }

  // 2. 非排除句中的「仅限 / 只看」检测（必须紧邻术数提及，避免把“只想了解长期事业”误判为模块仅限）
  if (mentions.length > 0) {
    const firstMention = mentions[0];
    if (hasCueNearFirstMention(norm, ONLY_CUE_RE, firstMention.start)) {
      return {
        raw,
        norm,
        polarity: "only",
        mentions,
        isMaterialClause: false,
        isTentative,
        isRevision,
        isAmbivalentConflict,
        isGenericNoOthers: false,
      };
    }

    // 过滤纯话题词（如“我想择日开业”“想看新房风水”“想看合盘”）不被误升级为单模块指定
    const explicitSkillMentions = mentions.filter(
      (mt) => !TOPIC_LIKE_POSITIVE_ALIASES.has(normalizeTextForMatching(mt.matchedText))
    );

    if (
      explicitSkillMentions.length > 0 &&
      (hasCueNearFirstMention(norm, PREFER_CUE_RE, explicitSkillMentions[0].start) ||
        /(?:优先|更想|倾向|偏好|改看|改用|改为|换成|换看|还是看|还是用)/.test(norm))
    ) {
      return {
        raw,
        norm,
        polarity: "prefer",
        mentions: explicitSkillMentions,
        isMaterialClause: false,
        isTentative,
        isRevision,
        isAmbivalentConflict,
        isGenericNoOthers: false,
      };
    }
  }

  return {
    raw,
    norm,
    polarity: "positive",
    mentions,
    isMaterialClause: false,
    isTentative,
    isRevision,
    isAmbivalentConflict,
    isGenericNoOthers: false,
  };
}

interface SkillEvent {
  skillId: string;
  polarity: "exclude" | "only" | "prefer";
  isTentative: boolean;
  isRevision: boolean;
  isAmbivalentConflict: boolean;
  matchedText: string;
  isFamily: boolean;
}

/**
 * V5-S3.1 核心极性与 41 术数约束解析器：
 * - 完整剥离否定子句，保证负向词绝不进入 positiveText 或参与任何偏好加分
 * - 识别全 41 术数别名与族类别名（支持简繁、口语、英文、连续否定、后置否定、“除了…之外”）
 * - 区分「指定优先」与「指定仅限」
 * - 区分「转折改口」（如“本来想看A，现在不看A改看B”或“本来不想看B，想了想还是看B”）与「真实冲突」（如“不想看A，只想看A”或“不要星盘，只看西洋占星”）
 */
export function parsePolarityAndModuleConstraints(rawText: string): PolarityAndConstraintParseResult {
  const trimmed = rawText.trim();
  const emptyConstraints: ClarifyModuleConstraints = {
    excludedSkillIds: [],
    preferredSkillIds: [],
    onlySkillIds: [],
    hadExclusiveRequest: false,
    conflicts: [],
    revisionNotes: [],
  };
  if (!trimmed) {
    return {
      positiveText: "",
      intentText: "",
      negatedSegments: [],
      negatedTopics: [],
      moduleConstraints: emptyConstraints,
    };
  }

  const subClauses = splitIntoAtomicSubClauses(trimmed);
  const analyses = subClauses.map(analyzeAtomicClause);

  const positiveParts: string[] = [];
  const intentParts: string[] = [];
  const negatedSegments: string[] = [];
  const skillEvents: SkillEvent[] = [];
  let sawGenericNoOthers = false;

  for (const item of analyses) {
    if (item.polarity === "exclude") {
      negatedSegments.push(item.raw);
      if (item.isGenericNoOthers) {
        sawGenericNoOthers = true;
      }
      for (const mt of item.mentions) {
        for (const skillId of mt.skillIds) {
          skillEvents.push({
            skillId,
            polarity: "exclude",
            isTentative: item.isTentative,
            isRevision: item.isRevision,
            isAmbivalentConflict: item.isAmbivalentConflict,
            matchedText: mt.matchedText,
            isFamily: mt.isFamily,
          });
        }
      }
      continue;
    }

    positiveParts.push(item.raw);

    if (item.polarity === "only" || item.polarity === "prefer") {
      for (const mt of item.mentions) {
        for (const skillId of mt.skillIds) {
          skillEvents.push({
            skillId,
            polarity: item.polarity,
            isTentative: item.isTentative,
            isRevision: item.isRevision,
            isAmbivalentConflict: item.isAmbivalentConflict,
            matchedText: mt.matchedText,
            isFamily: mt.isFamily,
          });
        }
      }
      // 若本子句包含「只想看/优先看 <术数名> + 真实议题」，为议题识别剥离模块名片段，避免如“只想看择日黄历了解长期性格”被误判为择日议题
      const lastMention = item.mentions[item.mentions.length - 1];
      const firstMention = item.mentions[0];
      if (firstMention && lastMention) {
        const beforeDirective = item.raw
          .slice(0, firstMention.start)
          .replace(/(?:只(?:想|要|打算|准备|愿意)?(?:看|用|选|要|查|算|测|占|排|摇|抽|推|留|保留)|仅(?:看|用|限|选|要|保留|推荐|考虑)|单看|只留|只限|只要|优先(?:看|用|选|推|考虑)?|更想(?:看|用|选)|更倾向(?:看|用|于)?|倾向(?:看|用|于)?|偏好|改看|改用|改为|换成|换看|还是(?:看|用)|而是(?:想)?(?:看|用)|想(?:用|看|试试|通过|从))$/, "")
          .trim();
        const afterDirective = item.raw.slice(lastMention.end).trim();
        const strippedIntent = `${beforeDirective} ${afterDirective}`.trim();
        if (strippedIntent.length >= 2) {
          intentParts.push(strippedIntent);
        }
      } else {
        intentParts.push(item.raw);
      }
    } else {
      intentParts.push(item.raw);
    }
  }

  // 按术数 ID 汇总时间序列事件，区分「明确转折改口」与「真实互斥冲突」
  const eventsBySkill = new Map<string, SkillEvent[]>();
  const skillOrder: string[] = [];
  for (const ev of skillEvents) {
    if (!eventsBySkill.has(ev.skillId)) {
      eventsBySkill.set(ev.skillId, []);
      skillOrder.push(ev.skillId);
    }
    eventsBySkill.get(ev.skillId)!.push(ev);
  }

  const excludedSkillIds: string[] = [];
  const preferredSkillIds: string[] = [];
  const onlySkillIds: string[] = [];
  const conflicts: ModuleConstraintConflict[] = [];
  const revisionNotes: string[] = [];
  let hadExclusiveRequest = skillEvents.some((e) => e.polarity === "only");

  for (const skillId of skillOrder) {
    const evs = eventsBySkill.get(skillId)!;
    const hasExclude = evs.some((e) => e.polarity === "exclude");
    const hasPositive = evs.some((e) => e.polarity === "only" || e.polarity === "prefer");

    if (hasExclude && !hasPositive) {
      excludedSkillIds.push(skillId);
      continue;
    }

    if (!hasExclude && hasPositive) {
      const hasOnly = evs.some((e) => e.polarity === "only");
      if (hasOnly) {
        onlySkillIds.push(skillId);
        preferredSkillIds.push(skillId);
      } else {
        preferredSkillIds.push(skillId);
      }
      continue;
    }

    // 同时出现排除与正向指定：检查是否为明确的「本来...现在改/想了想还是...」转折改口
    const firstEv = evs[0];
    const lastEv = evs[evs.length - 1];
    const isClearRevision =
      firstEv.isTentative &&
      lastEv.isRevision &&
      !lastEv.isAmbivalentConflict &&
      firstEv.polarity !== lastEv.polarity;

    const skillName = getSkillDisplayName(skillId);

    if (isClearRevision) {
      if (lastEv.polarity === "exclude") {
        excludedSkillIds.push(skillId);
        revisionNotes.push(`检测到转折改口：已按后句要求排除「${skillName}」。`);
      } else {
        if (lastEv.polarity === "only") {
          onlySkillIds.push(skillId);
        }
        preferredSkillIds.push(skillId);
        revisionNotes.push(`检测到转折改口：已按后句要求恢复并优先「${skillName}」。`);
      }
    } else {
      // 真实冲突（同术数或异名同术既排除又指定）：安全/排除优先，绝不泄漏到推荐结果
      excludedSkillIds.push(skillId);
      const matchedTexts = Array.from(new Set(evs.map((e) => e.matchedText)));
      const aliasHint = matchedTexts.length > 1 ? `（通过别名「${matchedTexts.join(" / ")}」指向同一术数）` : "";
      conflicts.push({
        skillId,
        skillName,
        reason: `同时排除了「${skillName}」又指定查看它${aliasHint}，系统按排除优先原则暂不推荐该术数。`,
      });
    }
  }

  // 若用户说“优先看/用 X，其他不用”且未冲突，则把无冲突的偏好提升为仅限模式
  if (sawGenericNoOthers && onlySkillIds.length === 0 && preferredSkillIds.length > 0 && conflicts.length === 0) {
    hadExclusiveRequest = true;
    onlySkillIds.push(...preferredSkillIds);
  }

  // 主题级排除标签（基于归一化后的否定片段）
  const negatedTopics: string[] = [];
  const joinedNegNorm = normalizeTextForMatching(negatedSegments.join("；"));
  for (const [re, label] of NEGATED_TOPIC_LABELS) {
    if (re.test(joinedNegNorm) && !negatedTopics.includes(label)) {
      negatedTopics.push(label);
    }
  }

  const positiveText = positiveParts.join("，").trim();
  const intentText = intentParts.join("，").trim() || positiveText;

  return {
    positiveText,
    intentText,
    negatedSegments,
    negatedTopics,
    moduleConstraints: {
      excludedSkillIds,
      preferredSkillIds,
      onlySkillIds,
      hadExclusiveRequest,
      conflicts,
      revisionNotes,
    },
  };
}
