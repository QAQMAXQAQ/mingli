import type { ClassicJumpTarget } from "../chartClassicLinker";
import type {
  ClassicEntry,
  FullBookExcerpt,
  KnowledgeEntry,
  ProjectRuleNote,
} from "../knowledgeIndex";
import type { PromptAttachedItem } from "../../types";

export const S6_C1_PILOT_SKILL_IDS = [
  "bazi",
  "ziwei",
  "liuyao-divination",
  "qimen-forecast",
  "western-astro",
  "tarot",
] as const;

export const S6_C2_EXTENDED_SKILL_IDS = [
  // 古典星盘与周易三式/金口诀 (8)
  "qizheng-siyu",
  "dayan-yijing",
  "lianshan-yi",
  "meihua-yishu",
  "xiaoliuren-divination",
  "liuren-skill",
  "taiyi-skill",
  "jinkoujue",
  // 传统新术与择日/风水/合婚 (5)
  "xuankong-feixing",
  "lingqijing",
  "heluo-lishu",
  "xiuyao-hehun",
  "zeri-huangli",
  // 冷门藏经阁六项 (6)
  "xiaochengtu",
  "yapai-shenshu",
  "huangji-jingshi",
  "huangji-guice",
  "yanqin",
  "cezi",
  // 印度吠陀占星八项 (8)
  "vedic-calculator",
  "vedic-core",
  "vedic-career",
  "vedic-love",
  "vedic-prashna",
  "vedic-synastry",
  "vedic-rectifier",
  "vedic-reader",
  // 世界神谕、蓝图与相术视觉 (7)
  "lenormand",
  "runes",
  "geomancy",
  "numerology",
  "mayan-tzolkin",
  "human-design",
  "tenpai-kanxiang",
] as const;

export const GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS = [
  ...S6_C1_PILOT_SKILL_IDS,
  ...S6_C2_EXTENDED_SKILL_IDS,
] as const;

export const GUIDED_EXPLAINER_DEFERRED_SKILL_IDS = ["mingyu"] as const;

export type S6C1PilotSkillId = (typeof S6_C1_PILOT_SKILL_IDS)[number];
export type S6C2ExtendedSkillId = (typeof S6_C2_EXTENDED_SKILL_IDS)[number];
export type GuidedExplainerSkillId = (typeof GUIDED_EXPLAINER_AVAILABLE_SKILL_IDS)[number];

export type PilotQuestionIntent =
  | "career"
  | "wealth"
  | "relationship"
  | "health"
  | "timing_event"
  | "general";

export interface PilotActualBasisField {
  fieldPath: string;
  label: string;
  value: string;
}

export interface PilotGlossaryTerm {
  term: string;
  plainMeaning: string;
}

export interface GuidedPilotFocus {
  id: string;
  skillId: GuidedExplainerSkillId;
  category: string;
  label: string;
  vernacularTitle: string;
  vernacularSummary: string;
  priority: number;
  questionIntent: PilotQuestionIntent;
  questionRelevanceNote?: string;
  actualBasis: PilotActualBasisField[];
  glossaryTerms: PilotGlossaryTerm[];
  searchTerms: string[];
  hasLocalVerbatimBooks: boolean;
  provenanceBoundaryNote: string;
  attachPayload: PromptAttachedItem;
}

export interface GuidedPilotFocusDetail {
  focus: GuidedPilotFocus;
  matched: boolean;
  hasVerbatimOriginal: boolean;
  hasCompiledDigest: boolean;
  hasProjectRules?: boolean;
  fullBookExcerpts: FullBookExcerpt[];
  verifiedOriginals: ClassicEntry[];
  compiledDigests: ClassicEntry[];
  skillQuotes: KnowledgeEntry[];
  projectRules: ProjectRuleNote[];
  noMatchNotice?: string;
  jumpTarget?: ClassicJumpTarget;
}

export interface GuidedPilotOverview {
  skillId: GuidedExplainerSkillId;
  questionIntent: PilotQuestionIntent;
  questionIntentLabel: string;
  focuses: GuidedPilotFocus[];
  emptyChartNotice?: string;
  provenanceScopeNote: string;
}

export type GuidedFocusExtractor = (
  ctx: Record<string, unknown>,
  question: string,
  intent: PilotQuestionIntent
) => GuidedPilotFocus[];

export interface GuidedModuleSpec {
  skillId: GuidedExplainerSkillId;
  stage: "S6-C.1" | "S6-C.2";
  purpose: string;
  uiEntry: string;
  engineSource: string;
  fieldPaths: readonly string[];
  glossaryKeys: readonly string[];
  applicableConditions: string;
  noDataHandling: string;
  hasLocalVerbatimBooks: boolean;
  provenanceScopeNote: string;
  extract: GuidedFocusExtractor;
}
