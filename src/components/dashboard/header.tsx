"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  LogOut,
  Menu,
  Search,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { Avatar } from "@/components/ui/avatar";
import { formatMoney, monthKey } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const router = useRouter();
  const { settings, bills, budgets, expenses } = useStore();
  const { user, logout } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const notifications = useMemo(() => {
    const items: { icon: typeof AlertTriangle; type: "warning" | "info"; title: string; subtitle: string; href: string }[] = [];
    const curMonth = monthKey(new Date());

    budgets
      .filter((b) => b.month === curMonth && b.limit > 0)
      .forEach((b) => {
        const spent = expenses
          .filter((e) => e.category === b.category && monthKey(e.date) === curMonth)
          .reduce((s, e) => s + e.amount, 0);
        const pct = Math.round((spent / b.limit) * 100);
        if (pct >= 80) {
          items.push({
            icon: AlertTriangle,
            type: "warning",
            title: `${b.category} budget at ${pct}%`,
            subtitle: `${formatMoney(spent, settings.currency)} of ${formatMoney(b.limit, settings.currency)}`,
            href: "/dashboard/budgets",
          });
        }
      });

    bills
      .filter((b) => !b.paid)
      .slice(0, 3)
      .forEach((b) => {
        items.push({
          icon: AlertTriangle,
          type: "warning",
          title: `${b.title} unpaid`,
          subtitle: `${formatMoney(b.amount, settings.currency)} due ${b.dueDate}`,
          href: "/dashboard/bills",
        });
      });

    return items;
  }, [bills, budgets, expenses, settings.currency]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/dashboard/expenses?q=${encodeURIComponent(q)}` : "/dashboard/expenses");
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      window.location.href = "/login";
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName = user?.displayName || settings.name || "Account";
  const displayEmail = user?.email || settings.email || "";

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--border)] bg-[var(--background)]/95 px-4 backdrop-blur-md sm:px-6">
      <button
        onClick={onMenuClick}
        className="rounded-lg p-2 text-[var(--muted-foreground)] hover:bg-[var(--muted)] lg:hidden cursor-pointer"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <form onSubmit={handleSearch} className="relative hidden max-w-sm flex-1 sm:block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search expenses, notes, tags..."
          className="h-9 w-full rounded-xl border border-[var(--input)] bg-[var(--muted)]/40 pl-9 pr-3 text-sm transition-colors placeholder:text-[var(--muted-foreground)] focus:border-transparent focus:bg-[var(--background)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
        />
      </form>

      <div className="ml-auto flex items-center gap-2">
        <div className="relative">
          <button
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative rounded-lg p-2 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)] cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            {notifications.length > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {notifications.length}
              </span>
            )}
          </button>
          <AnimatePresence>
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.97 }}
                  transition={{ duration: 0.18 }}
                  className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] card-shadow-hover"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                    <p className="text-sm font-semibold">Notifications</p>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {notifications.length} active
                    </span>
                  </div>
                  <div className="max-h-80 overflow-auto p-2">
                    {notifications.length === 0 ? (
                      <div className="flex items-center gap-3 rounded-xl px-3 py-4 text-sm text-[var(--muted-foreground)]">
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                        <span>All caught up — no budget or bill alerts.</span>
                      </div>
                    ) : (
                      notifications.map((n, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            router.push(n.href);
                          }}
                          className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--muted)] cursor-pointer"
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                              n.type === "warning" && "bg-amber-500/12 text-amber-500",
                              n.type === "info" && "bg-sky-500/12 text-sky-500"
                            )}
                          >
                            <n.icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{n.title}</p>
                            <p className="truncate text-xs text-[var(--muted-foreground)]">{n.subtitle}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        <div className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-[var(--muted)]">
          <Avatar name={displayName} src={user?.photoURL ?? undefined} />
          <div className="hidden max-w-[140px] text-left sm:block">
            <p className="truncate text-sm font-semibold leading-tight">{displayName}</p>
            {displayEmail && (
              <p className="truncate text-xs leading-tight text-[var(--muted-foreground)]">{displayEmail}</p>
            )}
          </div>
        </div>

        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="shrink-0 rounded-lg p-2 text-[var(--muted-foreground)] transition-colors hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer disabled:opacity-60"
          aria-label="Log out"
          title="Log out"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </div>
    </header>
  );
}
