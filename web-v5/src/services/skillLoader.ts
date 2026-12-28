import type { ToneMode } from "../types";

const cache = new Map<string, string>();

async function fetchLocalSkillFile(key: string): Promise<string> {
  if (cache.has(key)) return cache.get(key)!;
  try {
    const resp = await fetch(`./skills/${key}.md`);
    if (!resp.ok) return "";
    const txt = await resp.text();
    cache.set(key, txt);
    return txt;
  } catch {
    return "";
  }
}

export async function loadSkillSystemPrompt(
  skillId: string,
  tone: ToneMode = "balanced",
  extraKey?: string
): Promise<string> {
  const mainDoc = await fetchLocalSkillFile(skillId);
  const extraDoc = extraKey ? await fetchLocalSkillFile(extraKey) : "";
  const combined = [mainDoc, extraDoc ? `\n---\n${extraDoc}` : ""].join("\n").slice(0, 18000);

  const toneRule =
    tone === "brutal_honest"
      ? "3. 【纯挑短板不画饼模式】：跳过客套夸奖与心灵鸡汤，直击盘面/卦象中 4–6 条最容易导致决策失误、内耗、人际摩擦或财务漏洞的结构性短板（每条必须给出盘面依据），并配一条可落地的现实防呆对策。"
      : "3. 【平衡客观模式】：先客观呈现结构特征与优势，再如实指出潜在短板与风险，给出务实可执行的行动建议。";

  return [
    combined || `你是专业的中文命理术数分析助手（模块：${skillId}）。`,
    "",
    "---",
    "【系统硬性约束】",
    "1. 严禁篡改或编造客户端离线确定性引擎已经算出的排盘、干支、星曜、卦象或抽牌结果。",
    "2. 保持客观克制，不做医疗、法律或绝对化宿命断言，文末注明仅供传统文化与自我观察参考。",
    toneRule,
  ].join("\n");
}
