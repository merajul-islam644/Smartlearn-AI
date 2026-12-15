"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  BookOpenText,
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  Clapperboard,
  FileText,
  LayoutGrid,
  LibraryBig,
  ListChecks,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
  UserRound,
} from "lucide-react";
import { api } from "@/lib/client";
import { applyTheme, getStoredTheme, type ThemePref } from "@/lib/theme";
import { relativeDate } from "@/lib/shared";
import { AiChatLauncher } from "./ai-chat";
import { Badge, Button, IconButton, cn } from "./ui";
import { Dialog, DropdownMenu, useToast } from "./overlays";
import type { AppEvent, SafeUser } from "@/lib/types";

/* ------------------------------- Brand ------------------------------- */

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect x="4" y="7" width="20" height="15" rx="3.5" fill="var(--primary)" opacity="0.35" />
      <rect x="8" y="10" width="20" height="15" rx="3.5" fill="var(--primary)" />
      <path d="M13 17.5h6M13 20.5h4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function Wordmark() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 rounded-[8px] px-1 py-1" aria-label="SmartLearn AI home">
      <LogoMark />
      <span className="text-[15px] font-bold tracking-tight text-ink">
        SmartLearn<span className="text-primary"> AI</span>
      </span>
    </Link>
  );
}

/* ----------------------------- Navigation ----------------------------- */

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { href: "/library", label: "My Library", icon: LibraryBig },
  { href: "/flashcards", label: "Flashcards", icon: BookOpenText },
  { href: "/quizzes", label: "Quizzes", icon: ListChecks },
  { href: "/plans", label: "Learning Plans", icon: FileText },
  { href: "/progress", label: "Progress", icon: TrendingUp },
  { href: "/newsfeed", label: "Campus Feed", icon: Clapperboard },
];

