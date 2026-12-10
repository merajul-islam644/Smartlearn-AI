"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { Button, IconButton, cn } from "./ui";

/* ------------------------------- Dialog ------------------------------- */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement;
    const panel = panelRef.current;
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    // Focus the first focusable element once rendered.
    requestAnimationFrame(() => {
      const first = focusables()[0];
      first?.focus();
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
      if (e.key === "Tab") {
        const items = focusables().filter((el) => !el.hasAttribute("disabled"));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = "";
      restoreRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const widths = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl" };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <div
        className="absolute inset-0 bg-[rgba(15,16,23,0.55)]"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "relative z-10 w-full rounded-t-2xl border border-line bg-surface p-6 shadow-pop rise-in sm:rounded-2xl",
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-ink">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p>}
          </div>
          <IconButton label="Close dialog" onClick={onClose} className="-mr-2 -mt-1">
            <X size={17} aria-hidden />
          </IconButton>
        </div>
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------- ConfirmDialog ---------------------------- */

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  consequence,
  confirmLabel = "Delete",
  busy,
  danger = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  consequence?: string;
  confirmLabel?: string;
  busy?: boolean;
  danger?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{message}</p>
      {consequence && (
        <p className="mt-3 rounded-[8px] border border-warning/30 bg-warning-soft px-3 py-2 text-[13px] leading-relaxed text-warning">
          {consequence}
        </p>
      )}
    </Dialog>
  );
}

/* ----------------------------- DropdownMenu ----------------------------- */

export function DropdownMenu({
  trigger,
  items,
  align = "end",
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  items: {
    label: string;
    icon?: ReactNode;
    onSelect: () => void;
    danger?: boolean;
    disabled?: boolean;
  }[];
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const menuItems = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>("button[role='menuitem']:not([disabled])") ?? [],
        );
        const idx = menuItems.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          e.key === "ArrowDown" ? menuItems[(idx + 1) % menuItems.length] : menuItems[(idx - 1 + menuItems.length) % menuItems.length];
        next?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus());
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-flex">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-orientation="vertical"
          className={cn(
            "absolute top-full z-40 mt-1.5 min-w-44 overflow-hidden rounded-[10px] border border-line bg-surface p-1 shadow-pop rise-in",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors disabled:opacity-40",
                item.danger ? "text-danger hover:bg-danger-soft" : "text-ink hover:bg-surface-2",
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- Toasts -------------------------------- */

type ToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  body?: string;
}

const ToastCtx = createContext<{ push: (tone: ToastTone, title: string, body?: string) => void } | null>(null);

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

let toastId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const remove = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
  }, []);

  const push = useCallback(
    (tone: ToastTone, title: string, body?: string) => {
      const id = ++toastId;
      setItems((list) => [...list.slice(-3), { id, tone, title, body }]);
      timers.current.set(id, setTimeout(() => remove(id), tone === "error" ? 7000 : 4500));
    },
    [remove],
  );

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const icons: Record<ToastTone, ReactNode> = {
    success: <CircleCheck size={17} className="text-success" aria-hidden />,
    error: <TriangleAlert size={17} className="text-danger" aria-hidden />,
    info: <Info size={17} className="text-primary" aria-hidden />,
  };

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      {/* Toasts only exist after user actions, so this never renders during
          hydration — avoids portal/SSR DOM-order mismatches. */}
      {items.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            aria-atomic="false"
            className="pointer-events-none fixed right-4 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:right-6 sm:bottom-24"
          >
            {items.map((t) => (
              <div
                key={t.id}
                role={t.tone === "error" ? "alert" : "status"}
                className={cn(
                  "pointer-events-auto flex items-start gap-2.5 rounded-[10px] border bg-surface p-3.5 shadow-pop rise-in",
                  t.tone === "error" ? "border-danger/40" : "border-line",
                )}
              >
                <span className="mt-px">{icons[t.tone]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{t.body}</p>}
                </div>
                <IconButton label="Dismiss notification" onClick={() => remove(t.id)} className="-mr-1.5 -mt-1 h-7 w-7">
                  <X size={14} aria-hidden />
                </IconButton>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </ToastCtx.Provider>
  );
}
