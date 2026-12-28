import type { PurposeGroupId } from "../registry/moduleMetadataV5";

export type ExplorePurposeFilter = PurposeGroupId | "all" | "favorites" | "rare_treasury";

export interface ExploreViewState {
  search: string;
  purposeFilter: ExplorePurposeFilter;
  expandedId: string | null;
}

const exploreState: ExploreViewState = {
  search: "",
  purposeFilter: "all",
  expandedId: null,
};

const scrollPositions = new Map<string, number>();

const formStateCache = new Map<
  string,
  {
    launchQuestion: string;
    fields: Record<string, unknown>;
  }
>();

export function getExploreViewState(): ExploreViewState {
  return { ...exploreState };
}

export function saveExploreViewState(patch: Partial<ExploreViewState>): void {
  if (patch.search !== undefined) exploreState.search = patch.search;
  if (patch.purposeFilter !== undefined) exploreState.purposeFilter = patch.purposeFilter;
  if (patch.expandedId !== undefined) exploreState.expandedId = patch.expandedId;
}

export function saveViewScrollY(viewKey: string, y: number): void {
  if (!Number.isFinite(y) || y < 0) return;
  scrollPositions.set(viewKey, y);
}

export function getViewScrollY(viewKey: string): number {
  return scrollPositions.get(viewKey) ?? 0;
}

export function saveSkillFormState(
  skillId: string,
  launchQuestion: string,
  fields: Record<string, unknown>
): void {
  formStateCache.set(skillId, { launchQuestion, fields });
}

export function loadSkillFormState<T extends Record<string, unknown>>(
  skillId: string,
  launchQuestion: string
): Partial<T> | null {
  const entry = formStateCache.get(skillId);
  if (!entry) return null;
  if (entry.launchQuestion !== launchQuestion) return null;
  return entry.fields as Partial<T>;
}

export function clearSkillFormState(skillId?: string): void {
  if (skillId) {
    formStateCache.delete(skillId);
  } else {
    formStateCache.clear();
  }
}
