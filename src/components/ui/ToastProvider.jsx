"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: {
    container: "border-emerald-500/30 bg-zinc-900 text-zinc-100",
    iconWrap: "text-emerald-500",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-rose-500/30 bg-zinc-900 text-zinc-100",
    iconWrap: "text-rose-500",
    Icon: AlertCircle,
  },
  warning: {
    container: "border-amber-400/30 bg-zinc-900 text-zinc-100",
    iconWrap: "text-amber-400",
    Icon: TriangleAlert,
  },
  info: {
    container: "border-zinc-700 bg-zinc-900 text-zinc-100",
    iconWrap: "text-zinc-300",
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type = "info", title, message, duration = 4500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const value = useMemo(
    () => ({
      addToast,
      dismissToast,
      success: (message, options = {}) =>
        addToast({ ...options, type: "success", message }),
      error: (message, options = {}) =>
        addToast({ ...options, type: "error", message }),
      warning: (message, options = {}) =>
        addToast({ ...options, type: "warning", message }),
      info: (message, options = {}) =>
        addToast({ ...options, type: "info", message }),
    }),
    [addToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 top-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type] ?? TOAST_STYLES.info;
          const IconComponent = style.Icon;

          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 shadow-xl shadow-black/40 ${style.container}`}
            >
              <IconComponent
                className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconWrap}`}
                aria-hidden="true"
              />

              <div className="min-w-0 flex-1">
                {toast.title && (
                  <p className="text-sm font-semibold text-zinc-100">
                    {toast.title}
                  </p>
                )}
                {toast.message && (
                  <p className="text-sm leading-snug text-zinc-300">
                    {toast.message}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Fechar notificação"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast deve ser utilizado dentro de um ToastProvider.");
  }

  return context;
}
