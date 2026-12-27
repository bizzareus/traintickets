"use client";

import { useEffect, useState } from "react";
import Script from "next/script";

const ADSENSE_SRC =
  "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2619716052518481";

/**
 * Loads AdSense after the page is idle so its main-thread work does not
 * compete with LCP/hydration. CDP CPU profiles on /trains and /chart-times
 * showed pagead2 among the top non-first-party sample hosts during load
 * when this tag was in <head> as an async script.
 */
export function DeferredMonetizationScripts() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const arm = () => {
      if (cancelled) return;
      const start = () => {
        if (!cancelled) setReady(true);
      };
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(start, { timeout: 4000 });
      } else {
        timeoutId = setTimeout(start, 2500);
      }
    };

    if (document.readyState === "complete") {
      arm();
    } else {
      window.addEventListener("load", arm, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", arm);
      if (idleId != null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, []);

  if (!ready) return null;

  return (
    <Script
      id="adsense-deferred"
      src={ADSENSE_SRC}
      strategy="afterInteractive"
      crossOrigin="anonymous"
    />
  );
}
