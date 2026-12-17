'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration?: number;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, title?: string, duration?: number) => void;
  success: (message: string, title?: string, duration?: number) => void;
  error: (message: string, title?: string, duration?: number) => void;
  warning: (message: string, title?: string, duration?: number) => void;
  info: (message: string, title?: string, duration?: number) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

const TOAST_ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const TOAST_STYLES = {
  success: {
    container: 'bg-emerald-50/95 border-emerald-200/80 text-emerald-900 shadow-emerald-900/5',
    icon: 'text-emerald-600',
    close: 'text-emerald-600/60 hover:text-emerald-800',
  },
  error: {
    container: 'bg-rose-50/95 border-rose-200/80 text-rose-900 shadow-rose-900/5',
    icon: 'text-rose-600',
    close: 'text-rose-600/60 hover:text-rose-800',
  },
  warning: {
    container: 'bg-amber-50/95 border-amber-200/80 text-amber-900 shadow-amber-900/5',
    icon: 'text-amber-600',
    close: 'text-amber-600/60 hover:text-amber-800',
  },
  info: {
    container: 'bg-sky-50/95 border-sky-200/80 text-sky-900 shadow-sky-900/5',
    icon: 'text-sky-600',
    close: 'text-sky-600/60 hover:text-sky-800',
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', title?: string, duration: number = 3500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const newToast: ToastMessage = { id, type, title, message, duration };

      setToasts(prev => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  const success = useCallback(
    (message: string, title?: string, duration?: number) => showToast(message, 'success', title, duration),
    [showToast]
  );

  const error = useCallback(
    (message: string, title?: string, duration?: number) => showToast(message, 'error', title, duration),
    [showToast]
  );

  const warning = useCallback(
    (message: string, title?: string, duration?: number) => showToast(message, 'warning', title, duration),
    [showToast]
  );

  const info = useCallback(
    (message: string, title?: string, duration?: number) => showToast(message, 'info', title, duration),
    [showToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, success, error, warning, info, removeToast }}>
      {children}

      {/* 懸浮置頂通知容器 */}
      <aside
        aria-live="polite"
        className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-2.5 pointer-events-none w-full max-w-md px-4"
      >
        {toasts.map(toast => {
          const Icon = TOAST_ICONS[toast.type];
          const style = TOAST_STYLES[toast.type];

          return (
            <div
              key={toast.id}
              role="alert"
              className={`pointer-events-auto flex items-start gap-3 w-full p-3.5 rounded-2xl border shadow-lg backdrop-blur-md transition-all duration-200 animate-in fade-in slide-in-from-top-3 ${style.container}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${style.icon}`} />
              <div className="flex-1 min-w-0 pr-1">
                {toast.title && (
                  <h4 className="text-xs font-bold leading-tight mb-0.5">{toast.title}</h4>
                )}
                <p className="text-xs leading-relaxed font-medium break-words">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className={`p-1 rounded-lg shrink-0 transition-colors cursor-pointer ${style.close}`}
                aria-label="關閉提示"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </aside>
    </ToastContext.Provider>
  );
}
