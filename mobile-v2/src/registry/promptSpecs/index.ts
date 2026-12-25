import { BATCH_01_04_SPECS, type SkillPromptSpec } from "./batch01_04_charts";
import { BATCH_02_SPECS } from "./batch02_divination";
import { BATCH_03_SPECS } from "./batch03_eastern";
import { BATCH_05_SPECS } from "./batch05_vedic";
import { BATCH_06_SPECS } from "./batch06_world";

export type { SkillPromptSpec };

/**
 * 35 个注册模块专属提示词规范总表（U01）：
 * 覆盖批次 01–06 全部 35 个 ID，禁止任何注册模块静默回退到通用模板。
 */
export const SKILL_PROMPT_SPECS: Record<string, SkillPromptSpec> = {
  ...BATCH_01_04_SPECS,
  ...BATCH_02_SPECS,
  ...BATCH_03_SPECS,
  ...BATCH_05_SPECS,
  ...BATCH_06_SPECS,
};

export function getSkillPromptSpec(skillId: string): SkillPromptSpec | undefined {
  return SKILL_PROMPT_SPECS[skillId];
}
