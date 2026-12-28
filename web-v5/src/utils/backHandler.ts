import { useEffect, useRef } from "react";
import { popTopOverlay, registerOverlayBack } from "./webHistory";

/**
 * Register a LIFO web back/Escape + Browser History overlay handler while `active` is true.
 * Most recently opened modal / overlay / sheet sits at the top of the stack and closes first
 * on both Browser Back (popstate) and Escape key.
 */
export function useBackHandler(
  active: boolean,
  onBack: () => void,
  options?: { pushHistory?: boolean }
): void {
  const cbRef = useRef(onBack);
  cbRef.current = onBack;
  const pushHistory = options?.pushHistory !== false;

  useEffect(() => {
    if (!active) return;
    return registerOverlayBack(() => cbRef.current(), pushHistory);
  }, [active, pushHistory]);
}

/**
 * Pure Web Escape listener aligned with the unified browser history overlay stack.
 * Note: At root Home, Escape does not trap or block browser navigation.
 */
export function initAndroidBackButton(onFallbackBack?: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
      return;
    }
    if (popTopOverlay()) {
      e.preventDefault();
      return;
    }
    if (onFallbackBack) {
      e.preventDefault();
      onFallbackBack();
    }
  };
  window.addEventListener("keydown", onKeyDown);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
  };
}

export function exitAndroidApp(): void {
  // Pure web edition: browser back leaves the site normally from root.
}
