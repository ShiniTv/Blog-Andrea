import { useAuth } from "../../lib/auth";

interface ManageBarProps {
  href?: string;
  label?: string;
}

/**
 * Barra fija: solo visible si hay sesión admin.
 */
export default function ManageBar({
  href = "/admin/panel",
  label = "Gestionar contenido",
}: ManageBarProps) {
  const { user, loading } = useAuth();

  if (loading || !user) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-sand/80 bg-off-white/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md md:px-8">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <p className="min-w-0 truncate font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/50">
          Modo edición
        </p>
        <a
          href={href}
          className="shrink-0 bg-charcoal px-4 py-2.5 font-sans text-[11px] uppercase tracking-[0.16em] text-off-white transition-opacity hover:opacity-90"
        >
          {label}
        </a>
      </div>
    </div>
  );
}
