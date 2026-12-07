"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import {
  Building2,
  CreditCard,
  Wallet,
  Utensils,
  Car,
  ShoppingCart,
  Receipt,
  HeartPulse,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Plus,
  ArrowRight,
  Smartphone,
  PieChart as PieChartIcon,
  Home,
  ShoppingBag,
  Zap,
  X,
} from "lucide-react";
import type { TooltipPayloadEntry, TooltipValueType } from "recharts";
import { useStore, useExpenseTotals } from "@/lib/store";
import { ExpenseForm } from "@/components/dashboard/expense-form";
import { COMPARISON_PALETTE, formatMonthLabel, formatMonthOnly } from "@/components/dashboard/month-comparison-studio";
import { CategoryIcon } from "@/components/category-icon";
import { PaymentBadge } from "@/components/dashboard/payment-badge";
import { Button } from "@/components/ui/button";
import { formatMoney, formatCompact, formatDate, monthKey, todayISO, toISODate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CATEGORY_COLORS, type Category } from "@/types";

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "0.75rem",
  fontSize: "12px",
  color: "#0f172a",
  boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)",
  padding: "8px 12px",
};

// 8 core categories with distinct brand colors, pastel backgrounds, and icons
const DISPLAY_CATEGORIES = [
  {
    category: "House Rent" as Category,
    label: "House Rent",
    icon: Home,
    color: "#0284c7",
    trackColor: "#e0f2fe",
    bgColor: "bg-sky-50",
    textColor: "text-sky-600",
    border: "border-sky-200",
  },
  {
    category: "Fixed Bazar" as Category,
    label: "Fixed Bazar",
    icon: ShoppingBag,
    color: "#16a34a",
    trackColor: "#dcfce7",
    bgColor: "bg-emerald-50",
    textColor: "text-emerald-600",
    border: "border-emerald-200",
  },
  {
    category: "Utilities Bill" as Category,
    label: "Utilities",
    icon: Zap,
    color: "#f59e0b",
    trackColor: "#fef3c7",
    bgColor: "bg-amber-50",
    textColor: "text-amber-600",
    border: "border-amber-200",
  },
  {
    category: "Food" as Category,
    label: "Food",
    icon: Utensils,
    color: "#ea580c",
    trackColor: "#ffedd5",
    bgColor: "bg-orange-50",
    textColor: "text-orange-600",
    border: "border-orange-200",
  },
  {
    category: "Transport" as Category,
    label: "Transport",
    icon: Car,
    color: "#3b82f6",
    trackColor: "#dbeafe",
    bgColor: "bg-blue-50",
    textColor: "text-blue-600",
    border: "border-blue-200",
  },
  {
    category: "Shopping" as Category,
    label: "Shopping",
    icon: ShoppingCart,
    color: "#ec4899",
    trackColor: "#fce7f3",
    bgColor: "bg-pink-50",
    textColor: "text-pink-600",
    border: "border-pink-200",
  },
  {
    category: "Bills" as Category,
    label: "Bills & Subs",
    icon: Receipt,
    color: "#8b5cf6",
    trackColor: "#ede9fe",
    bgColor: "bg-purple-50",
    textColor: "text-purple-600",
    border: "border-purple-200",
  },
  {
    category: "Medical" as Category,
    label: "Medical",
    icon: HeartPulse,
    color: "#ef4444",
    trackColor: "#fee2e2",
    bgColor: "bg-rose-50",
    textColor: "text-rose-600",
    border: "border-rose-200",
  },
];

