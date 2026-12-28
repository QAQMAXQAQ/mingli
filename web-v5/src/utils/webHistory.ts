import type { AppMode, GuideTab } from "../types";
import type { SettingsGroup } from "../screens/SettingsModal";

export interface AppRouteSnapshot {
  appMode: AppMode;
  guideTab: GuideTab;
  proActiveTab: string;
  showClarifier: boolean;
  clarifyStep: number;
  showRecommendation: boolean;
  selectedSkillId: string | null;
  skillLaunchQuestion: string;
  showQiuqian: boolean;
  showCrossSystem: boolean;
  showClassicsLibrary: boolean;
  activeReportId: string | null;
  modalTab: "settings" | "profiles" | null;
  modalInitialGroup: SettingsGroup | null;
  showHistory: boolean;
}

export interface V5HistoryState {
  __shushuV5: true;
  seq: number;
  kind: "route" | "overlay";
  route: AppRouteSnapshot;
  overlayId?: number;
  parentSeq?: number;
}

export interface OverlayEntry {
  id: number;
  seq: number;
  handler: () => void;
  closedByPop: boolean;
}

export function routesEqual(a: AppRouteSnapshot, b: AppRouteSnapshot): boolean {
  return (
    a.appMode === b.appMode &&
    a.guideTab === b.guideTab &&
    a.proActiveTab === b.proActiveTab &&
    a.showClarifier === b.showClarifier &&
    a.clarifyStep === b.clarifyStep &&
    a.showRecommendation === b.showRecommendation &&
    a.selectedSkillId === b.selectedSkillId &&
    a.skillLaunchQuestion === b.skillLaunchQuestion &&
    a.showQiuqian === b.showQiuqian &&
    a.showCrossSystem === b.showCrossSystem &&
    a.showClassicsLibrary === b.showClassicsLibrary &&
    a.activeReportId === b.activeReportId &&
    a.modalTab === b.modalTab &&
    a.modalInitialGroup === b.modalInitialGroup &&
    a.showHistory === b.showHistory
  );
}

let initialized = false;
let seqCounter = 0;
let currentSeq = 0;
let currentRoute: AppRouteSnapshot | null = null;
let routePopListener: ((route: AppRouteSnapshot, seq: number) => void) | null = null;

// In-memory trail of seq -> route so in-app back knows whether browser back lands on expected parent
const seqRouteMap = new Map<number, AppRouteSnapshot>();
const seqParentMap = new Map<number, number>();

// Active sub-overlays (LIFO) synchronized with browser history entries
let nextOverlayId = 1;
const overlayStack: OverlayEntry[] = [];
let pendingOverlayBacks = 0;
let flushBackScheduled = false;

function isV5State(st: unknown): st is V5HistoryState {
  return Boolean(st && typeof st === "object" && (st as V5HistoryState).__shushuV5 === true);
}

function scheduleOverlayHistoryBack(): void {
  pendingOverlayBacks += 1;
  if (flushBackScheduled) return;
  flushBackScheduled = true;
  queueMicrotask(() => {
    flushBackScheduled = false;
    const count = pendingOverlayBacks;
    pendingOverlayBacks = 0;
    if (count <= 0 || typeof window === "undefined") return;
    const st = window.history.state;
    if (!isV5State(st) || st.kind !== "overlay" || st.seq <= 0) return;
    // Clamp step count so we never pop below the parent route or root seq 0
    const safeSteps = Math.min(count, st.seq);
    if (safeSteps === 1) {
      window.history.back();
    } else if (safeSteps > 1) {
      window.history.go(-safeSteps);
    }
  });
}

export function initWebHistoryRouter(
  initialRoute: AppRouteSnapshot,
  onRoutePop: (route: AppRouteSnapshot, seq: number) => void
): () => void {
  routePopListener = onRoutePop;
  if (typeof window === "undefined") {
    currentRoute = initialRoute;
    return () => {
      if (routePopListener === onRoutePop) routePopListener = null;
    };
  }

  try {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  } catch {
    // ignore in restricted environments
  }

  seqCounter = 0;
  currentSeq = 0;
  currentRoute = initialRoute;
  seqRouteMap.clear();
  seqParentMap.clear();
  seqRouteMap.set(0, initialRoute);
  const rootState: V5HistoryState = {
    __shushuV5: true,
    seq: 0,
    kind: "route",
    route: initialRoute,
  };
  window.history.replaceState(rootState, "");
  initialized = true;

  const handlePopState = (ev: PopStateEvent) => {
    const st = ev.state;
    if (!isV5State(st)) {
      return;
    }
    const targetSeq = st.seq;
    const prevSeq = currentSeq;
    currentSeq = targetSeq;

    // 1. Priority: close any active sub-overlays whose seq > targetSeq (LIFO order)
    let closedOverlayCount = 0;
    for (let i = overlayStack.length - 1; i >= 0; i -= 1) {
      const entry = overlayStack[i];
      if (entry.seq > targetSeq) {
        entry.closedByPop = true;
        overlayStack.splice(i, 1);
        closedOverlayCount += 1;
        entry.handler();
      }
    }

    // 2. If user pressed browser Forward onto a stale transient overlay entry that is no longer mounted,
    // keep the underlying route cleanly without looping.
    const nextRoute = st.route;
    if (nextRoute) {
      seqRouteMap.set(targetSeq, nextRoute);
      const changed = !currentRoute || !routesEqual(currentRoute, nextRoute);
      currentRoute = nextRoute;
      if (changed) {
        routePopListener?.(nextRoute, targetSeq);
      } else if (closedOverlayCount === 0 && targetSeq > prevSeq && st.kind === "overlay") {
        // Stale transient overlay on forward: stay cleanly on route
      }
    }
  };

  window.addEventListener("popstate", handlePopState);
  return () => {
    window.removeEventListener("popstate", handlePopState);
    if (routePopListener === onRoutePop) routePopListener = null;
  };
}

