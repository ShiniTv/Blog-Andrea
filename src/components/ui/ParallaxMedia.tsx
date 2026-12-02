import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

interface ParallaxMediaProps {
  children: ReactNode;
  className?: string;
  /** Desplazamiento relativo del media (positivo = más lento que el scroll) */
  speed?: number;
}

/**
 * Parallax fotográfico.
 * En móvil / touch se desactiva: el scrub + dvh provoca saltos.
 */
export default function ParallaxMedia({
  children,
  className = "",
  speed = 0.18,
}: ParallaxMediaProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    const media = mediaRef.current;
    if (!frame || !media) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(max-width: 768px)").matches;
    if (reduce || isTouch) return;

    const travel = speed * 120;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        media,
        { yPercent: -travel },
        {
          yPercent: travel,
          ease: "none",
          scrollTrigger: {
            trigger: frame,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        },
      );
    }, frame);

    return () => ctx.revert();
  }, [speed]);

  return (
    <div ref={frameRef} className={`overflow-hidden ${className}`}>
      <div ref={mediaRef} className="h-full w-full will-change-transform md:scale-[1.15]">
        {children}
      </div>
    </div>
  );
}
