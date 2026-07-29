import type { ReactNode } from "react";

interface AdminPageHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}

/** Cabecera uniforme de cada apartado del panel. Compacta en móvil. */
export function AdminPageHeader({ eyebrow, title, description, action }: AdminPageHeaderProps) {
  return (
    <div className="mb-5 flex flex-col gap-3 border-b border-sand/60 pb-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-6">
      <div className="min-w-0 max-w-2xl">
        <p className="font-sans text-[9px] uppercase tracking-[0.18em] text-charcoal/40 sm:text-[10px]">
          {eyebrow}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mt-1.5">
          <h2 className="font-serif text-xl leading-tight tracking-tight text-charcoal sm:text-2xl md:text-[1.85rem]">
            {title}
          </h2>
          {action && <div className="shrink-0 sm:hidden">{action}</div>}
        </div>
        {description && (
          <p className="mt-1.5 hidden max-w-xl font-sans text-sm leading-relaxed text-charcoal/55 sm:mt-2.5 sm:block sm:text-[15px]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="hidden shrink-0 sm:block">{action}</div>}
    </div>
  );
}

interface AdminCardProps {
  children: ReactNode;
  className?: string;
  padded?: boolean;
}

export function AdminCard({ children, className = "", padded = true }: AdminCardProps) {
  return (
    <div
      className={`overflow-hidden border border-sand/70 bg-off-white ${
        padded ? "p-3.5 sm:p-6 md:p-8" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

interface AdminFieldProps {
  label: string;
  children: ReactNode;
  hint?: string;
}

export function AdminField({ label, children, hint }: AdminFieldProps) {
  return (
    <div>
      <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/50 sm:text-[11px]">
        {label}
      </label>
      {children}
      {hint && <p className="mt-2 font-sans text-xs leading-relaxed text-charcoal/45">{hint}</p>}
    </div>
  );
}

export const adminInputClass =
  "w-full border-b border-sand bg-transparent py-2.5 font-sans text-[15px] text-charcoal outline-none transition-colors placeholder:text-charcoal/30 focus:border-charcoal";

export const adminBtnPrimary =
  "inline-flex min-h-12 items-center justify-center bg-charcoal px-5 font-sans text-[11px] uppercase tracking-[0.16em] text-off-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35";

export const adminBtnGhost =
  "inline-flex min-h-12 items-center justify-center border border-charcoal/20 px-5 font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal transition-colors hover:border-charcoal disabled:opacity-35";
