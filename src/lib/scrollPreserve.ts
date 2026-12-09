export type ScrollCapture = {
  windowX: number;
  windowY: number;
  parents: { el: HTMLElement; top: number; left: number }[];
};

function scrollableParents(el: HTMLElement | null): HTMLElement[] {
  const out: HTMLElement[] = [];
  let node = el?.parentElement ?? null;
  while (node) {
    const { overflowY, overflow } = getComputedStyle(node);
    const canScrollY = /(auto|scroll|overlay)/.test(overflowY) || /(auto|scroll|overlay)/.test(overflow);
    if (canScrollY && node.scrollHeight > node.clientHeight + 1) {
      out.push(node);
    }
    node = node.parentElement;
  }
  return out;
}

/** Snapshot window + ancestor scroll positions (call before opening overlays). */
export function captureScrollPositions(anchor?: HTMLElement | null): ScrollCapture {
  return {
    windowX: window.scrollX,
    windowY: window.scrollY,
    parents: scrollableParents(anchor ?? null).map((el) => ({
      el,
      top: el.scrollTop,
      left: el.scrollLeft,
    })),
  };
}

export function restoreScrollPositions(snapshot: ScrollCapture | null | undefined): void {
  if (!snapshot || typeof window === "undefined") return;
  window.scrollTo(snapshot.windowX, snapshot.windowY);
  for (const { el, top, left } of snapshot.parents) {
    el.scrollTop = top;
    el.scrollLeft = left;
  }
}

/** Focus without scrolling the page; optionally restore a prior scroll snapshot. */
export function focusWithoutScroll(
  element: HTMLElement | null | undefined,
  snapshot?: ScrollCapture | null,
): void {
  if (!element) return;
  try {
    element.focus({ preventScroll: true });
  } catch {
    element.focus();
  }
  if (snapshot) {
    restoreScrollPositions(snapshot);
    requestAnimationFrame(() => restoreScrollPositions(snapshot));
  }
}