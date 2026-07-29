import { useTheme } from "../../lib/theme";

interface ThemeToggleProps {
  /** Sobre hero oscuro: contraste fijo claro */
  onDarkSurface?: boolean;
  className?: string;
  /**
   * icon = botón compacto (header)
   * menu = fila tipo link del menú móvil (serif, integrado)
   */
  variant?: "icon" | "menu";
}

export default function ThemeToggle({
  onDarkSurface = false,
  className = "",
  variant = "icon",
}: ThemeToggleProps) {
  const { ready, toggle, isDark } = useTheme();

  if (!ready) {
    if (variant === "menu") {
      return <span className="block py-3.5 font-serif text-3xl text-charcoal/20 sm:text-4xl">···</span>;
    }
    return (
      <span
        className={`inline-flex h-11 w-11 items-center justify-center ${className}`}
        aria-hidden="true"
      />
    );
  }

  if (variant === "menu") {
    return (
      <button
        type="button"
        onClick={toggle}
        className={`group flex w-full items-baseline justify-between gap-4 py-3.5 text-left transition-colors ${className}`}
        aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      >
        <span className="font-serif text-3xl tracking-tight text-charcoal/55 transition-colors group-hover:text-charcoal sm:text-4xl">
          {isDark ? "Modo claro" : "Modo oscuro"}
        </span>
        <span className="shrink-0 font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/35 group-hover:text-charcoal/55">
          {isDark ? "Oscuro" : "Claro"}
        </span>
      </button>
    );
  }

  const label = isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 items-center justify-center transition-opacity hover:opacity-70 ${
        onDarkSurface ? "text-paper" : "text-charcoal"
      } ${className}`}
    >
      {isDark ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M20.5 13.2A7.8 7.8 0 0 1 10.8 3.5 8.5 8.5 0 1 0 20.5 13.2Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}