function NavItem({
  href,
  label,
  icon: Icon,
  collapsed,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: typeof LayoutGrid;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(href + "/");
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "group relative flex h-10 items-center gap-3 rounded-[9px] px-3 text-sm font-medium transition-colors",
        active ? "bg-primary-soft text-primary" : "text-muted hover:bg-surface-2 hover:text-ink",
        collapsed && "justify-center px-0",
      )}
    >
      {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary" aria-hidden />}
      <Icon size={18} strokeWidth={active ? 2.2 : 1.8} aria-hidden className="shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

/* ------------------------------- Sidebar ------------------------------- */

function SidebarContent({
  user,
  collapsed,
  onCollapse,
  onNavigate,
  onHelp,
}: {
  user: SafeUser;
  collapsed: boolean;
  onCollapse?: () => void;
  onNavigate?: () => void;
  onHelp?: () => void;
}) {
  const router = useRouter();
  const { push } = useToast();

  const signOut = async () => {
    try {
      await api.post("/api/auth/logout");
      router.push("/login");
    } catch {
      push("error", "Could not sign out", "Try again in a moment.");
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Same height as the topbar (h-14) so their bottom borders form one
          continuous line across the whole app. */}
      <div className={cn("flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line px-4", collapsed && "justify-center px-2")}>
        {!collapsed ? (
          <>
            <Wordmark />
            {onCollapse && (
              <IconButton label="Minimize sidebar" onClick={onCollapse} className="-mr-1.5">
                <PanelLeftClose size={17} aria-hidden />
              </IconButton>
            )}
          </>
        ) : (
          <Link href="/dashboard" aria-label="SmartLearn AI home" className="rounded-[8px] p-1"><LogoMark /></Link>
        )}
      </div>

      <nav aria-label="Main" className={cn("flex flex-col gap-0.5 px-3", collapsed && "px-2")}>
        {NAV.map((item) => (
          <NavItem key={item.href} {...item} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </nav>

      <div className={cn("mt-auto flex flex-col gap-0.5 border-t border-line px-3 pb-4 pt-3", collapsed && "px-2")}>
        {!collapsed && (
          <button
            type="button"
            onClick={onHelp}
            className="flex h-10 items-center gap-3 rounded-[9px] px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <CircleHelp size={18} strokeWidth={1.8} aria-hidden />
            Help &amp; feedback
          </button>
        )}
        <NavItem href="/settings" label="Settings" icon={Settings} collapsed={collapsed} onNavigate={onNavigate} />

        <div className={cn("mt-3 flex items-center gap-2 rounded-[9px] px-2 py-1.5", collapsed && "justify-center px-0")}>
          <Link
            href="/settings"
            onClick={onNavigate}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-white"
            aria-label={`${user.name} — profile and settings`}
          >
            {initials(user.name)}
          </Link>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-4 text-ink">{user.name}</p>
              <p className="truncate text-[11.5px] leading-4 text-muted">{user.email}</p>
            </div>
          )}
          {!collapsed && (
            <IconButton label="Sign out" onClick={signOut}>
              <LogOut size={16} aria-hidden />
            </IconButton>
          )}
        </div>

        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="mt-1 flex h-8 items-center gap-2 rounded-[8px] px-2 text-xs font-medium text-faint transition-colors hover:text-ink"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight size={15} aria-hidden /> : <ChevronsLeft size={15} aria-hidden />}
            {!collapsed && "Collapse"}
          </button>
        )}
      </div>
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/* ------------------------------ Topbar ------------------------------ */

function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [unread, setUnread] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ events: AppEvent[]; unread: number }>("/api/events");
      setEvents(data.events);
      setUnread(data.unread);
    } catch {
      // bell is non-critical; stay quiet
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      setUnread(0);
      try {
        await api.patch("/api/events");
      } catch {
        // non-critical
      }
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <IconButton label={`Notifications${unread > 0 ? ` (${unread} unread)` : ""}`} onClick={toggle} className="relative">
        <Bell size={17} aria-hidden />
        {unread > 0 && (
          <span
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"
            aria-hidden
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </IconButton>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-80 overflow-hidden rounded-[10px] border border-line bg-surface shadow-pop rise-in">
          <p className="border-b border-line px-4 py-2.5 text-[13px] font-bold text-ink">Notifications</p>
          <div className="quiet-scroll max-h-80 overflow-y-auto">
            {events.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-muted">
                Nothing yet. You’ll hear about finished processing and review reminders here.
              </p>
            ) : (
              events.map((e) => (
                <Link
                  key={e.id}
                  href={e.href ?? "/dashboard"}
                  onClick={() => setOpen(false)}
                  className="block border-b border-line px-4 py-3 transition-colors last:border-0 hover:bg-surface-2"
                >
                  <p className="text-[13px] font-semibold text-ink">{e.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted">{e.body}</p>
                  <p className="mt-1 text-[11px] text-faint">{relativeDate(e.createdAt)}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* Quick light/dark toggle for the topbar. If the stored preference is
 * "system", it resolves to the effective scheme first, then flips it. The
 * choice is saved locally (and best-effort to the server so Settings stays
 * in sync). */
function ThemeToggle() {
  const [pref, setPref] = useState<ThemePref>("system");

  useEffect(() => {
    setPref(getStoredTheme());
  }, []);

  const toggle = () => {
    const effective =
      pref === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : pref;
    const next: ThemePref = effective === "dark" ? "light" : "dark";
    applyTheme(next);
    setPref(next);
    // Best-effort sync with Settings → Appearance.
    void api.patch("/api/auth/me", { preferences: { theme: next } }).catch(() => undefined);
  };

  const isDark = pref === "dark" || (pref === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  return (
    <IconButton
      label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={toggle}
    >
      {isDark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
    </IconButton>
  );
}

function Topbar({
  user,
  onOpenMobileNav,
  sidebarCollapsed,
  onToggleSidebar,
}: {
  user: SafeUser;
  onOpenMobileNav: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}) {
  const router = useRouter();
  const { push } = useToast();

  const signOut = async () => {
    try {
      await api.post("/api/auth/logout");
      router.push("/login");
    } catch {
      push("error", "Could not sign out", "Try again in a moment.");
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-sm lg:px-6">
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label="Open navigation"
        className="flex h-9 w-9 items-center justify-center rounded-[8px] text-muted hover:bg-surface-2 lg:hidden"
      >
        <LayoutGrid size={19} aria-hidden />
      </button>

      {/* When the sidebar rail is collapsed, its expand control lives here. */}
      {sidebarCollapsed && (
        <IconButton
          label="Expand sidebar"
          onClick={onToggleSidebar}
          className="hidden lg:inline-flex"
        >
          <PanelLeftOpen size={18} aria-hidden />
        </IconButton>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        <ThemeToggle />
        <NotificationsMenu />
        <DropdownMenu
          align="end"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              aria-label="Account menu"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-white transition-opacity hover:opacity-90"
            >
              {initials(user.name)}
            </button>
          )}
          items={[
            { label: "Profile & settings", icon: <UserRound size={15} aria-hidden />, onSelect: () => router.push("/settings") },
            { label: "Sign out", icon: <LogOut size={15} aria-hidden />, onSelect: signOut },
          ]}
        />
      </div>
    </header>
  );
}

/* ---------------------------- Mobile nav ---------------------------- */

const MORE_ITEMS = [
  { href: "/newsfeed", label: "Campus Feed", icon: Clapperboard },
  { href: "/quizzes", label: "Quizzes", icon: ListChecks },
  { href: "/plans", label: "Learning Plans", icon: FileText },
  { href: "/settings", label: "Settings", icon: Settings },
];

function MobileNav({ onHelp }: { onHelp: () => void }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const items = [
    { href: "/dashboard", label: "Home", icon: LayoutGrid },
    { href: "/library", label: "Library", icon: LibraryBig },
    { href: "create", label: "Create", icon: Sparkles, primary: true },
    { href: "/flashcards", label: "Cards", icon: BookOpenText },
    { href: "/progress", label: "Progress", icon: TrendingUp },
  ];

  return (
    <>
      <nav
        aria-label="Mobile"
        className="fixed bottom-0 left-0 right-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {items.map((item) => {
          if (item.primary) {
            return (
              <Link
                key={item.href}
                href="/create"
                aria-label="Create learning material"
                className="flex flex-1 items-center justify-center"
              >
                <span className="flex h-11 w-14 items-center justify-center rounded-xl bg-primary text-white shadow-card">
                  <item.icon size={20} aria-hidden />
                </span>
              </Link>
            );
          }
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold",
                active ? "text-primary" : "text-muted",
              )}
            >
              <item.icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold text-muted"
          aria-expanded={moreOpen}
        >
          <span aria-hidden className="flex flex-col gap-[3px]">
            <span className="h-[2px] w-4 rounded bg-current" />
            <span className="h-[2px] w-4 rounded bg-current" />
            <span className="h-[2px] w-4 rounded bg-current" />
          </span>
          More
        </button>
      </nav>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="More" size="sm">
        <div className="flex flex-col">
          {MORE_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 rounded-[9px] px-3 py-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
            >
              <item.icon size={18} className="text-muted" aria-hidden />
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onHelp();
            }}
            className="flex items-center gap-3 rounded-[9px] px-3 py-3 text-left text-sm font-medium text-ink transition-colors hover:bg-surface-2"
          >
            <CircleHelp size={18} className="text-muted" aria-hidden />
            Help &amp; feedback
          </button>
        </div>
      </Dialog>
    </>
  );
}

/* ---------------------------- Help dialog ---------------------------- */

function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Help & feedback" size="md">
      <div className="flex flex-col gap-4 text-sm leading-relaxed text-muted">
        <div>
          <p className="font-semibold text-ink">The core workflow</p>
          <p className="mt-1">
            Add a source (a website, PDF, or pasted text) → check what was extracted → generate flashcards →
            edit them → save → study with spaced repetition. Progress is tracked as you go.
          </p>
        </div>
        <div>
          <p className="font-semibold text-ink">Keyboard shortcuts in study mode</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {[
              ["Space / Enter", "Flip the card"],
              ["1 – 4", "Rate recall (Again, Hard, Good, Easy)"],
              ["Esc", "Exit the session"],
            ].map(([k, v]) => (
              <li key={k} className="flex items-center gap-2">
                <kbd className="rounded-md border border-line bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-ink">{k}</kbd>
                <span>{v}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-semibold text-ink">Send feedback</p>
          <p className="mt-1">
            Found a bug or have an idea?{" "}
            <a className="font-semibold text-primary underline underline-offset-2" href="mailto:feedback@smartlearn.local?subject=SmartLearn%20AI%20feedback">
              Email the team
            </a>
            .
          </p>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------------------------- Page header ---------------------------- */

export function Breadcrumbs({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">
        {trail.map((c, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-faint" aria-hidden>/</span>}
            {c.href && i < trail.length - 1 ? (
              <Link href={c.href} className="font-medium text-muted transition-colors hover:text-ink">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="font-medium text-muted">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumbs && <Breadcrumbs trail={breadcrumbs} />}
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ------------------------------ AppShell ------------------------------ */

export function AppShell({ user, children }: { user: SafeUser; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("sl-sidebar") === "collapsed");
    } catch {
      // storage unavailable
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("sl-sidebar", c ? "expanded" : "collapsed");
      } catch {
        // storage unavailable
      }
      return !c;
    });
  };

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-surface transition-[width] duration-200 lg:block",
          collapsed ? "w-[72px]" : "w-[248px]",
        )}
      >
        <SidebarContent user={user} collapsed={collapsed} onCollapse={toggleCollapse} onHelp={() => setHelpOpen(true)} />
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileNav && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[rgba(15,16,23,0.55)]" onClick={() => setMobileNav(false)} aria-hidden />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-line bg-surface shadow-pop rise-in">
            <SidebarContent
              user={user}
              collapsed={false}
              onNavigate={() => setMobileNav(false)}
              onHelp={() => {
                setMobileNav(false);
                setHelpOpen(true);
              }}
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={user}
          onOpenMobileNav={() => setMobileNav(true)}
          sidebarCollapsed={collapsed}
          onToggleSidebar={toggleCollapse}
        />
        <main className="flex-1 pb-24 lg:pb-8">{children}</main>
      </div>

      <MobileNav onHelp={() => setHelpOpen(true)} />
      <AiChatLauncher />
      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

export function PageContainer({ children, className, width = "wide" }: { children: ReactNode; className?: string; width?: "wide" | "narrow" }) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8",
        width === "narrow" ? "max-w-2xl" : "max-w-[1200px]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export { Badge };
