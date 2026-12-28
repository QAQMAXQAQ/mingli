import type { BuildPromptOptions, BuiltPromptResult } from "./promptBuilder";
import { resolvePromptCapabilities } from "./promptEnhancements";

export interface PromptScoreDimension {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  passed: boolean;
  note: string;
}

export interface PromptQualityReport {
  skillId: string;
  totalScore: number;
  maxScore: number;
  grade: "A" | "B" | "C" | "D";
  dimensions: PromptScoreDimension[];
}

export function scorePromptResult(
  opts: BuildPromptOptions,
  built: BuiltPromptResult
): PromptQualityReport {
  const full = built.fullStandalonePrompt;
  const sys = built.systemPrompt;
  const anchorYear = Number((opts.transitDate || "").slice(0, 4)) || new Date().getFullYear();
  const cap = resolvePromptCapabilities(opts.skillId, opts.contextJson, {
    anchorYear,
    question: opts.question,
  });
  const dimensions: PromptScoreDimension[] = [];

  // 1. 角色与流派规则标注 (15分)
  const hasRole = sys.includes("# 角色");
  const hasSchool = sys.includes("体系流派与定盘规则") && sys.includes("本次采用流派规范");
  const d1 = (hasRole ? 7 : 0) + (hasSchool ? 8 : 0);
  dimensions.push({
    id: "role_and_school",
    label: "角色与流派规则标注",
    score: d1,
    maxScore: 15,
    passed: d1 === 15,
    note: hasSchool ? "角色与流派定盘口径完整" : "缺少明确流派规则标注",
  });

  // 2. 强约束限定词与防编造红线 (20分)
  const hasStrictData = /严格以|严格基于/.test(sys);
  const hasNoFabricate = /不篡改盘面|不得篡改盘面/.test(sys) && /不凭空捏造|不编造|严禁/.test(sys);
  const hasNoCrossLeak = /严禁混入|禁止串用|不得强行混同/.test(sys);
  const d2 = (hasStrictData ? 7 : 0) + (hasNoFabricate ? 7 : 0) + (hasNoCrossLeak ? 6 : 0);
  dimensions.push({
    id: "constraints_and_safety",
    label: "强约束限定词与防编造红线",
    score: d2,
    maxScore: 20,
    passed: d2 >= 18,
    note: d2 === 20 ? "盘面锁定、防编造与跨体系隔离限定词完整" : "部分限定词缺失",
  });

  // 3. 结构化盘面实据与无英文泄露 (15分)
  const hasQuestion = built.userPrompt.includes("所问事项");
  const hasChartBody = built.userPrompt.length >= 25;
  const noInternalLeak = !/\b(SKILL\.md|chain of thought|systemPrompt|stdout)\b/i.test(full);
  const d3 = (hasQuestion ? 5 : 0) + (hasChartBody ? 5 : 0) + (noInternalLeak ? 5 : 0);
  dimensions.push({
    id: "chart_evidence",
    label: "结构化盘面实据与纯净度",
    score: d3,
    maxScore: 15,
    passed: d3 === 15,
    note: noInternalLeak ? "实据完整且无内部提示词泄露" : "存在内部词泄露",
  });

  // 4. 适用范围与领域结构（本命启用六领域，非本命严禁泄露通用三项）(20分)
  if (cap.allowLifeDomains) {
    const expectDomains = opts.selectedDomains === undefined || opts.selectedDomains.length > 0;
    const hasDomainHeader = full.includes("领域深度解析");
    const hasDomainDetail = /(事业：|财运：|婚恋：|子女：|六亲：|健康：)/.test(full);
    const d4 = expectDomains
      ? (hasDomainHeader ? 10 : 0) + (hasDomainDetail ? 10 : 0)
      : !hasDomainHeader
      ? 20
      : 0;
    dimensions.push({
      id: "domain_depth",
      label: "本命领域深度解析",
      score: d4,
      maxScore: 20,
      passed: d4 === 20,
      note: d4 === 20 ? "已按本命盘面与所问挂载对应领域深度解析细项" : "本命领域深度解析配置与输出不一致",
    });
  } else {
    const leakedDomain = full.includes("领域深度解析");
    const leakedGenericAdvice = full.includes("发展方向：适合的城市") || full.includes("核心建议与风险规避");
    const d4 = (!leakedDomain ? 10 : 0) + (!leakedGenericAdvice ? 10 : 0);
    dimensions.push({
      id: "domain_scope_guard",
      label: "非本命适用范围隔离",
      score: d4,
      maxScore: 20,
      passed: d4 === 20,
      note: d4 === 20 ? "未向非本命模块注入通用六领域或通用人生建议" : "非本命模块泄露了通用领域或人生建议",
    });
  }

  // 5. 时间尺度与运限口径（仅实际覆盖前后5年运限区间的本命盘且非短期单一问事启用，非本命严禁泄露）(15分)
  const expectFiveYear =
    cap.allowFiveYearTrend &&
    (opts.includeFiveYearTrend === undefined ? cap.defaultFiveYearTrend : opts.includeFiveYearTrend);
  if (expectFiveYear) {
    const hasFiveYear = full.includes("距今前后 5 年");
    const hasSystemTimingTerm = cap.timingTerm ? full.includes(cap.timingTerm) : true;
    const d5 = (hasFiveYear ? 8 : 0) + (hasSystemTimingTerm ? 7 : 0);
    dimensions.push({
      id: "five_year_trend",
      label: "距今前后5年运限走势",
      score: d5,
      maxScore: 15,
      passed: d5 === 15,
      note: d5 === 15 ? `已按本体系术语（${cap.timingTerm}）挂载前后5年走势` : "缺少前后5年走势或未使用本体系运限术语",
    });
  } else {
    const noFiveYearLeak = !full.includes("距今前后 5 年");
    const noUnrelatedTimingLeak =
      cap.purpose === "natal_birth" || cap.purpose === "cross_system"
        ? true
        : !/大运流年|生年四化|紫微大限|洞微大限|大运引动/.test(sys);
    const d5 = (noFiveYearLeak ? 8 : 0) + (noUnrelatedTimingLeak ? 7 : 0);
    dimensions.push({
      id: "timing_scope_guard",
      label: "时间尺度与运限边界隔离",
      score: d5,
      maxScore: 15,
      passed: d5 === 15,
      note:
        d5 === 15
          ? "未强行注入前后5年走势，且无无关运限术语或错配古籍泄露"
          : "在缺少运限区间、短期问事或非本命模块中泄露了前后5年或无关运限术语",
    });
  }

  // 6. 建议落地与手机可读排版 (15分)
  const hasMobileFormat = full.includes("Markdown") && full.includes("短段落");
  if (cap.allowCoreAdvice && opts.includeCoreAdvice !== false) {
    const hasCoreAdvice =
      full.includes("核心建议与风险规避") &&
      full.includes("发展方向：") &&
      full.includes("人际建议：") &&
      full.includes("风险提示：");
    const d6 = (hasCoreAdvice ? 10 : 0) + (hasMobileFormat ? 5 : 0);
    dimensions.push({
      id: "advice_and_readability",
      label: "核心建议与风险规避及排版",
      score: d6,
      maxScore: 15,
      passed: d6 === 15,
      note: d6 === 15 ? "发展方向/人际/风险提示与手机排版规则齐全" : "核心建议或排版规则不完整",
    });
  } else {
    const hasActionable = /建议|应对|策略|提醒|清单|摘要/.test(sys);
    const noGenericFiveElemLeak = !full.includes("五行消耗型关系");
    const d6 = (hasActionable && noGenericFiveElemLeak ? 10 : 0) + (hasMobileFormat ? 5 : 0);
    dimensions.push({
      id: "advice_and_readability",
      label: "针对性建议与手机排版",
      score: d6,
      maxScore: 15,
      passed: d6 === 15,
      note: d6 === 15 ? "保留本模块针对性建议与手机排版规则" : "缺少针对性建议、排版规则或泄露无关术语",
    });
  }

  const totalScore = dimensions.reduce((sum, d) => sum + d.score, 0);
  const grade = totalScore >= 90 ? "A" : totalScore >= 80 ? "B" : totalScore >= 70 ? "C" : "D";

  return {
    skillId: opts.skillId,
    totalScore,
    maxScore: 100,
    grade,
    dimensions,
  };
}