export function pushAppRoute(nextRoute: AppRouteSnapshot, options?: { replace?: boolean }): void {
  if (typeof window === "undefined") {
    currentRoute = nextRoute;
    return;
  }
  if (!initialized) {
    currentRoute = nextRoute;
    return;
  }
  if (currentRoute && routesEqual(currentRoute, nextRoute) && !options?.replace) {
    return;
  }

  // If a modal overlay was just closed in the same React commit, reuse its history slot via replaceState
  // instead of racing history.back() + history.pushState().
  const shouldReplace = Boolean(options?.replace) || pendingOverlayBacks === 1;
  if (pendingOverlayBacks === 1) {
    pendingOverlayBacks = 0;
  }

  const prevSeq = currentSeq;
  if (shouldReplace) {
    const nextState: V5HistoryState = {
      __shushuV5: true,
      seq: currentSeq,
      kind: "route",
      route: nextRoute,
    };
    currentRoute = nextRoute;
    seqRouteMap.set(currentSeq, nextRoute);
    window.history.replaceState(nextState, "");
    return;
  }

  const nextSeq = ++seqCounter;
  seqParentMap.set(nextSeq, prevSeq);
  seqRouteMap.set(nextSeq, nextRoute);
  currentSeq = nextSeq;
  currentRoute = nextRoute;
  const nextState: V5HistoryState = {
    __shushuV5: true,
    seq: nextSeq,
    kind: "route",
    route: nextRoute,
  };
  window.history.pushState(nextState, "");
}

/**
 * In-app Back action aligned 1:1 with Browser Back:
 * - If an active sub-overlay is on top, closes the overlay first.
 * - Else if the previous browser history entry matches `fallbackRoute`, invokes `window.history.back()`
 *   so browser history stays completely synchronized (enabling Forward to return cleanly and preventing loops).
 * - Else (e.g. at root seq 0 or after reload), applies `fallbackRoute` via replaceState without leaving the site.
 */
export function navigateBackOrApply(
  fallbackRoute: AppRouteSnapshot,
  applyDirect: (route: AppRouteSnapshot) => void
): void {
  if (typeof window === "undefined") {
    currentRoute = fallbackRoute;
    applyDirect(fallbackRoute);
    return;
  }

  // Always close top sub-overlay first if any exists
  if (overlayStack.length > 0) {
    const top = overlayStack[overlayStack.length - 1];
    top.handler();
    return;
  }

  const st = window.history.state;
  const parentSeq = seqParentMap.get(currentSeq);
  const parentRoute = parentSeq !== undefined ? seqRouteMap.get(parentSeq) : undefined;

  if (
    isV5State(st) &&
    st.seq > 0 &&
    parentRoute &&
    routesEqual(parentRoute, fallbackRoute)
  ) {
    window.history.back();
    return;
  }

  // Fallback: update route directly & replace current history state (never calls history.back() at root seq 0)
  currentRoute = fallbackRoute;
  seqRouteMap.set(currentSeq, fallbackRoute);
  window.history.replaceState(
    {
      __shushuV5: true,
      seq: currentSeq,
      kind: "route",
      route: fallbackRoute,
    } satisfies V5HistoryState,
    ""
  );
  applyDirect(fallbackRoute);
}

/**
 * Register a sub-overlay (modal / bottom sheet / fullscreen viewer) on the unified LIFO back stack
 * AND synchronize a browser history entry so Browser Back closes it before the underlying screen.
 */
export function registerOverlayBack(handler: () => void, pushHistory = true): () => void {
  const id = nextOverlayId++;
  let entrySeq = currentSeq;

  if (pushHistory && typeof window !== "undefined" && initialized && currentRoute) {
    if (pendingOverlayBacks > 0) {
      // Reuse a closing overlay's history slot cleanly in the same React commit
      pendingOverlayBacks -= 1;
      entrySeq = currentSeq;
      const replaced: V5HistoryState = {
        __shushuV5: true,
        seq: entrySeq,
        kind: "overlay",
        route: currentRoute,
        overlayId: id,
        parentSeq: seqParentMap.get(entrySeq) ?? Math.max(0, entrySeq - 1),
      };
      window.history.replaceState(replaced, "");
    } else {
      const parentSeq = currentSeq;
      entrySeq = ++seqCounter;
      seqParentMap.set(entrySeq, parentSeq);
      seqRouteMap.set(entrySeq, currentRoute);
      currentSeq = entrySeq;
      const pushed: V5HistoryState = {
        __shushuV5: true,
        seq: entrySeq,
        kind: "overlay",
        route: currentRoute,
        overlayId: id,
        parentSeq,
      };
      window.history.pushState(pushed, "");
    }
  }

  const entry: OverlayEntry = { id, seq: entrySeq, handler, closedByPop: false };
  overlayStack.push(entry);

  return () => {
    const idx = overlayStack.findIndex((item) => item.id === id);
    if (idx !== -1) {
      overlayStack.splice(idx, 1);
    }
    if (pushHistory && !entry.closedByPop && typeof window !== "undefined" && initialized) {
      const st = window.history.state;
      if (isV5State(st) && st.kind === "overlay" && st.seq >= entry.seq) {
        scheduleOverlayHistoryBack();
      }
    }
  };
}

export function popTopOverlay(): boolean {
  if (overlayStack.length === 0) return false;
  const top = overlayStack[overlayStack.length - 1];
  top.handler();
  return true;
}

export function getActiveOverlayCount(): number {
  return overlayStack.length;
}

export function getCurrentHistorySeq(): number {
  return currentSeq;
}
