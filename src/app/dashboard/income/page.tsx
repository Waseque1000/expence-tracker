"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Gift,
  Laptop,
  Pencil,
  PiggyBank,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty";
import { useStore } from "@/lib/store";
import { useToast } from "@/components/ui/toast";
import { INCOME_SOURCES, type Income, type IncomeSource } from "@/types";
import { CURRENCY_SYMBOLS, formatDate, formatMoney, todayISO, monthKey } from "@/lib/format";
import { cn } from "@/lib/utils";

const schema = z.object({
  source: z.enum(INCOME_SOURCES as [IncomeSource, ...IncomeSource[]]),
  amount: z.coerce.number().positive("Enter a valid amount"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional(),
});

type Values = z.infer<typeof schema>;
type Period = "6m" | "12m" | "year";

const periodLabels: Record<Period, string> = {
  "6m": "Last 6 months",
  "12m": "Last 12 months",
  year: "This year",
};

const sourceColors = ["#10b981", "#3b82f6", "#f59e0b", "#a855f7", "#ec4899", "#06b6d4"];
const sourceIcons: Record<IncomeSource, LucideIcon> = {
  Salary: Briefcase,
  Freelancing: Laptop,
  Business: Building2,
  Bonus: Gift,
  Investment: TrendingUp,
  "Other Income": Sparkles,
};

function monthLabel(value: string, options?: Intl.DateTimeFormatOptions) {
  return new Date(`${value}-01T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    ...options,
  });
}

function monthStartKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export default function IncomePage() {
  const { income, expenses, addIncome, updateIncome, deleteIncome, settings } = useStore();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [period, setPeriod] = useState<Period>("6m");
  const [displayMonth, setDisplayMonth] = useState(monthKey(new Date()));
  const [showAll, setShowAll] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema) as never,
    defaultValues: { source: "Salary", amount: undefined, date: todayISO(), notes: "" },
  });

  const now = new Date();
  const currentMonth = monthKey(now);
  const periodMonths = period === "6m" ? 6 : period === "12m" ? 12 : now.getMonth() + 1;
  const firstMonth = period === "year"
    ? new Date(now.getFullYear(), 0, 1)
    : new Date(now.getFullYear(), now.getMonth() - periodMonths + 1, 1);
  const firstMonthYear = firstMonth.getFullYear();
  const firstMonthIndex = firstMonth.getMonth();
  const firstMonthKey = monthStartKey(firstMonth);
  const previousPeriodStartKey = monthStartKey(
    new Date(firstMonth.getFullYear(), firstMonth.getMonth() - periodMonths, 1)
  );
  const previousMonthKey = monthStartKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));

  const months = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of income) {
      const key = item.date.slice(0, 7);
      totals.set(key, (totals.get(key) ?? 0) + item.amount);
    }

    return Array.from({ length: periodMonths }, (_, index) => {
      const date = new Date(firstMonthYear, firstMonthIndex + index, 1);
      const key = monthStartKey(date);
      return {
        key,
        label: date.toLocaleDateString("en-US", { month: "short" }),
        total: totals.get(key) ?? 0,
      };
    });
  }, [firstMonthIndex, firstMonthYear, income, periodMonths]);

  const selectedIncome = useMemo(
    () =>
      income.filter((item) => item.date.slice(0, 7) >= firstMonthKey && item.date.slice(0, 7) <= currentMonth),
    [currentMonth, firstMonthKey, income]
  );
  const periodTotal = useMemo(
    () => selectedIncome.reduce((sum, item) => sum + item.amount, 0),
    [selectedIncome]
  );
  const previousPeriodTotal = useMemo(
    () =>
      income
        .filter(
          (item) =>
            item.date.slice(0, 7) >= previousPeriodStartKey &&
            item.date.slice(0, 7) < firstMonthKey
        )
        .reduce((sum, item) => sum + item.amount, 0),
    [firstMonthKey, income, previousPeriodStartKey]
  );
  const monthIncome = useMemo(
    () => income.filter((item) => item.date.slice(0, 7) === currentMonth).reduce((sum, item) => sum + item.amount, 0),
    [currentMonth, income]
  );
  const lastMonthIncome = useMemo(() => {
    return income
      .filter((item) => item.date.slice(0, 7) === previousMonthKey)
      .reduce((sum, item) => sum + item.amount, 0);
  }, [income, previousMonthKey]);
  const totalIncome = useMemo(() => income.reduce((sum, item) => sum + item.amount, 0), [income]);
  const totalExpenses = useMemo(() => expenses.reduce((sum, item) => sum + item.amount, 0), [expenses]);
  const netBalance = totalIncome - totalExpenses;
  const peakMonth = months.reduce((peak, item) => item.total > peak.total ? item : peak, months[0]);

  const bySource = useMemo(() => {
    const totals = new Map<IncomeSource, number>();
    selectedIncome.forEach((item) => totals.set(item.source, (totals.get(item.source) ?? 0) + item.amount));
    return Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  }, [selectedIncome]);

  const monthOptions = useMemo(() => {
    const keys = new Set(income.map((item) => item.date.slice(0, 7)));
    keys.add(currentMonth);
    return Array.from(keys).sort().reverse();
  }, [currentMonth, income]);

  const dailyTotals = useMemo(() => {
    const totals = new Map<number, number>();
    income.forEach((item) => {
      if (item.date.startsWith(displayMonth)) {
        const day = Number(item.date.slice(8, 10));
        totals.set(day, (totals.get(day) ?? 0) + item.amount);
      }
    });
    return totals;
  }, [displayMonth, income]);

  const calendarDays = useMemo(() => {
    const [year, month] = displayMonth.split("-").map(Number);
    const leadingDays = (new Date(year, month - 1, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month, 0).getDate();
    return [
      ...Array.from({ length: leadingDays }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];
  }, [displayMonth]);

  const sorted = useMemo(
    () => [...selectedIncome].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [selectedIncome]
  );
  const visibleIncome = showAll ? sorted : sorted.slice(0, 6);
  const change = previousPeriodTotal > 0
    ? ((periodTotal - previousPeriodTotal) / previousPeriodTotal) * 100
    : null;
  const currentMonthChange = lastMonthIncome > 0
    ? ((monthIncome - lastMonthIncome) / lastMonthIncome) * 100
    : null;
  const maxMonthTotal = Math.max(...months.map((item) => item.total), 1);
  const maxDailyTotal = Math.max(...Array.from(dailyTotals.values()), 0);
  const selectedMonthTotal = Array.from(dailyTotals.values()).reduce((sum, amount) => sum + amount, 0);

  const openAdd = () => {
    setEditing(null);
    reset({ source: "Salary", amount: undefined, date: todayISO(), notes: "" });
    setOpen(true);
  };

  const openEdit = (item: Income) => {
    setEditing(item);
    reset({ source: item.source, amount: item.amount, date: item.date, notes: item.notes ?? "" });
    setOpen(true);
  };

  const onSubmit = (values: Values) => {
    if (editing) {
      updateIncome(editing.id, values);
      toast({ title: "Income updated", type: "success" });
    } else {
      addIncome(values);
      toast({
        title: "Income added",
        description: `${values.source} · ${formatMoney(values.amount, settings.currency)}`,
        type: "success",
      });
    }
    setOpen(false);
  };

  const source = useWatch({ control, name: "source" });
  const currencySymbol = CURRENCY_SYMBOLS[settings.currency];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-600">Your money, coming in</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Income</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">A clearer picture of every earning stream.</p>
        </div>
        <Button variant="gradient" onClick={openAdd}>
          <Plus className="h-4 w-4" /> Add income
        </Button>
      </div>

      <section className="grid gap-4 lg:grid-cols-[1.4fr_0.9fr]">
        <Card className="relative overflow-hidden border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-[var(--card)] to-teal-500/10 p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="relative flex h-full flex-col justify-between gap-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-[var(--muted-foreground)]">{periodLabels[period]}</p>
                <p className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                  {formatMoney(periodTotal, settings.currency)}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {change !== null ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                        change >= 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/15 text-rose-600"
                      )}
                    >
                      {change >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                      {Math.abs(change).toFixed(1)}%
                    </span>
                  ) : periodTotal > 0 ? (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Income recorded
                    </span>
                  ) : null}
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {previousPeriodTotal > 0 ? "compared with the previous period" : "from your recorded income"}
                  </span>
                </div>
              </div>
              <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 sm:flex">
                <Wallet className="h-6 w-6" />
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-emerald-500/15 pt-4">
              <div>
                <p className="text-xs text-[var(--muted-foreground)]">Income entries</p>
                <p className="mt-1 text-lg font-semibold">{selectedIncome.length}</p>
              </div>
              <div>
                <p className="text-xs text-[var(--muted-foreground)]">Top source</p>
                <p className="mt-1 truncate text-lg font-semibold">{bySource[0]?.[0] ?? "Not yet recorded"}</p>
              </div>
            </div>
          </div>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Card className="flex items-center gap-4 p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-[var(--muted-foreground)]">This month</p>
              <p className="mt-1 truncate text-xl font-bold tracking-tight">{formatMoney(monthIncome, settings.currency)}</p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                {currentMonthChange === null
                  ? lastMonthIncome > 0 ? "No income last month" : "Your current month total"
                  : `${currentMonthChange >= 0 ? "+" : ""}${currentMonthChange.toFixed(1)}% vs last month`}
              </p>
            </div>
          </Card>
          <Card className="flex items-center gap-4 p-5">
            <span className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
              netBalance >= 0 ? "bg-violet-500/12 text-violet-600" : "bg-rose-500/12 text-rose-600"
            )}>
              <PiggyBank className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-[var(--muted-foreground)]">All-time net balance</p>
              <p className={cn("mt-1 truncate text-xl font-bold tracking-tight", netBalance >= 0 ? "text-emerald-600" : "text-rose-600")}>
                {formatMoney(netBalance, settings.currency)}
              </p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">Income minus expenses</p>
            </div>
          </Card>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Income trend</h2>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">Monthly earnings at a glance</p>
            </div>
            <Select value={period} onValueChange={(value) => setPeriod(value as Period)}>
              <SelectItem value="6m">Last 6 months</SelectItem>
              <SelectItem value="12m">Last 12 months</SelectItem>
              <SelectItem value="year">This year</SelectItem>
            </Select>
          </div>
          <div className="relative">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-7" aria-hidden="true">
              {[0, 1, 2, 3].map((line) => (
                <div key={line} className="border-t border-dashed border-[var(--border)]" />
              ))}
            </div>
            <div className="relative grid h-52 grid-cols-6 items-end gap-1 px-1 sm:grid-cols-12 sm:gap-2">
              {months.map((item, index) => {
                const isPeak = item.total > 0 && item.total === peakMonth.total;
                const isCurrent = item.key === currentMonth;
                const height = item.total === 0 ? 2 : Math.max(8, (item.total / maxMonthTotal) * 100);
                return (
                  <div key={item.key} className="flex h-full flex-col items-center justify-end">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${height}%` }}
                      transition={{ duration: 0.45, delay: index * 0.025 }}
                      title={`${monthLabel(item.key)}: ${formatMoney(item.total, settings.currency)}`}
                      className={cn(
                        "w-full max-w-9 rounded-t-lg transition-colors",
                        isPeak || isCurrent
                          ? "bg-gradient-to-t from-emerald-600 to-teal-400"
                          : item.total > 0
                            ? "bg-emerald-500/30 hover:bg-emerald-500/60"
                            : "bg-[var(--muted)]"
                      )}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-2 grid grid-cols-6 gap-1 sm:grid-cols-12 sm:gap-2">
              {months.map((item) => (
                <span key={item.key} className="truncate text-center text-[10px] text-[var(--muted-foreground)] sm:text-xs">
                  {item.label}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
            <span className="flex items-center gap-2 text-[var(--muted-foreground)]">
              <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-t from-emerald-600 to-teal-400" />
              {peakMonth?.total ? `Peak month · ${monthLabel(peakMonth.key)}` : "No income recorded in this period"}
            </span>
            <span className="font-medium">{formatMoney(periodTotal, settings.currency)} total</span>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div>
            <h2 className="text-base font-semibold">Income sources</h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">Where your money comes from</p>
          </div>
          {bySource.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--muted-foreground)]">
              Add income to see your sources here.
            </p>
          ) : (
            <>
              <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-[var(--muted)]">
                {bySource.map(([name, amount], index) => (
                  <motion.span
                    key={name}
                    initial={{ width: 0 }}
                    animate={{ width: `${(amount / periodTotal) * 100}%` }}
                    transition={{ duration: 0.55, delay: index * 0.04 }}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    style={{ backgroundColor: sourceColors[index % sourceColors.length] }}
                    title={`${name}: ${formatMoney(amount, settings.currency)}`}
                  />
                ))}
              </div>
              <div className="mt-5 space-y-4">
                {bySource.map(([name, amount], index) => {
                  const Icon = sourceIcons[name];
                  const percentage = periodTotal > 0 ? (amount / periodTotal) * 100 : 0;
                  return (
                    <div key={name} className="flex items-center gap-3">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${sourceColors[index % sourceColors.length]}18`, color: sourceColors[index % sourceColors.length] }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-medium">{name}</span>
                          <span className="shrink-0 text-xs tabular-nums text-[var(--muted-foreground)]">{percentage.toFixed(0)}%</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{formatMoney(amount, settings.currency)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      </section>

      <Card className="overflow-hidden p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Daily performance</h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">Your income activity throughout the month</p>
          </div>
          <Select value={displayMonth} onValueChange={setDisplayMonth}>
            {monthOptions.map((month) => (
              <SelectItem key={month} value={month}>{monthLabel(month)}</SelectItem>
            ))}
          </Select>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <p className="text-3xl font-bold tracking-tight">{formatMoney(selectedMonthTotal, settings.currency)}</p>
            <span className="rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {Array.from(dailyTotals.values()).filter((amount) => amount > 0).length} earning days
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[var(--muted-foreground)]" aria-label="Income intensity: low to high">
            <span>Less</span>
            {["#d1fae5", "#86efac", "#fde047", "#fb923c", "#f43f5e", "#8b5cf6"].map((color) => (
              <span key={color} className="h-3 w-3 rounded-sm" style={{ backgroundColor: color }} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-1.5 sm:gap-2">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <span key={day} className="pb-1 text-center text-[10px] font-medium text-[var(--muted-foreground)] sm:text-xs">{day}</span>
          ))}
          {calendarDays.map((day, index) => {
            if (day === null) return <span key={`empty-${index}`} aria-hidden="true" />;
            const amount = dailyTotals.get(day) ?? 0;
            const intensity = maxDailyTotal > 0 && amount > 0
              ? Math.min(5, Math.max(0, Math.ceil((amount / maxDailyTotal) * 6) - 1))
              : -1;
            const fills = ["#d1fae5", "#86efac", "#fde047", "#fb923c", "#f43f5e", "#8b5cf6"];
            const darkText = intensity >= 0 && intensity <= 2;
            return (
              <motion.div
                key={`${displayMonth}-${day}`}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: Math.min(index * 0.008, 0.2) }}
                title={`${monthLabel(displayMonth, { month: "long" })} ${day}: ${formatMoney(amount, settings.currency)}`}
                aria-label={`${monthLabel(displayMonth, { month: "long" })} ${day}: ${formatMoney(amount, settings.currency)}`}
                className={cn(
                  "flex aspect-square min-h-9 flex-col items-center justify-center rounded-lg sm:min-h-11 sm:rounded-xl",
                  intensity < 0 && "bg-[var(--muted)] text-[var(--muted-foreground)]",
                  intensity >= 0 && (darkText ? "text-slate-800" : "text-white")
                )}
                style={intensity >= 0 ? { backgroundColor: fills[intensity] } : undefined}
              >
                <span className="text-xs font-semibold sm:text-sm">{String(day).padStart(2, "0")}</span>
                {amount > 0 && (
                  <span className="mt-0.5 hidden max-w-full truncate px-0.5 text-[9px] font-medium opacity-80 sm:block">
                    {formatMoney(amount, settings.currency)}
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>
      </Card>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Recent income</h2>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              {sorted.length} {sorted.length === 1 ? "entry" : "entries"} · {periodLabels[period].toLowerCase()}
            </p>
          </div>
          {sorted.length > 6 && (
            <Button variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show less" : "See all"}
            </Button>
          )}
        </div>
        {sorted.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No income in this period"
            description="Add your salary, freelance earnings, or another income source."
            action={<Button size="sm" onClick={openAdd}><Plus className="h-4 w-4" /> Add income</Button>}
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="divide-y divide-[var(--border)]">
              {visibleIncome.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--muted)] sm:px-5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                    <TrendingUp className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.source}</p>
                    <p className="truncate text-xs text-[var(--muted-foreground)]">
                      {formatDate(item.date)}{item.notes ? ` · ${item.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                    <button
                      onClick={() => openEdit(item)}
                      className="cursor-pointer rounded-lg p-2 text-[var(--muted-foreground)] transition-all hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]"
                      title="Edit"
                      aria-label={`Edit ${item.source}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => {
                        deleteIncome(item.id);
                        toast({ title: "Income deleted", description: item.source, type: "info" });
                      }}
                      className="cursor-pointer rounded-lg p-2 text-[var(--muted-foreground)] transition-all hover:bg-rose-500/10 hover:text-rose-500"
                      title="Delete"
                      aria-label={`Delete ${item.source}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums text-emerald-600">
                    +{formatMoney(item.amount, settings.currency)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </section>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit income" : "Add income"}
        description="Record money coming in."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="income-form" variant="gradient">
              {editing ? "Save changes" : "Add income"}
            </Button>
          </>
        }
      >
        <form id="income-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Source">
            <Select value={source} onValueChange={(value) => setValue("source", value as IncomeSource)}>
              {INCOME_SOURCES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                  {currencySymbol}
                </span>
                <Input {...register("amount")} type="number" step="0.01" min="0" placeholder="0.00" className="pl-8" />
              </div>
              {errors.amount && <p className="text-xs text-rose-500">{errors.amount.message}</p>}
            </Field>
            <Field label="Date">
              <Input {...register("date")} type="date" />
            </Field>
          </div>
          <Field label="Notes" hint="Optional">
            <Input {...register("notes")} placeholder="e.g. March salary" />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
