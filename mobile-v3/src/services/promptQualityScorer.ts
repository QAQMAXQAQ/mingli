import type { BuildPromptOptions, BuiltPromptResult } from "./promptBuilder";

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

  // 4. 动态领域深度解析 (20分)
  const hasDomainHeader = full.includes("领域深度解析");
  const hasDomainDetail = /(事业：|财运：|婚恋：|子女：|六亲：|健康：)/.test(full);
  const d4 = (hasDomainHeader ? 10 : 0) + (hasDomainDetail ? 10 : 0);
  dimensions.push({
    id: "domain_depth",
    label: "动态领域深度解析",
    score: d4,
    maxScore: 20,
    passed: d4 === 20,
    note: d4 === 20 ? "已按所问自动挂载对应领域深度解析细项" : "缺少领域深度解析细项",
  });

  // 5. 距今前后5年走势 / 时间尺度边界 (15分)
  const hasFiveYear = full.includes("距今前后 5 年");
  const hasTimeBoundary = /复盘校验|时间尺度|应期窗口/.test(full);
  const d5 = (hasFiveYear ? 8 : 0) + (hasTimeBoundary ? 7 : 0);
  dimensions.push({
    id: "five_year_trend",
    label: "距今前后5年走势与时间尺度",
    score: d5,
    maxScore: 15,
    passed: d5 === 15,
    note: d5 === 15 ? "已包含前后5年锚定走势或时间尺度边界说明" : "缺少前后5年走势/时间尺度说明",
  });

  // 6. 核心建议与风险规避 + 手机可读排版 (15分)
  const hasCoreAdvice =
    full.includes("核心建议与风险规避") &&
    full.includes("发展方向：") &&
    full.includes("人际建议：") &&
    full.includes("风险提示：");
  const hasMobileFormat = full.includes("Markdown") && full.includes("短段落");
  const d6 = (hasCoreAdvice ? 10 : 0) + (hasMobileFormat ? 5 : 0);
  dimensions.push({
    id: "advice_and_readability",
    label: "核心建议与风险规避及排版",
    score: d6,
    maxScore: 15,
    passed: d6 === 15,
    note: d6 === 15 ? "发展方向/人际/风险提示与手机排版规则齐全" : "核心建议或排版规则不完整",
  });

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
