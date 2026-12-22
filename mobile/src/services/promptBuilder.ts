import { extractChartTerms, searchKnowledge, type KnowledgeEntry } from "./knowledgeIndex";
import { loadSkillSystemPrompt } from "./skillLoader";
import type { ToneMode } from "../types";

export type RuleInjectionMode = "matched" | "full";

export interface BuildPromptOptions {
  skillId: string;
  skillName: string;
  question: string;
  contextJson: Record<string, unknown>;
  tone: ToneMode;
  ruleMode: RuleInjectionMode;
}

export interface BuiltPromptResult {
  systemPrompt: string;
  userPrompt: string;
  fullStandalonePrompt: string;
  matchedEntries: KnowledgeEntry[];
}

function getStyleBlock(tone: ToneMode): string {
  if (tone === "brutal_honest") {
    return "【解读风格：纯挑短板不画饼】跳过客套夸奖与心灵鸡汤，直击盘面/卦象中 4–6 条最容易导致决策失误、内耗、人际冲突或财务漏洞的结构性短板，每条必须给出盘面依据与现实防呆对策。";
  }
  if (tone === "academic_cited") {
    return "【解读风格：学术溯源】逐条拆解盘面/卦象结构，每条重要推论都必须明确列出典籍原理与下方知识库原文出处，严谨克制、逻辑链清晰。";
  }
  return "【解读风格：平衡客观】先客观呈现核心结构与优势，再如实指出潜在短板与风险节点，最后给出务实可落地的行动建议。";
}

export async function buildUnifiedPrompt(opts: BuildPromptOptions): Promise<BuiltPromptResult> {
  const terms = extractChartTerms(opts.skillId, opts.contextJson);
  const matchedEntries = await searchKnowledge(opts.skillId, terms, 6);

  let rulesBlock = "";
  if (opts.ruleMode === "full") {
    rulesBlock = await loadSkillSystemPrompt(opts.skillId, opts.tone);
  } else {
    const excerpts = matchedEntries
      .map(
        (e, i) =>
          `### 规则 ${i + 1} [出处: ${e.source_file} §${e.section_title}]\n${e.content}`
      )
      .join("\n\n");
    rulesBlock = excerpts || (await loadSkillSystemPrompt(opts.skillId, opts.tone));
  }

  const discipline = [
    "【强制工程与出处纪律】",
    "1. 严禁篡改或编造下方由确定性引擎算出的排盘、干支、紫微宫位、星曜、卦象或抽牌结果。",
    "2. 每条核心判断后，请尽量按 `[出处: 文件名 §章节名]` 格式标注所依据的知识库条目，方便用户点击原文核对。",
    "3. 保持客观克制，严禁恐吓、宿命论绝对断言，不做医疗/法律/投资决策建议；文末注明仅供传统文化与自我观察参考。",
    getStyleBlock(opts.tone),
  ].join("\n");

  const systemPrompt = `${discipline}\n\n---\n【本模块本地知识库规则摘录】\n${rulesBlock}`;
  const compactJson = JSON.stringify(opts.contextJson, null, 2).slice(0, 12000);
  const userPrompt = [
    `【测算模块】${opts.skillName} (${opts.skillId})`,
    `【所问事项】${opts.question || "请做全面客观解读"}`,
    "【确定性排盘 / 起卦原始数据（绝对事实，禁止修改）】",
    "```json",
    compactJson,
    "```",
    "请严格依据以上数据与知识库规则输出结构化中文 Markdown 解读，关键断语后附带 `[出处: 文件名 §章节名]`。",
  ].join("\n");

  const fullStandalonePrompt = [
    `你是一位严谨、客观的中文术数与命理分析专家。以下是从本地确定性排盘引擎导出的【${opts.skillName}】完整数据包与知识库依据，请直接基于此为我解读：`,
    "",
    discipline,
    "",
    "---",
    "【命中的本地知识库规则与出处】",
    rulesBlock.slice(0, 8000),
    "",
    "---",
    userPrompt,
  ].join("\n");

  return {
    systemPrompt,
    userPrompt,
    fullStandalonePrompt,
    matchedEntries,
  };
}
