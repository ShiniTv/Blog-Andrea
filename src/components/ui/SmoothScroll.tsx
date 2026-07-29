import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Lenis + GSAP ScrollTrigger sincronizados.
 * Persistente entre View Transitions.
 */
export default function SmoothScroll() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on("scroll", ScrollTrigger.update);

    const ticker = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(ticker);
    gsap.ticker.lagSmoothing(0);

    const onPageLoad = () => {
      lenis.resize();
      ScrollTrigger.refresh();
    };

    const onLock = () => lenis.stop();
    const onUnlock = () => lenis.start();

    document.addEventListener("astro:page-load", onPageLoad);
    window.addEventListener("andrea:scroll-lock", onLock);
    window.addEventListener("andrea:scroll-unlock", onUnlock);

    return () => {
      document.removeEventListener("astro:page-load", onPageLoad);
      window.removeEventListener("andrea:scroll-lock", onLock);
      window.removeEventListener("andrea:scroll-unlock", onUnlock);
      gsap.ticker.remove(ticker);
      lenis.destroy();
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, []);

  return null;
}