export function FinancialOverview() {
  const { expenses, budgets, settings, syncError, retrySync } = useStore();
  const totals = useExpenseTotals();
  const [expenseFormOpen, setExpenseFormOpen] = useState(false);

  const curMonthKey = monthKey(new Date());
  const now = useMemo(() => new Date(), []);
  const currentDay = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const defaultPrevKey = useMemo(
    () => monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    [now]
  );
  const [overviewCompareMonths, setOverviewCompareMonths] = useState<string[]>(() => [
    defaultPrevKey,
  ]);
  const [overviewAddMonth, setOverviewAddMonth] = useState("");

  // 1. Spending Pulse & Payment Channel breakdown (no income exposed on Overview)
  const { todaySpend, weekSpend, paymentChannels } = useMemo(() => {
    const today = todayISO();
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    const weekStartIso = toISODate(weekStart);

    const byChannel: Record<"Cash" | "Credit Card" | "Bank" | "Digital", number> = {
      Cash: 0,
      "Credit Card": 0,
      Bank: 0,
      Digital: 0,
    };

    let todayTotal = 0;
    let weekTotal = 0;

    expenses.forEach((e) => {
      if (e.date === today) todayTotal += e.amount;
      if (e.date >= weekStartIso && e.date <= today) weekTotal += e.amount;

      if (e.paymentMethod === "Cash") {
        byChannel.Cash += e.amount;
      } else if (e.paymentMethod === "Credit Card") {
        byChannel["Credit Card"] += e.amount;
      } else if (e.paymentMethod === "Bank" || e.paymentMethod === "Debit Card") {
        byChannel.Bank += e.amount;
      } else {
        byChannel.Digital += e.amount;
      }
    });

    const total = Math.max(1, totals.totalExpenses);
    const channels = [
      {
        id: "cash",
        name: "Cash",
        spent: byChannel.Cash,
        pct: totals.totalExpenses > 0 ? (byChannel.Cash / total) * 100 : 0,
        iconBg: "bg-emerald-600 text-white",
        barColor: "bg-emerald-500",
        icon: Wallet,
      },
      {
        id: "card",
        name: "Credit Card",
        spent: byChannel["Credit Card"],
        pct: totals.totalExpenses > 0 ? (byChannel["Credit Card"] / total) * 100 : 0,
        iconBg: "bg-purple-600 text-white",
        barColor: "bg-purple-500",
        icon: CreditCard,
      },
      {
        id: "bank",
        name: "Bank & Debit",
        spent: byChannel.Bank,
        pct: totals.totalExpenses > 0 ? (byChannel.Bank / total) * 100 : 0,
        iconBg: "bg-indigo-600 text-white",
        barColor: "bg-indigo-500",
        icon: Building2,
      },
      {
        id: "digital",
        name: "Digital Wallet",
        spent: byChannel.Digital,
        pct: totals.totalExpenses > 0 ? (byChannel.Digital / total) * 100 : 0,
        iconBg: "bg-sky-600 text-white",
        barColor: "bg-sky-500",
        icon: Smartphone,
      },
    ].sort((a, b) => b.spent - a.spent);

    return {
      todaySpend: todayTotal,
      weekSpend: weekTotal,
      paymentChannels: channels,
    };
  }, [expenses, now, totals.totalExpenses]);

  // 2. Multi-Month Cumulative Expenses calculation from real data (Current month vs selected previous months)
  const availablePastMonths = useMemo(() => {
    const keys = new Set<string>();
    for (let i = 1; i <= 11; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.add(monthKey(d));
    }
    expenses.forEach((e) => {
      const k = monthKey(e.date);
      if (k < curMonthKey) keys.add(k);
    });
    return Array.from(keys).sort().reverse();
  }, [expenses, now, curMonthKey]);

  const unselectedOverviewMonths = useMemo(
    () => availablePastMonths.filter((k) => !overviewCompareMonths.includes(k)),
    [availablePastMonths, overviewCompareMonths]
  );

  const { cumulativeData, monthlyExpensesTotal, comparedSeriesMeta } = useMemo(() => {
    const curMonthExpenses = expenses.filter((e) => monthKey(e.date) === curMonthKey);
    const curDaily = Array(31).fill(0) as number[];
    curMonthExpenses.forEach((e) => {
      const d = Number(e.date.slice(8, 10));
      if (d >= 1 && d <= 31) curDaily[d - 1] += e.amount;
    });
    const curCum = Array(31).fill(0) as number[];
    let curRun = 0;
    for (let i = 0; i < 31; i++) {
      curRun += curDaily[i];
      curCum[i] = curRun;
    }
    const curMtdTotal = curCum[Math.min(31, currentDay) - 1] ?? 0;

    const compMeta = overviewCompareMonths.map((mKey, idx) => {
      const palette = COMPARISON_PALETTE[(idx + 1) % COMPARISON_PALETTE.length];
      const [y, m] = mKey.split("-").map(Number);
      const mDays = y && m ? new Date(y, m, 0).getDate() : 30;
      const mExp = expenses.filter((e) => monthKey(e.date) === mKey);
      const daily = Array(31).fill(0) as number[];
      mExp.forEach((e) => {
        const d = Number(e.date.slice(8, 10));
        if (d >= 1 && d <= 31) daily[d - 1] += e.amount;
      });
      const cum = Array(31).fill(0) as number[];
      let run = 0;
      for (let i = 0; i < 31; i++) {
        run += daily[i];
        cum[i] = run;
      }
      const cutoff = Math.min(currentDay, mDays);
      const mtdVal = cum[cutoff - 1] ?? 0;
      const baseline = mtdVal > 0 ? mtdVal : run;
      const growthPct =
        baseline === 0
          ? curMtdTotal > 0
            ? 100
            : 0
          : ((curMtdTotal - baseline) / baseline) * 100;
      const periodNote =
        mtdVal > 0
          ? `${formatMonthOnly(mKey)} (1–${cutoff})`
          : formatMonthOnly(mKey);

      return {
        monthKey: mKey,
        label: formatMonthLabel(mKey, "short"),
        shortMonth: formatMonthOnly(mKey),
        color: palette.stroke,
        dash: palette.dash || "5 4",
        total: run,
        mtdVal,
        cum,
        growthPct,
        hasBaseline: baseline > 0,
        periodNote,
      };
    });

    const rows = Array.from({ length: 31 }, (_, i) => {
      const row: Record<string, string | number | null> = {
        day: `${i + 1}`,
        dayNum: i + 1,
        currentMonth: i + 1 <= currentDay ? curCum[i] : null,
      };
      compMeta.forEach((cm) => {
        row[`m_${cm.monthKey}`] = cm.cum[i];
      });
      return row;
    });

    return {
      cumulativeData: rows,
      monthlyExpensesTotal: curMtdTotal,
      comparedSeriesMeta: compMeta,
    };
  }, [expenses, curMonthKey, currentDay, overviewCompareMonths]);

  // 3. Category Donut Group
  const donutData = useMemo(() => {
    const curMonthExpenses = expenses.filter((e) => monthKey(e.date) === curMonthKey);
    const total = curMonthExpenses.reduce((s, e) => s + e.amount, 0);

    if (total === 0) return [];

    const map = new Map<Category, number>();
    curMonthExpenses.forEach((e) => {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    });

    return Array.from(map.entries())
      .map(([category, value]) => ({
        name: category,
        value,
        percent: ((value / total) * 100).toFixed(1) + "%",
        color: CATEGORY_COLORS[category] || "#94a3b8",
      }))
      .sort((a, b) => b.value - a.value);
  }, [expenses, curMonthKey]);

  // 4. Monthly Budget vs Spent Chart (every day of the month for exact target & MTD totals)
  const budgetProgressData = useMemo(() => {
    const totalBudget = totals.totalBudget;
    const curMonthExpenses = expenses.filter((e) => monthKey(e.date) === curMonthKey);

    let running = 0;
    const points: { day: string; spent: number | null; target: number }[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dayStr = String(day).padStart(2, "0");
      const daySpent = curMonthExpenses
        .filter((e) => e.date.endsWith(`-${dayStr}`))
        .reduce((s, e) => s + e.amount, 0);
      running += daySpent;

      const target = totalBudget > 0 ? (totalBudget / daysInMonth) * day : 0;

      points.push({
        day: `${day}`,
        spent: day <= currentDay ? running : null,
        target: Math.round(target),
      });
    }

    return points;
  }, [totals.totalBudget, expenses, curMonthKey, currentDay, daysInMonth]);

  // 5. 8 Budget Category Gauges (prioritize categories with a budget or spending this month)
  const budgetRings = useMemo(() => {
    const curMonthExpenses = expenses.filter((e) => monthKey(e.date) === curMonthKey);
    const monthBudgets = budgets.filter((b) => b.month === curMonthKey);

    const spentMap = new Map<Category, number>();
    curMonthExpenses.forEach((e) => {
      spentMap.set(e.category, (spentMap.get(e.category) ?? 0) + e.amount);
    });

    const activeCategories: Category[] = [];
    monthBudgets.forEach((b) => {
      if (!activeCategories.includes(b.category)) activeCategories.push(b.category);
    });
    Array.from(spentMap.entries())
      .sort((a, b) => b[1] - a[1])
      .forEach(([cat]) => {
        if (!activeCategories.includes(cat)) activeCategories.push(cat);
      });
    DISPLAY_CATEGORIES.forEach((d) => {
      if (activeCategories.length < 8 && !activeCategories.includes(d.category)) {
        activeCategories.push(d.category);
      }
    });

    const selected = activeCategories.slice(0, 8);
    const displayByCategory = new Map(DISPLAY_CATEGORIES.map((d) => [d.category, d]));

    return selected.map((category) => {
      const preset = displayByCategory.get(category);
      const color = preset?.color ?? CATEGORY_COLORS[category] ?? "#64748b";
      const label = preset?.label ?? category;
      const budgetObj = monthBudgets.find((b) => b.category === category);
      const spent = spentMap.get(category) ?? 0;

      const limit = budgetObj?.limit ?? 0;
      const isOver = limit > 0 && spent > limit;
      const hasBudget = limit > 0;

      const pct = hasBudget
        ? Math.min(100, Math.round((spent / limit) * 100))
        : spent > 0
        ? 100
        : 0;

      let status = "no limit";
      if (hasBudget) {
        status = isOver
          ? `over ${formatCompact(limit, settings.currency)}`
          : `of ${formatCompact(limit, settings.currency)}`;
      } else if (spent > 0) {
        status = "spent";
      }

      return {
        id: category,
        category,
        name: label,
        spent,
        limit,
        status,
        pct,
        icon: preset?.icon,
        isOver,
        hasBudget,
        color,
        trackColor: preset?.trackColor ?? "#f1f5f9",
        bgColor: preset?.bgColor ?? "bg-slate-50",
        textColor: preset?.textColor ?? "text-slate-600",
        border: preset?.border ?? "border-slate-200",
      };
    });
  }, [expenses, budgets, curMonthKey, settings.currency]);

  // 6. Recent Transactions
  const recentTransactions = useMemo(() => {
    return [...expenses]
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);
  }, [expenses]);

  // 7. Spending Rhythm (Weekday bars for current month) & 30-Day Activity Heatmap
  const { weekdayRhythm, heatmapDays } = useMemo(() => {
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const sums = Array(7).fill(0) as number[];
    expenses
      .filter((e) => monthKey(e.date) === curMonthKey)
      .forEach((e) => {
        const dow = new Date(e.date + "T00:00:00").getDay();
        sums[dow] += e.amount;
      });
    const rhythm = weekdays.map((day, i) => ({ day, total: sums[i] }));

    const map = new Map<string, { total: number; count: number }>();
    expenses.forEach((e) => {
      const prev = map.get(e.date) ?? { total: 0, count: 0 };
      map.set(e.date, { total: prev.total + e.amount, count: prev.count + 1 });
    });

    const days: { date: string; label: string; total: number; count: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const iso = toISODate(d);
      const entry = map.get(iso) ?? { total: 0, count: 0 };
      days.push({
        date: iso,
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        total: entry.total,
        count: entry.count,
      });
    }
    const maxDay = Math.max(1, ...days.map((d) => d.total));
    const heatmap = days.map((d) => {
      const ratio = d.total / maxDay;
      const level =
        d.total === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.55 ? 2 : ratio < 0.8 ? 3 : 4;
      return { ...d, level };
    });

    return { weekdayRhythm: rhythm, heatmapDays: heatmap };
  }, [expenses, curMonthKey, now]);

  const remainingBudget = Math.max(0, totals.remainingBudget);
  const diffBudget = Math.abs(totals.totalBudget - totals.monthlyExpenses);
  const isUnderBudget = totals.totalBudget >= totals.monthlyExpenses;

  return (
    <div className="w-full space-y-4 pb-8 text-slate-800 antialiased">
      {syncError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <span>Data sync issue: {syncError}</span>
          <button
            type="button"
            onClick={retrySync}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}
      {/* Top action bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Overview</h2>
          <p className="text-xs text-slate-500">Real-time financial tracking & insights</p>
        </div>
        <Button
          onClick={() => setExpenseFormOpen(true)}
          className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
        >
          <Plus className="h-4 w-4" /> Add Expense
        </Button>
      </div>

      {/* Grid: 3 columns on desktop, natural row height */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* ================= CARD 1: Spending Pulse & Payment Channels ================= */}
        <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Total Spending</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {expenses.length} expenses
              </span>
            </div>

            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-slate-900">
                {formatMoney(totals.totalExpenses, settings.currency)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                Today: <strong className="text-slate-900">{formatMoney(todaySpend, settings.currency)}</strong>
              </span>
              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                This week: <strong className="text-slate-900">{formatMoney(weekSpend, settings.currency)}</strong>
              </span>
            </div>
          </div>

          <div className="my-3.5 border-t border-slate-100" />

          {/* Payment channels breakdown */}
          <div className="space-y-3">
            {paymentChannels.map((ch) => {
              const Icon = ch.icon;
              return (
                <div key={ch.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md shadow-xs ${ch.iconBg}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <span className="font-medium text-slate-700">{ch.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <span className="text-[10px] text-slate-400">{ch.pct.toFixed(0)}%</span>
                      <span
                        className={`font-semibold ${
                          ch.spent === 0 ? "text-slate-400" : "text-slate-900"
                        }`}
                      >
                        {formatMoney(ch.spent, settings.currency)}
                      </span>
                    </div>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${ch.barColor}`}
                      style={{ width: `${ch.pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ================= CARD 2: Monthly Cumulative Expenses ================= */}
        <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-500">Monthly Cumulative Expenses</span>
              <Link
                href="/dashboard/analytics#month-comparison"
                className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:text-emerald-700 transition"
              >
                <span>COMPARE</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                {formatMoney(monthlyExpensesTotal, settings.currency)}
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                {formatMonthOnly(curMonthKey)} (1–{currentDay})
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {comparedSeriesMeta.map((cm) => (
                <span
                  key={cm.monthKey}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                    !cm.hasBaseline
                      ? "border-slate-200 bg-slate-50 text-slate-500"
                      : cm.growthPct <= 0
                      ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-700"
                      : "border-rose-200/80 bg-rose-50/70 text-rose-700"
                  )}
                >
                  {cm.hasBaseline ? (
                    <>
                      {cm.growthPct <= 0 ? (
                        <TrendingDown className="h-3 w-3 shrink-0 text-emerald-600" />
                      ) : (
                        <TrendingUp className="h-3 w-3 shrink-0 text-rose-600" />
                      )}
                      <span className="tabular-nums">
                        {cm.growthPct > 0 ? "+" : ""}
                        {cm.growthPct.toFixed(1)}%
                      </span>
                      <span className="font-normal opacity-80">vs {cm.periodNote}</span>
                    </>
                  ) : (
                    <span className="font-normal">vs {cm.shortMonth}: no spend</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Multi-Month Cumulative Chart */}
          <div className="mt-3 h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={cumulativeData}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="overviewCumFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="day"
                  stroke="#94a3b8"
                  fontSize={9}
                  tickLine={false}
                  axisLine={false}
                  ticks={["1", "4", "7", "10", "13", "16", "19", "22", "25", "28", "31"]}
                />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={9}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => (v === 0 ? "0" : formatCompact(v, settings.currency))}
                />
                <Tooltip
                  content={({ active, label }) => {
                    if (!active || !label) return null;
                    const dayNum = Number(label);
                    if (!dayNum) return null;
                    const row = cumulativeData[dayNum - 1];
                    const curVal = row?.currentMonth;
                    return (
                      <div className="min-w-[175px] rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] shadow-lg">
                        <div className="mb-1.5 border-b border-slate-100 pb-1 font-bold text-slate-800">
                          Day {dayNum} Cumulative
                        </div>
                        <div className="space-y-1 tabular-nums">
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              {formatMonthLabel(curMonthKey, "short")}
                            </span>
                            <span className="font-bold text-slate-900">
                              {typeof curVal === "number"
                                ? formatMoney(curVal, settings.currency)
                                : "Upcoming"}
                            </span>
                          </div>
                          {comparedSeriesMeta.map((cm) => (
                            <div
                              key={cm.monthKey}
                              className="flex items-center justify-between gap-3"
                            >
                              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: cm.color }}
                                />
                                {cm.label}
                              </span>
                              <span className="font-semibold text-slate-800">
                                {formatMoney(cm.cum[dayNum - 1] ?? 0, settings.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }}
                />
                {comparedSeriesMeta.map((cm) => (
                  <Line
                    key={cm.monthKey}
                    type="monotone"
                    dataKey={`m_${cm.monthKey}`}
                    stroke={cm.color}
                    strokeWidth={1.75}
                    strokeDasharray={cm.dash}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
                <Area
                  type="monotone"
                  dataKey="currentMonth"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#overviewCumFill)"
                  connectNulls={false}
                  isAnimationActive={false}
                  dot={(dotProps) => {
                    const { cx, cy, payload } = dotProps as {
                      cx?: number;
                      cy?: number;
                      payload?: { dayNum?: number };
                    };
                    if (
                      typeof cx !== "number" ||
                      typeof cy !== "number" ||
                      payload?.dayNum !== currentDay
                    ) {
                      return <g key={`ov-empty-${payload?.dayNum ?? 0}`} />;
                    }
                    return (
                      <g key="ov-endpoint">
                        <circle cx={cx} cy={cy} r={6} fill="#10b981" fillOpacity={0.22} />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={3.5}
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      </g>
                    );
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Interactive Legend + "+ Month" Selector */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50/80 px-2 py-0.5 font-semibold text-emerald-800">
              <span className="h-0.5 w-3 rounded-full bg-emerald-500" />
              {formatMonthOnly(curMonthKey)}
            </span>

            {comparedSeriesMeta.map((cm) => (
              <span
                key={cm.monthKey}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/80 px-2 py-0.5 font-medium text-slate-700"
              >
                <span
                  className="w-3 border-t-2 border-dashed"
                  style={{ borderColor: cm.color }}
                />
                <span>{cm.shortMonth}</span>
                {overviewCompareMonths.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOverviewCompareMonths((prev) =>
                        prev.filter((k) => k !== cm.monthKey)
                      )
                    }
                    className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                    title={`Remove ${cm.label}`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                )}
              </span>
            ))}

            {unselectedOverviewMonths.length > 0 && overviewCompareMonths.length < 3 && (
              <select
                value={overviewAddMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val && !overviewCompareMonths.includes(val)) {
                    setOverviewCompareMonths((prev) => [...prev, val].sort().reverse());
                  }
                  setOverviewAddMonth("");
                }}
                aria-label="Add month to compare"
                className="h-5 rounded-full border border-dashed border-emerald-400 bg-emerald-50/50 px-2 text-[10px] font-bold text-emerald-700 transition hover:bg-emerald-50 focus:outline-none cursor-pointer"
              >
                <option value="">+ Month</option>
                {unselectedOverviewMonths.map((k) => (
                  <option key={k} value={k}>
                    + {formatMonthLabel(k, "short")}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* ================= CARD 3: Expenses by Category ================= */}
        <div className="relative flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="text-xs font-medium text-slate-500">Expenses by Category</div>

          {donutData.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <PieChartIcon className="h-6 w-6" />
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-700">No expenses this month</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Add an expense to view category distribution
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setExpenseFormOpen(true)}
                className="mt-3 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add expense
              </Button>
            </div>
          ) : (
            <div className="mt-2 flex flex-1 flex-col justify-between gap-3">
              <div className="relative h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={2.5}
                      dataKey="value"
                      stroke="none"
                      cornerRadius={4}
                    >
                      {donutData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: TooltipValueType | undefined, name: string | number | undefined, item: TooltipPayloadEntry) => [
                        `${formatMoney(Number(val), settings.currency)} (${item.payload.percent})`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
                {donutData.slice(0, 3).map((item) => (
                  <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-slate-700">{item.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-500">
                      <strong className="font-semibold text-slate-900">{item.percent}</strong>{" "}
                      <span className="text-[11px]">({formatCompact(item.value, settings.currency)})</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ================= CARD 4: Monthly Expenses vs Budget ================= */}
        <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">Monthly Expenses vs Budget</span>
              <Link
                href="/dashboard/budgets"
                className="flex items-center gap-1 font-semibold text-slate-400 hover:text-slate-600 transition"
              >
                <span>BUDGET</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {totals.totalBudget > 0 ? (
              <>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-slate-900">
                    {formatMoney(isUnderBudget ? remainingBudget : diffBudget, settings.currency)}{" "}
                    <span className="text-sm font-medium text-slate-500">
                      {isUnderBudget ? "remaining" : "over budget"}
                    </span>
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isUnderBudget
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-rose-50 text-rose-700 border border-rose-200"
                    }`}
                  >
                    {isUnderBudget ? "On track" : "Over limit"}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {formatMoney(totals.monthlyExpenses, settings.currency)} spent of{" "}
                  {formatMoney(totals.totalBudget, settings.currency)} budgeted
                </div>
              </>
            ) : (
              <>
                <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                  {formatMoney(totals.monthlyExpenses, settings.currency)}{" "}
                  <span className="text-sm font-medium text-slate-500">spent this month</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400">No monthly budget set yet</div>
              </>
            )}
          </div>

          {totals.totalBudget === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-6 text-center mt-4">
              <p className="text-xs font-semibold text-slate-700">Track spending against a target</p>
              <p className="mt-1 text-[11px] text-slate-400">
                Create category budgets to see your daily pace here.
              </p>
              <Link
                href="/dashboard/budgets"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Set budget
              </Link>
            </div>
          ) : (
            <div className="mt-4 h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={budgetProgressData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="day"
                    stroke="#94a3b8"
                    fontSize={9}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={9}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => (v === 0 ? "0" : formatCompact(v, settings.currency))}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: TooltipValueType | undefined, name: string | number | undefined) => [
                      formatMoney(Number(val), settings.currency),
                      name === "spent" ? "Cumulative Spent" : "Budget Target",
                    ]}
                  />
                  <Line
                    type="monotone"
                    dataKey="target"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="spent"
                    stroke={isUnderBudget ? "#10b981" : "#ef4444"}
                    strokeWidth={2.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* ================= CARD 5: Budgets (8 Circular Progress Rings) ================= */}
        <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold tracking-wider text-slate-600">BUDGETS</span>
            <Link
              href="/dashboard/budgets"
              className="flex items-center gap-1 font-semibold text-slate-400 hover:text-slate-600 transition"
            >
              <span>BUDGET</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {/* 4x2 Grid of Circular Category Gauges */}
          <div className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4">
            {budgetRings.map((b) => {
              const Icon = b.icon;
              const radius = 22;
              const circumference = 2 * Math.PI * radius;
              const strokeDashoffset = circumference - (b.pct / 100) * circumference;
              const strokeColor = b.isOver ? "#ef4444" : b.color;

              return (
                <div key={b.id} className="group flex min-w-0 flex-col items-center text-center transition">
                  {/* Gauge SVG with centered icon */}
                  <div className="relative flex h-13 w-13 items-center justify-center">
                    <svg className="h-13 w-13 -rotate-90 transform" viewBox="0 0 54 54">
                      {/* Pastel background track matching category tint */}
                      <circle
                        cx="27"
                        cy="27"
                        r={radius}
                        stroke={b.trackColor}
                        strokeWidth="3.5"
                        fill="transparent"
                      />
                      {/* Vibrant category progress ring */}
                      {b.pct > 0 && (
                        <circle
                          cx="27"
                          cy="27"
                          r={radius}
                          stroke={strokeColor}
                          strokeWidth="3.5"
                          fill="transparent"
                          strokeDasharray={circumference}
                          strokeDashoffset={strokeDashoffset}
                          strokeLinecap="round"
                          className="transition-all duration-700 ease-out"
                        />
                      )}
                    </svg>

                    {/* Centered Icon with matching pastel tint and colored icon */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-full ${b.bgColor} ${b.textColor} shadow-xs border ${b.border} transition group-hover:scale-105`}
                      >
                        {Icon ? (
                          <Icon className="h-3.5 w-3.5" />
                        ) : (
                          <CategoryIcon category={b.category} className="h-3.5 w-3.5" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Spent Amount */}
                  <span
                    className={`mt-1.5 text-xs font-bold tabular-nums ${
                      b.isOver ? "text-rose-600" : "text-slate-800"
                    }`}
                  >
                    {formatCompact(b.spent, settings.currency)}
                  </span>

                  {/* Subtitle / Category Name */}
                  <span className="mt-0.5 w-full truncate text-[10px] font-medium text-slate-500">
                    {b.name}
                  </span>

                  {/* Status label */}
                  <span
                    className={`text-[9px] font-semibold ${
                      b.isOver
                        ? "text-rose-500 font-bold"
                        : b.hasBudget
                        ? "text-emerald-600"
                        : b.spent > 0
                        ? b.textColor
                        : "text-slate-400"
                    }`}
                  >
                    {b.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ================= CARD 6: Recent Transactions ================= */}
        <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
          <div className="flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-slate-800">Transactions</div>
              <div className="text-[10px] text-slate-400">Most recent</div>
            </div>
            <Link
              href="/dashboard/expenses"
              className="flex items-center gap-0.5 text-xs font-medium text-slate-400 hover:text-slate-600 transition"
            >
              <span>All transactions</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* List of recent transactions */}
          {recentTransactions.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Receipt className="h-5 w-5" />
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-700">No transactions yet</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Your recent expenses will appear here
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setExpenseFormOpen(true)}
                className="mt-3 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add expense
              </Button>
            </div>
          ) : (
            <div className="mt-3 flex-1 divide-y divide-slate-100">
              {recentTransactions.map((tx) => {
                const color = CATEGORY_COLORS[tx.category] || "#3b82f6";
                return (
                  <Link
                    key={tx.id}
                    href="/dashboard/expenses"
                    className="group flex items-center justify-between gap-2 rounded-lg px-1.5 py-2.5 transition hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                        style={{ backgroundColor: color }}
                      >
                        <CategoryIcon category={tx.category} className="h-3.5 w-3.5 text-white" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-800 group-hover:text-emerald-700 transition">
                          {tx.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                          <span className="truncate max-w-[90px]">{tx.category}</span>
                          <span>•</span>
                          <span className="shrink-0">{formatDate(tx.date, { month: "short", day: "numeric" })}</span>
                          <PaymentBadge
                            method={tx.paymentMethod}
                            showIcon={false}
                            className="px-1.5 py-0 text-[10px]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 pl-1">
                      <span className="text-xs font-semibold tabular-nums text-slate-700">
                        -{formatMoney(tx.amount, settings.currency)}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-500 transition" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ================= CARD 7: Spending Rhythm & Heatmap ================= */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:shadow-md">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Spending Rhythm & Heatmap</h3>
            <p className="text-xs text-slate-500">
              Which weekdays drive your spending + 30-day daily intensity
            </p>
          </div>
          <Link
            href="/dashboard/analytics"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-600 transition"
          >
            <span>ANALYTICS</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="mt-4 h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weekdayRhythm} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis
                stroke="#94a3b8"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => (v === 0 ? "0" : formatCompact(Number(v), settings.currency))}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: TooltipValueType | undefined) => [
                  formatMoney(Number(val ?? 0), settings.currency),
                  "Total Spent",
                ]}
              />
              <Bar dataKey="total" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="mb-2.5 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Last 30 Days Activity</span>
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <span>Less</span>
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-100" />
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-200" />
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" />
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              <span>More</span>
            </div>
          </div>
          <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-15">
            {heatmapDays.map((d) => (
              <div
                key={d.date}
                title={`${d.label}: ${formatMoney(d.total, settings.currency)} (${d.count} tx)`}
                className={cn(
                  "flex h-7 items-center justify-center rounded-md text-[10px] font-semibold transition-transform hover:scale-105",
                  d.level === 0 && "bg-slate-100 text-slate-400",
                  d.level === 1 && "bg-emerald-100 text-emerald-800",
                  d.level === 2 && "bg-emerald-300 text-emerald-950",
                  d.level === 3 && "bg-amber-300 text-amber-950",
                  d.level === 4 && "bg-rose-500 text-white"
                )}
              >
                {d.date.slice(8)}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Expense Form Modal */}
      <ExpenseForm open={expenseFormOpen} onClose={() => setExpenseFormOpen(false)} />
    </div>
  );
}
