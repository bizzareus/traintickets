"use client";

import { useLayoutEffect, useRef } from "react";

const MOBILE_VIEWPORT = "(max-width: 639px)";
const MIN_FONT_PX = 12;

/**
 * On narrow viewports, shrink the element's font until its single-line text
 * fits the box. Wider viewports keep the font from CSS.
 */
export function useFitSingleLineText<T extends HTMLElement>(label: string) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    let cancelled = false;
    let fittedWidth = -1;

    const fit = (force = false) => {
      if (cancelled) return;
      const available = el.clientWidth;
      const widthKey = Math.round(available);
      const mobile = window.matchMedia(MOBILE_VIEWPORT).matches;
      if (!force && widthKey === fittedWidth) return;
      fittedWidth = widthKey;

      if (!mobile || available <= 0) {
        el.style.removeProperty("font-size");
        return;
      }

      el.style.removeProperty("font-size");
      const maxPx = parseFloat(getComputedStyle(el).fontSize) || 16;
      const naturalWidth = el.scrollWidth;
      if (naturalWidth <= available) return;

      let size = Math.max(
        MIN_FONT_PX,
        Math.floor((maxPx * available) / naturalWidth),
      );
      el.style.fontSize = `${size}px`;
      let guard = 0;
      while (
        el.scrollWidth > el.clientWidth &&
        size > MIN_FONT_PX &&
        guard < 6
      ) {
        size -= 1;
        el.style.fontSize = `${size}px`;
        guard += 1;
      }
    };

    fit(true);
    const observer = new ResizeObserver(() => fit());
    observer.observe(el);
    void document.fonts?.ready.then(() => fit(true));

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [label]);

  return ref;
}
