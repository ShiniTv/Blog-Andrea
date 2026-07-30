import {
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
  type MouseEvent,
} from "react";

interface MagneticLinkProps {
  href: string;
  children: ReactNode;
  className?: string;
  strength?: number;
}

/**
 * Enlace de navegación sin borde: el texto se atrae sutilmente hacia el cursor.
 */
export default function MagneticLink({
  href,
  children,
  className = "",
  strength = 0.35,
}: MagneticLinkProps) {
  const rootRef = useRef<HTMLAnchorElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouch =
      window.matchMedia("(pointer: coarse)").matches ||
      window.matchMedia("(max-width: 768px)").matches;
    if (reduce || isTouch) return;

    const root = rootRef.current;
    const label = labelRef.current;
    if (!root || !label) return;

    const onMove = (event: globalThis.MouseEvent) => {
      const rect = root.getBoundingClientRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height / 2;
      label.style.transform = `translate3d(${x * strength}px, ${y * strength}px, 0)`;
    };

    const onLeave = () => {
      label.style.transform = "translate3d(0, 0, 0)";
    };

    root.addEventListener("mousemove", onMove);
    root.addEventListener("mouseleave", onLeave);

    return () => {
      root.removeEventListener("mousemove", onMove);
      root.removeEventListener("mouseleave", onLeave);
    };
  }, [strength]);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // View Transitions maneja la navegación; evitamos interferencias innecesarias.
    event.currentTarget.blur();
  };

  return (
    <a
      ref={rootRef}
      href={href}
      onClick={onClick}
      className={`inline-flex items-center justify-center px-1 py-2 font-sans text-sm tracking-[0.12em] uppercase text-charcoal/75 transition-colors duration-300 hover:text-charcoal ${className}`}
      style={{ "--magnetic-ease": "cubic-bezier(0.22, 1, 0.36, 1)" } as CSSProperties}
    >
      <span
        ref={labelRef}
        className="inline-block will-change-transform"
        style={{
          transition: "transform 0.45s var(--magnetic-ease)",
        }}
      >
        {children}
      </span>
    </a>
  );
}
