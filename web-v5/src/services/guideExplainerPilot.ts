/**
 * V5-S6-C.1 / C.2 导游讲解统一门面（Facade）
 * 底层已模块化拆分为 ./guideExplainer/{types,shared,registry,extractors/*}，
 * 本文件保留完整对外导出以向后兼容全部组件与回归测试。
 */
export {
  GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS,
  GUIDED_EXPLAINER_DEFERRED_SKILL_IDS,
  S6_C1_PILOT_SKILL_IDS,
  S6_C2_EXTENDED_SKILL_IDS,
  type GuidedExplainerSkillId,
  type GuidedFocusExtractor,
  type GuidedModuleSpec,
  type GuidedPilotFocus,
  type GuidedPilotFocusDetail,
  type GuidedPilotOverview,
  type PilotActualBasisField,
  type PilotGlossaryTerm,
  type PilotQuestionIntent,
  type S6C1PilotSkillId,
  type S6C2ExtendedSkillId,
} from "./guideExplainer/types";

export {
  detectPilotQuestionIntent,
  PILOT_VERNACULAR_GLOSSARY,
} from "./guideExplainer/shared";

export {
  extractGuidedPilotOverview,
  formatPilotExcerptAttachItem,
  getGuidedModuleSpec,
  GUIDED_MODULE_SPECS,
  isGuidedExplainerSkill,
  isS6C1PilotSkill,
  listGuidedModuleSpecs,
  resolveGuidedPilotFocusDetail,
} from "./guideExplainer/registry";

export {
  bindAttachedItemToScope,
  buildCrossSystemPersonScope,
  computeStableContextHash,
  extractCrossSystemGuidedOverview,
  filterAttachedItemsForSession,
  getCrossSystemSubCardId,
  resolveCrossSystemFocusDetail,
  validateCrossSystemSubCardIdentity,
  type CrossSystemGuidedOverview,
  type CrossSystemPersonScopeInfo,
  type CrossSystemSubChartGuidedOverview,
} from "./guideExplainer/crossSystemGuided";
