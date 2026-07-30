import { useEffect, useId, useState } from "react";
import MagneticLink from "./MagneticLink";
import ThemeToggle from "./ThemeToggle";

/** Enlaces públicos (Admin queda fuera del menú; se entra por /admin). */
const links = [
  { href: "/", label: "Inicio" },
  { href: "/galeria", label: "Galería" },
  { href: "/escritos", label: "Escritos" },
  { href: "/sobre", label: "Sobre" },
] as const;

type NavTone = "light" | "dark";

interface SiteHeaderProps {
  pathname?: string;
}

function startsOnDark(pathname: string) {
  return (
    pathname === "/" ||
    pathname.startsWith("/galeria") ||
    pathname.startsWith("/escritos")
  );
}

/**
 * Todos los links comparten color.
 * El tono cambia al scroll según `data-nav-tone` de las secciones bajo la barra.
 */
export default function SiteHeader({ pathname = "/" }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  const [tone, setTone] = useState<NavTone>(startsOnDark(pathname) ? "dark" : "light");
  const panelId = useId();
  const onDark = tone === "dark";

  useEffect(() => {
    setOpen(false);
    setTone(startsOnDark(pathname) ? "dark" : "light");
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    window.dispatchEvent(new CustomEvent(open ? "andrea:scroll-lock" : "andrea:scroll-unlock"));
    return () => {
      document.body.style.overflow = "";
      window.dispatchEvent(new CustomEvent("andrea:scroll-unlock"));
    };
  }, [open]);

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-nav-tone]"));

    if (sections.length === 0) {
      setTone("light");
      return;
    }

    let raf = 0;
    const updateTone = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const probeY = 56;
        let current: NavTone = startsOnDark(pathname) ? "dark" : "light";

        for (const section of sections) {
          const rect = section.getBoundingClientRect();
          if (rect.top <= probeY && rect.bottom > probeY) {
            const value = section.dataset.navTone;
            if (value === "dark" || value === "light") {
              current = value;
              break;
            }
          }
        }

        setTone(current);
      });
    };

    updateTone();
    window.addEventListener("scroll", updateTone, { passive: true });
    window.addEventListener("resize", updateTone);

    return () => {
      window.removeEventListener("scroll", updateTone);
      window.removeEventListener("resize", updateTone);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [pathname]);

  const isActive = (href: string) =>
    pathname === href || (href !== "/" && pathname.startsWith(href));

  const linkClass = (href: string) => {
    const active = isActive(href);
    if (onDark) {
      return active ? "!text-paper" : "!text-paper/85 hover:!text-paper";
    }
    return active ? "!text-charcoal" : "!text-charcoal/70 hover:!text-charcoal";
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)] transition-[background-color,box-shadow,backdrop-filter] duration-300 ${
        onDark
          ? "bg-gradient-to-b from-[#1A1A1A]/50 to-transparent"
          : "border-b border-sand/50 bg-off-white/95 shadow-[0_1px_0_rgba(26,26,26,0.04)] backdrop-blur-md"
      }`}
    >
      <nav
        className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5 md:px-10 md:py-4"
        aria-label="Principal"
      >
        <a
          href="/"
          className={`font-serif text-lg tracking-tight transition-colors duration-300 hover:opacity-70 sm:text-xl ${
            onDark ? "text-paper" : "text-charcoal"
          }`}
        >
          Andrea
        </a>

        <div className="flex items-center gap-2 md:gap-6">
          <ul className="hidden items-center gap-8 md:flex md:gap-12">
            {links.map((link) => (
              <li key={link.href}>
                <MagneticLink
                  href={link.href}
                  className={`!tracking-[0.14em] transition-colors duration-300 ${linkClass(link.href)}`}
                >
                  {link.label}
                </MagneticLink>
              </li>
            ))}
          </ul>

          <ThemeToggle onDarkSurface={onDark && !open} className="hidden md:inline-flex" />

          <button
            type="button"
            className={`relative z-[60] flex h-11 w-11 items-center justify-center transition-colors duration-300 md:hidden ${
              open ? "text-charcoal" : onDark ? "text-paper" : "text-charcoal"
            }`}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setOpen((value) => !value)}
          >
            <span className="sr-only">Menú</span>
            <span className="flex w-5 flex-col gap-1.5" aria-hidden="true">
              <span
                className={`block h-px w-full bg-current transition-transform duration-300 ${
                  open ? "translate-y-[7px] rotate-45" : ""
                }`}
              />
              <span
                className={`block h-px w-full bg-current transition-opacity duration-300 ${
                  open ? "opacity-0" : ""
                }`}
              />
              <span
                className={`block h-px w-full bg-current transition-transform duration-300 ${
                  open ? "-translate-y-[7px] -rotate-45" : ""
                }`}
              />
            </span>
          </button>
        </div>
      </nav>

      <div
        id={panelId}
        className={`fixed inset-0 z-50 bg-off-white transition-[opacity,visibility] duration-300 md:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0 pointer-events-none"
        }`}
        aria-hidden={!open}
      >
        <div className="flex h-full flex-col px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-[calc(5.5rem+env(safe-area-inset-top))]">
          <nav aria-label="Menú móvil">
            <ul className="flex flex-col">
              {links.map((link) => (
                <li key={link.href} className="border-b border-sand/50">
                  <a
                    href={link.href}
                    className={`block py-4 font-serif text-3xl tracking-tight transition-colors sm:text-4xl ${
                      isActive(link.href) ? "text-charcoal" : "text-charcoal/50 hover:text-charcoal"
                    }`}
                    onClick={() => setOpen(false)}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li className="border-b border-sand/50">
                <ThemeToggle variant="menu" />
              </li>
            </ul>
          </nav>
          <p className="mt-auto pt-10 font-sans text-[11px] uppercase tracking-[0.18em] text-charcoal/40">
            Fotografía & narrativa
          </p>
        </div>
      </div>
    </header>
  );
}
