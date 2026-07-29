import {
  forwardRef,
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";

interface MagneticButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  strength?: number;
}

/**
 * Botón de texto magnetic (sin borde), para controles de UI.
 */
const MagneticButton = forwardRef<HTMLButtonElement, MagneticButtonProps>(
  function MagneticButton(
    { children, className = "", strength = 0.35, type = "button", ...props },
    forwardedRef,
  ) {
    const localRef = useRef<HTMLButtonElement | null>(null);
    const labelRef = useRef<HTMLSpanElement>(null);

    const setRefs = (node: HTMLButtonElement | null) => {
      localRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    };

    useEffect(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) return;

      const root = localRef.current;
      const label = labelRef.current;
      if (!root || !label) return;

      const onMove = (event: MouseEvent) => {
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

    return (
      <button
        ref={setRefs}
        type={type}
        className={`inline-flex cursor-pointer items-center justify-center px-1 py-2 font-sans text-sm tracking-[0.12em] uppercase text-charcoal/80 transition-colors duration-300 hover:text-charcoal disabled:pointer-events-none disabled:opacity-30 ${className}`}
        style={{ "--magnetic-ease": "cubic-bezier(0.22, 1, 0.36, 1)" } as CSSProperties}
        {...props}
      >
        <span
          ref={labelRef}
          className="inline-block will-change-transform"
          style={{ transition: "transform 0.45s var(--magnetic-ease)" }}
        >
          {children}
        </span>
      </button>
    );
  },
);

export default MagneticButton;
