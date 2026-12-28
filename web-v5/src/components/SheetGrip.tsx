import React, { useRef } from "react";

// Only the grip bar owns the drag-to-close gesture so inner articles & forms keep native scrolling.
export function SheetGrip({ close }: { close: () => void }) {
  const dragRef = useRef<{ y: number; time: number } | null>(null);

  const resetSheet = (sheet: HTMLElement | null) => {
    if (!sheet) return;
    sheet.style.transition = "transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease";
    sheet.style.transform = "";
    sheet.style.opacity = "";
  };

  const finish = (e: React.PointerEvent<HTMLDivElement>, cancel = false) => {
    const start = dragRef.current;
    if (!start) return;
    dragRef.current = null;

    const sheet = e.currentTarget.parentElement;
    const dy = Math.max(0, e.clientY - start.y);
    const dt = Math.max(1, Date.now() - start.time);
    const velocity = dy / dt;

    if (!cancel && (dy > 76 || (dy > 32 && velocity > 0.45))) {
      if (sheet) {
        sheet.style.transition = "transform 150ms ease-in, opacity 150ms ease-in";
        sheet.style.transform = "translateY(120px)";
        sheet.style.opacity = "0";
      }
      window.setTimeout(() => {
        if (sheet) {
          sheet.style.transition = "";
          sheet.style.transform = "";
          sheet.style.opacity = "";
        }
        close();
      }, 130);
      return;
    }

    resetSheet(sheet);
  };

  return (
    <div
      className="sheet-grip"
      role="button"
      tabIndex={-1}
      aria-label="向下滑动关闭弹窗"
      onPointerDown={(e) => {
        if (!e.isPrimary) return;
        dragRef.current = { y: e.clientY, time: Date.now() };
        e.currentTarget.setPointerCapture(e.pointerId);
        const sheet = e.currentTarget.parentElement;
        if (sheet) sheet.style.transition = "none";
      }}
      onPointerMove={(e) => {
        if (!e.isPrimary || !dragRef.current) return;
        const dy = Math.max(0, e.clientY - dragRef.current.y);
        const sheet = e.currentTarget.parentElement;
        if (!sheet) return;
        sheet.style.transform = `translateY(${dy}px)`;
        sheet.style.opacity = String(Math.max(0.65, 1 - dy / 420));
      }}
      onPointerUp={(e) => e.isPrimary && finish(e)}
      onPointerCancel={(e) => e.isPrimary && finish(e, true)}
    />
  );
}
