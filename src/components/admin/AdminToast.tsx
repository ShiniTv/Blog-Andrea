import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type ToastTone = "ok" | "error";

type Toast = {
  id: number;
  message: string;
  tone: ToastTone;
};

type ToastApi = {
  push: (message: string, tone?: ToastTone) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

export function useAdminToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useAdminToast requiere AdminToastProvider");
  return ctx;
}

export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const push = useCallback((message: string, tone: ToastTone = "ok") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-3), { id, message, tone }]);
  }, []);

  useEffect(() => {
    if (items.length === 0) return;
    const last = items[items.length - 1];
    const t = window.setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== last.id));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [items]);

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[95] flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        aria-live="polite"
      >
        {items.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto max-w-sm border px-4 py-3 font-sans text-sm leading-snug shadow-[0_12px_40px_-20px_rgba(26,26,26,0.5)] ${
              toast.tone === "error"
                ? "border-charcoal bg-charcoal text-off-white"
                : "border-sand/70 bg-off-white text-charcoal"
            }`}
            role="status"
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
