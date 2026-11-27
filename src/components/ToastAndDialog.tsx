import React from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  text: string;
  tone?: "success" | "error" | "info";
}

export const ToastBanner: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  if (!toast) return null;
  const Icon =
    toast.tone === "error"
      ? AlertTriangle
      : toast.tone === "success"
        ? CheckCircle2
        : Info;
  const colorCls =
    toast.tone === "error"
      ? "bg-[#d93025] text-white"
      : toast.tone === "success"
        ? "bg-[#188038] text-white"
        : "bg-slate-900 dark:bg-slate-800 text-white border border-slate-700";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] rounded-2xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 ${colorCls}`}
    >
      <div className="flex items-center gap-2.5 text-sm font-semibold">
        <Icon className="w-5 h-5 shrink-0" />
        <span>{toast.text}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-1 rounded-lg hover:bg-white/15 shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-xl">
        <h3
          id="confirm-dialog-title"
          className="font-display text-xl font-bold text-slate-900 dark:text-white"
        >
          {title}
        </h3>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[44px] px-5 rounded-xl font-semibold text-sm text-white disabled:opacity-60 ${
              destructive
                ? "bg-[#d93025] hover:bg-[#b72219]"
                : "bg-[#1a73e8] hover:bg-[#1557b0]"
            }`}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
