import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Touch / pantallas estrechas: scroll nativo (Lenis provoca saltos en iOS/Android). */
function shouldUseNativeScroll() {
  return (
    window.matchMedia("(pointer: coarse)").matches ||
    window.matchMedia("(max-width: 768px)").matches ||
    "ontouchstart" in window
  );
}

/**
 * Desktop: Lenis + GSAP ScrollTrigger.
 * Móvil: scroll nativo + ScrollTrigger (sin smooth virtual).
 * Persistente entre View Transitions.
 */
export default function SmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion()) {
      document.documentElement.classList.remove("lenis", "lenis-smooth");
      return;
    }

    const useNative = shouldUseNativeScroll();
    let lenis: Lenis | null = null;
    let ticker: ((time: number) => void) | null = null;
    let refreshTimer: number | null = null;

    const refreshTriggers = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        ScrollTrigger.refresh();
        lenis?.resize();
      }, 80);
    };

    if (!useNative) {
      lenis = new Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        syncTouch: false,
        touchMultiplier: 0,
      });

      lenis.on("scroll", ScrollTrigger.update);

      ticker = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(ticker);
      gsap.ticker.lagSmoothing(0);
      (window as Window & { __andreaLenis?: Lenis }).__andreaLenis = lenis;
    } else {
      document.documentElement.classList.add("andrea-native-scroll");
      // ScrollTrigger escucha scroll nativo; evita pelear con el motor táctil.
      ScrollTrigger.defaults({ invalidateOnRefresh: true });
    }

    const onPageLoad = () => {
      requestAnimationFrame(() => {
        refreshTriggers();
      });
    };

    const onAfterSwap = () => {
      // Evita restaurar una posición fantasma entre páginas (causa “saltos”).
      window.scrollTo({ top: 0, left: 0, behavior: "instant" in document.documentElement ? "instant" : "auto" } as ScrollToOptions);
      requestAnimationFrame(() => refreshTriggers());
    };

    const onLock = () => lenis?.stop();
    const onUnlock = () => lenis?.start();

    // Imágenes / fuentes que reflowean → refresh controlado
    const onLoadCapture = (e: Event) => {
      const t = e.target;
      if (t instanceof HTMLImageElement || t instanceof HTMLVideoElement) {
        refreshTriggers();
      }
    };

    document.addEventListener("astro:page-load", onPageLoad);
    document.addEventListener("astro:after-swap", onAfterSwap);
    window.addEventListener("andrea:scroll-lock", onLock);
    window.addEventListener("andrea:scroll-unlock", onUnlock);
    document.addEventListener("load", onLoadCapture, true);

    // Resize del visualViewport (barra del navegador) sin reflow agresivo
    const vv = window.visualViewport;
    const onVv = () => {
      if (useNative) return; // en móvil no refrescar en cada píxel de la barra
      refreshTriggers();
    };
    vv?.addEventListener("resize", onVv);

    refreshTriggers();

    return () => {
      document.removeEventListener("astro:page-load", onPageLoad);
      document.removeEventListener("astro:after-swap", onAfterSwap);
      window.removeEventListener("andrea:scroll-lock", onLock);
      window.removeEventListener("andrea:scroll-unlock", onUnlock);
      document.removeEventListener("load", onLoadCapture, true);
      vv?.removeEventListener("resize", onVv);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      if (ticker) gsap.ticker.remove(ticker);
      lenis?.destroy();
      delete (window as Window & { __andreaLenis?: Lenis }).__andreaLenis;
      document.documentElement.classList.remove("andrea-native-scroll");
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  return null;
}
