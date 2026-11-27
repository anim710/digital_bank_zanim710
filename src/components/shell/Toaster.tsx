"use client";

import { useEffect } from "react";
import { CircleCheck, CircleX, Info, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store";
import { dismissToast, type Toast } from "@/features/ui/uiSlice";

const ICONS = { success: CircleCheck, error: CircleX, info: Info };
const COLORS = { success: "text-success", error: "text-danger", info: "text-info" };

function ToastItem({ toast }: { toast: Toast }) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), toast.tone === "error" ? 7000 : 4500);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id, toast.tone]);
  const Icon = ICONS[toast.tone];
  return (
    <div className="pointer-events-auto flex w-full gap-3 rounded-xl border border-line bg-surface p-4 shadow-lg">
      <Icon className={`mt-0.5 size-5 shrink-0 ${COLORS[toast.tone]}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-fg">{toast.title}</p>
        {toast.body && <p className="mt-0.5 text-sm text-muted">{toast.body}</p>}
      </div>
      <button onClick={() => dispatch(dismissToast(toast.id))} className="self-start rounded p-0.5 text-muted hover:text-fg" aria-label="Dismiss">
        <X className="size-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useAppSelector((s) => s.ui.toasts);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:left-auto sm:w-96">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}
