import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { adminBtnGhost, adminBtnPrimary, adminInputClass } from "./AdminChrome";

type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Estilo destructivo (eliminar) */
  danger?: boolean;
};

type PromptOptions = {
  title: string;
  description?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

type DialogApi = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
};

const AdminDialogContext = createContext<DialogApi | null>(null);

export function useAdminDialog(): DialogApi {
  const ctx = useContext(AdminDialogContext);
  if (!ctx) {
    throw new Error("useAdminDialog debe usarse dentro de AdminDialogProvider");
  }
  return ctx;
}

type Mode =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (value: string | null) => void }
  | null;

export function AdminDialogProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(null);
  const [promptValue, setPromptValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setMode({ kind: "confirm", options, resolve });
    });
  }, []);

  const prompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      setPromptValue(options.defaultValue ?? "");
      setMode({ kind: "prompt", options, resolve });
    });
  }, []);

  const close = useCallback((result: boolean | string | null) => {
    setMode((current) => {
      if (!current) return null;
      if (current.kind === "confirm") current.resolve(Boolean(result));
      else current.resolve(typeof result === "string" ? result : null);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!mode) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        close(mode.kind === "confirm" ? false : null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    if (mode.kind === "prompt") {
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 40);
    }
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [mode, close]);

  const onPromptSubmit = (event: FormEvent) => {
    event.preventDefault();
    close(promptValue);
  };

  return (
    <AdminDialogContext.Provider value={{ confirm, prompt }}>
      {children}

      {mode && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6"
          role="presentation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-charcoal/45 backdrop-blur-[2px]"
            aria-label="Cerrar"
            onClick={() => close(mode.kind === "confirm" ? false : null)}
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative z-10 w-full max-w-md border border-sand/60 bg-off-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6 shadow-[0_24px_60px_-28px_rgba(26,26,26,0.55)] sm:px-7 sm:py-7"
          >
            <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-charcoal/40">
              {mode.kind === "confirm"
                ? mode.options.danger
                  ? "Confirmar"
                  : "Aviso"
                : "Editar"}
            </p>
            <h2
              id={titleId}
              className="mt-2 font-serif text-2xl leading-snug tracking-tight text-charcoal"
            >
              {mode.options.title}
            </h2>
            {mode.options.description && (
              <p className="mt-3 font-sans text-sm leading-relaxed text-charcoal/55">
                {mode.options.description}
              </p>
            )}

            {mode.kind === "prompt" ? (
              <form onSubmit={onPromptSubmit} className="mt-6 space-y-6">
                <input
                  ref={inputRef}
                  value={promptValue}
                  onChange={(e) => setPromptValue(e.target.value)}
                  placeholder={mode.options.placeholder}
                  className={adminInputClass}
                  autoComplete="off"
                />
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => close(null)}
                    className={`${adminBtnGhost} w-full !min-h-11 sm:w-auto`}
                  >
                    {mode.options.cancelLabel ?? "Cancelar"}
                  </button>
                  <button type="submit" className={`${adminBtnPrimary} w-full !min-h-11 sm:w-auto`}>
                    {mode.options.confirmLabel ?? "Guardar"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => close(false)}
                  className={`${adminBtnGhost} w-full !min-h-11 sm:w-auto`}
                >
                  {mode.options.cancelLabel ?? "Cancelar"}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => close(true)}
                  className={`${adminBtnPrimary} w-full !min-h-11 sm:w-auto ${
                    mode.options.danger ? "!bg-charcoal" : ""
                  }`}
                >
                  {mode.options.confirmLabel ?? "Confirmar"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminDialogContext.Provider>
  );
}
