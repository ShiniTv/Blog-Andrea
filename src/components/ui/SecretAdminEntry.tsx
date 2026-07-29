import { useRef } from "react";

interface SecretAdminEntryProps {
  /** Texto visible (marca del hero) */
  children: string;
  className?: string;
}

/**
 * Atajo discreto: 3 toques/clics rápidos en la marca abren /admin.
 * Sin aspecto de botón; solo quien lo sepa puede usarlo.
 */
export default function SecretAdminEntry({ children, className = "" }: SecretAdminEntryProps) {
  const taps = useRef<{ count: number; timer: number | null }>({ count: 0, timer: null });

  const onActivate = () => {
    const state = taps.current;
    state.count += 1;
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = window.setTimeout(() => {
      state.count = 0;
      state.timer = null;
    }, 900);

    if (state.count >= 3) {
      state.count = 0;
      if (state.timer) window.clearTimeout(state.timer);
      state.timer = null;
      window.location.assign("/admin");
    }
  };

  return (
    <span
      role="text"
      tabIndex={-1}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onActivate();
      }}
      className={`cursor-default select-none ${className}`}
      title=""
      aria-label={children}
    >
      {children}
    </span>
  );
}
