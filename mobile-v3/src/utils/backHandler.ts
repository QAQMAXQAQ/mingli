import { useEffect, useRef } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

type BackEntry = {
  id: number;
  handler: () => void;
};

let nextId = 1;
const backStack: BackEntry[] = [];

/**
 * Register a LIFO Android back-button handler while `active` is true.
 * Most recently opened modal / overlay / screen sits at the top of the stack.
 */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const cbRef = useRef(onBack);
  cbRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    const id = nextId++;
    backStack.push({ id, handler: () => cbRef.current() });
    return () => {
      const idx = backStack.findIndex((item) => item.id === id);
      if (idx !== -1) backStack.splice(idx, 1);
    };
  }, [active]);
}

/**
 * Initialize global Android hardware / gesture back button listener.
 * Returns a cleanup function.
 */
export function initAndroidBackButton(onRootBack: () => void): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;

  CapApp.addListener("backButton", () => {
    if (backStack.length > 0) {
      const top = backStack[backStack.length - 1];
      top.handler();
      return;
    }
    onRootBack();
  }).then((h) => {
    if (removed) {
      h.remove();
    } else {
      handleRef = h;
    }
  });

  return () => {
    removed = true;
    handleRef?.remove();
  };
}

export function exitAndroidApp(): void {
  if (Capacitor.isNativePlatform()) {
    CapApp.exitApp();
  }
}
