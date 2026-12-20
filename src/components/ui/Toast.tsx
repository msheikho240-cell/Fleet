"use client";

import { useEffect, useState } from "react";

type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const listeners = new Set<(t: ToastItem) => void>();
let nextId = 1;

/** Show a small notification from anywhere in the app: toast("Saved") or toast("Oops", "error"). */
export function toast(message: string, kind: ToastKind = "success") {
  const item = { id: nextId++, kind, message };
  listeners.forEach((l) => l(item));
}

const STYLES: Record<ToastKind, { ring: string; icon: string; path: string }> = {
  success: { ring: "bg-emerald-500", icon: "text-white", path: "M4.5 12.75l6 6 9-13.5" },
  error: { ring: "bg-red-500", icon: "text-white", path: "M6 18L18 6M6 6l12 12" },
  info: { ring: "bg-brand-500", icon: "text-white", path: "M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M12 8.25h.008v.008H12V8.25z" },
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const add = (t: ToastItem) => {
      setItems((prev) => [...prev.slice(-3), t]);
      setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== t.id)), t.kind === "error" ? 6000 : 3500);
    };
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);

  return (
    <div className="fixed z-[100] bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 flex flex-col gap-2 w-[calc(100%-2rem)] sm:w-auto pointer-events-none" aria-live="polite">
      {items.map((t) => {
        const s = STYLES[t.kind];
        return (
          <div key={t.id} className="pointer-events-auto flex items-center gap-3 bg-slate-900 text-white pl-3 pr-5 py-3 rounded-2xl shadow-xl animate-slide-up sm:min-w-[280px]">
            <span className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${s.ring}`}>
              <svg className={`w-4 h-4 ${s.icon}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d={s.path} />
              </svg>
            </span>
            <span className="text-sm font-medium">{t.message}</span>
          </div>
        );
      })}
    </div>
  );
}
