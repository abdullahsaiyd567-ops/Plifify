import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}

function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none absolute top-3 inset-x-3 z-[70] flex flex-col gap-2 pt-safe"
    >
      {toasts.map((toast) => {
        const tone =
          toast.variant === 'error'
            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            : toast.variant === 'success'
              ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]'
              : 'bg-white border-[#E5EAF2] text-[#0F172A]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-lg shadow-slate-900/8 text-sm font-medium animate-fade-in ${tone}`}
          >
            {toast.variant === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
            ) : toast.variant === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
