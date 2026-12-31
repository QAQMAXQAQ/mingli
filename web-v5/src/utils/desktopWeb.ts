import { useSyncExternalStore } from "react";

// The APK shares the web bundle, including in landscape and Android desktop mode.
function supportsDesktopWeb() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  const native = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !native?.isNativePlatform?.() && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

const wide = supportsDesktopWeb() ? window.matchMedia("(min-width: 1180px) and (pointer: fine)") : null;
function subscribe(update: () => void) {
  wide?.addEventListener("change", update);
  return () => wide?.removeEventListener("change", update);
}
export function useDesktopWeb() {
  return useSyncExternalStore(subscribe, () => wide?.matches ?? false, () => false);
}
