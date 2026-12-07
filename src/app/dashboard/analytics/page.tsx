"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Brain,
  Calendar,
  Flame,
  PiggyBank,
  Plus,
  RefreshCw,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipValueType,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryIcon } from "@/components/category-icon";
import { MonthComparisonStudio } from "@/components/dashboard/month-comparison-studio";
import { PaymentBadge } from "@/components/dashboard/payment-badge";
import { categoryBreakdown, incomeVsExpense } from "@/lib/analytics";
import { formatCompact, formatDate, formatMoney, monthKey, toISODate } from "@/lib/format";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CATEGORY_COLORS, type PaymentMethod } from "@/types";

type Timeframe = "month" | "30d" | "3m" | "6m" | "all";
type VelocityTab = "velocity" | "cashflow" | "daily";

const TIMEFRAME_OPTIONS: { value: Timeframe; label: string }[] = [
  { value: "month", label: "This Month" },
  { value: "30d", label: "30 Days" },
  { value: "3m", label: "3 Months" },
  { value: "6m", label: "6 Months" },
  { value: "all", label: "All Time" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "0.75rem",
  fontSize: "12px",
  color: "#0f172a",
  boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)",
  padding: "8px 12px",
};

export default function AnalyticsPage() {
  const { expenses, income, budgets, settings } = useStore();
  const currency = settings.currency;
  const [timeframe, setTimeframe] = useState<Timeframe>("month");
  const [velocityTab, setVelocityTab] = useState<VelocityTab>("velocity");
  const [insightKey, setInsightKey] = useState(0);

  const now = useMemo(() => new Date(), []);
  const curMonthKey = monthKey(now);

  // Active timeframe date window
  const periodWindow = useMemo(() => {
    const end = toISODate(now);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (timeframe === "month") {
      const start = `${curMonthKey}-01`;
      const prevStartD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      const prevEndD = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        Math.min(now.getDate(), prevMonthLastDay)
      );
      return {
        start,
        end,
        days: Math.max(1, now.getDate()),
        prevStart: toISODate(prevStartD),
        prevEnd: toISODate(prevEndD),
        label: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
        prevLabel: "same period last month",
      };
    }

    if (timeframe === "30d") {
      const startD = new Date(today);
      startD.setDate(startD.getDate() - 29);
      const prevEndD = new Date(startD);
      prevEndD.setDate(prevEndD.getDate() - 1);
      const prevStartD = new Date(prevEndD);
      prevStartD.setDate(prevStartD.getDate() - 29);
      return {
        start: toISODate(startD),
        end,
        days: 30,
        prevStart: toISODate(prevStartD),
        prevEnd: toISODate(prevEndD),
        label: "Last 30 days",
        prevLabel: "prior 30 days",
      };
    }

    if (timeframe === "3m" || timeframe === "6m") {
      const span = timeframe === "3m" ? 3 : 6;
      const startD = new Date(now.getFullYear(), now.getMonth() - (span - 1), 1);
      const prevStartD = new Date(now.getFullYear(), now.getMonth() - (span * 2 - 1), 1);
      const prevEndD = new Date(now.getFullYear(), now.getMonth() - (span - 1), 0);
      const days = Math.max(1, Math.round((today.getTime() - startD.getTime()) / 86_400_000) + 1);
      return {
        start: toISODate(startD),
        end,
        days,
        prevStart: toISODate(prevStartD),
        prevEnd: toISODate(prevEndD),
        label: `Last ${span} months`,
        prevLabel: `prior ${span} months`,
      };
    }

    const dates = [...expenses.map((e) => e.date), ...income.map((i) => i.date)].sort();
    const first = dates[0] ?? end;
    const firstD = new Date(first + "T00:00:00");
    const days = Math.max(1, Math.round((today.getTime() - firstD.getTime()) / 86_400_000) + 1);
    return {
      start: first,
      end,
      days,
      prevStart: "",
      prevEnd: "",
      label: "All time",
      prevLabel: "",
    };
  }, [timeframe, now, curMonthKey, expenses, income]);

  const periodExpenses = useMemo(
    () => expenses.filter((e) => e.date >= periodWindow.start && e.date <= periodWindow.end),
    [expenses, periodWindow]
  );

  const periodIncome = useMemo(
    () => income.filter((i) => i.date >= periodWindow.start && i.date <= periodWindow.end),
    [income, periodWindow]
  );

  const prevExpenses = useMemo(
    () =>
      periodWindow.prevStart
        ? expenses.filter((e) => e.date >= periodWindow.prevStart && e.date <= periodWindow.prevEnd)
        : [],
    [expenses, periodWindow]
  );

  // Executive KPIs
  const kpis = useMemo(() => {
    const totalOutflow = periodExpenses.reduce((s, e) => s + e.amount, 0);
    const totalInflow = periodIncome.reduce((s, i) => s + i.amount, 0);
    const prevOutflow = prevExpenses.reduce((s, e) => s + e.amount, 0);
    const deltaPct =
      !periodWindow.prevStart || prevOutflow === 0
        ? null
        : ((totalOutflow - prevOutflow) / prevOutflow) * 100;

    const avgDaily = totalOutflow / periodWindow.days;
    const daysInCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const projectedMonthEnd = avgDaily * daysInCurrentMonth;

    const netCashflow = totalInflow - totalOutflow;
    const savingsRate = totalInflow > 0 ? (netCashflow / totalInflow) * 100 : null;

    const cats = categoryBreakdown(periodExpenses);
    const topCategory = cats[0] ?? null;
    const topShare = topCategory && totalOutflow > 0 ? (topCategory.total / totalOutflow) * 100 : 0;

    const biggest = periodExpenses.reduce(
      (max, e) => (e.amount > max.amount ? e : max),
      { title: "—", amount: 0 }
    );

    return {
      totalOutflow,
      totalInflow,
      deltaPct,
      avgDaily,
      projectedMonthEnd,
      netCashflow,
      savingsRate,
      topCategory,
      topShare,
      biggest,
      txCount: periodExpenses.length,
    };
  }, [periodExpenses, periodIncome, prevExpenses, periodWindow, now]);

  // Daily velocity series for the selected window (capped to last 45 days for readability in long ranges)
  const velocitySeries = useMemo(() => {
    const startD = new Date(periodWindow.start + "T00:00:00");
    const endD = new Date(periodWindow.end + "T00:00:00");
    const spanDays = Math.max(1, Math.round((endD.getTime() - startD.getTime()) / 86_400_000) + 1);
    const displayDays = Math.min(spanDays, 45);
    const windowStart = new Date(endD);
    windowStart.setDate(windowStart.getDate() - (displayDays - 1));

    const map = new Map<string, number>();
    periodExpenses.forEach((e) => map.set(e.date, (map.get(e.date) ?? 0) + e.amount));

    let running = 0;
    const rows: { label: string; daily: number; cumulative: number }[] = [];
    for (let i = 0; i < displayDays; i++) {
      const d = new Date(windowStart);
      d.setDate(d.getDate() + i);
      const iso = toISODate(d);
      const daily = map.get(iso) ?? 0;
      running += daily;
      rows.push({
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        daily,
        cumulative: running,
      });
    }
    return rows;
  }, [periodExpenses, periodWindow]);

  const cashflowSeries = useMemo(() => {
    const monthsCount = timeframe === "3m" ? 3 : timeframe === "all" ? 12 : 6;
    return incomeVsExpense(income, expenses, monthsCount);
  }, [income, expenses, timeframe]);

  // Category mix
  const categoryMix = useMemo(() => {
    const total = kpis.totalOutflow;
    return categoryBreakdown(periodExpenses).map((c) => ({
      ...c,
      pct: total > 0 ? (c.total / total) * 100 : 0,
      color: CATEGORY_COLORS[c.category] ?? "#64748b",
    }));
  }, [periodExpenses, kpis.totalOutflow]);

  // Weekday rhythm (Sun - Sat)
  const weekdayRhythm = useMemo(() => {
    const sums = Array(7).fill(0) as number[];
    const counts = Array(7).fill(0) as number[];
    periodExpenses.forEach((e) => {
      const dow = new Date(e.date + "T00:00:00").getDay();
      sums[dow] += e.amount;
      counts[dow] += 1;
    });
    return WEEKDAYS.map((day, i) => ({
      day,
      total: sums[i],
      count: counts[i],
    }));
  }, [periodExpenses]);

  // 30-day activity heatmap
  const heatmapDays = useMemo(() => {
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
    return days.map((d) => {
      const ratio = d.total / maxDay;
      const level =
        d.total === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.55 ? 2 : ratio < 0.8 ? 3 : 4;
      return { ...d, level };
    });
  }, [expenses, now]);

  // Payment channel split
  const paymentMix = useMemo(() => {
    const map = new Map<PaymentMethod, { total: number; count: number }>();
    periodExpenses.forEach((e) => {
      const prev = map.get(e.paymentMethod) ?? { total: 0, count: 0 };
      map.set(e.paymentMethod, { total: prev.total + e.amount, count: prev.count + 1 });
    });
    const total = Math.max(1, kpis.totalOutflow);
    return Array.from(map.entries())
      .map(([method, stats]) => ({
        method,
        total: stats.total,
        count: stats.count,
        pct: kpis.totalOutflow > 0 ? (stats.total / total) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [periodExpenses, kpis.totalOutflow]);

  // Active month budgets
  const activeBudgets = useMemo(() => {
    return budgets
      .filter((b) => b.month === curMonthKey)
      .map((b) => {
        const spent = expenses
          .filter((e) => e.category === b.category && monthKey(e.date) === curMonthKey)
          .reduce((s, e) => s + e.amount, 0);
        const pct = (spent / b.limit) * 100;
        return {
          ...b,
          spent,
          pct,
          over: spent > b.limit,
          color: CATEGORY_COLORS[b.category] ?? "#10b981",
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [budgets, expenses, curMonthKey]);

  // Top 5 expenses leaderboard in period
  const topExpenses = useMemo(
    () => [...periodExpenses].sort((a, b) => b.amount - a.amount).slice(0, 5),
    [periodExpenses]
  );

  // Smart Insights
  const insights = useMemo(() => {
    const items: { title: string; desc: string; tone: "info" | "success" | "warning" }[] = [];

    if (kpis.deltaPct !== null) {
      items.push({
        title:
          kpis.deltaPct >= 0
            ? `Spending up ${kpis.deltaPct.toFixed(1)}% vs ${periodWindow.prevLabel}`
            : `Spending down ${Math.abs(kpis.deltaPct).toFixed(1)}% vs ${periodWindow.prevLabel}`,
        desc:
          kpis.deltaPct >= 0
            ? `Your daily pace is ${formatMoney(kpis.avgDaily, currency)}/day. Keep an eye on discretionary categories.`
            : `Nice restraint — your burn rate dropped to ${formatMoney(kpis.avgDaily, currency)}/day during ${periodWindow.label}.`,
        tone: kpis.deltaPct >= 0 ? "warning" : "success",
      });
    }

    if (kpis.topCategory) {
      items.push({
        title: `${kpis.topCategory.category} accounts for ${kpis.topShare.toFixed(0)}% of spend`,
        desc: `${formatMoney(kpis.topCategory.total, currency)} spent on ${kpis.topCategory.category} in ${periodWindow.label}.`,
        tone: kpis.topShare >= 60 ? "warning" : "info",
      });
    }

    const peakDay = [...weekdayRhythm].sort((a, b) => b.total - a.total)[0];
    if (peakDay && peakDay.total > 0) {
      items.push({
        title: `${peakDay.day} is your highest spending day`,
        desc: `${formatMoney(peakDay.total, currency)} across ${peakDay.count} transaction${peakDay.count === 1 ? "" : "s"} on ${peakDay.day}s.`,
        tone: "info",
      });
    }

    if (kpis.savingsRate !== null) {
      items.push({
        title: `${kpis.savingsRate.toFixed(1)}% savings rate in ${periodWindow.label}`,
        desc:
          kpis.savingsRate >= 20
            ? `You retained ${formatMoney(kpis.netCashflow, currency)} net surplus — above the 20% benchmark.`
            : `Net surplus is ${formatMoney(kpis.netCashflow, currency)}. Trimming top category spend can lift this above 20%.`,
        tone: kpis.savingsRate >= 20 ? "success" : "warning",
      });
    }

    if (items.length === 0) {
      items.push({
        title: "Start logging transactions",
        desc: "Add expenses and income to unlock personalized burn-rate and weekday insights.",
        tone: "info",
      });
    }

    return items.slice(0, 3);
  }, [kpis, periodWindow, weekdayRhythm, currency]);

  return (
    <div className="space-y-6 pb-12 text-slate-900 antialiased">
      {/* ================= HERO HEADER & TIMEFRAME FILTER ================= */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Financial Analytics</h1>
            <Badge className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700">
              <Sparkles className="h-3 w-3" /> Live
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Spending velocity, category mix, cashflow health & month-over-month intelligence
          </p>
        </div>

        {/* Timeframe Segmented Control */}
        <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xs">
          {TIMEFRAME_OPTIONS.map((opt) => {
            const active = timeframe === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTimeframe(opt.value)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  active
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= 4-CARD EXECUTIVE KPI STRIP ================= */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Total Outflow */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Outflow</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatMoney(kpis.totalOutflow, currency)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            {kpis.deltaPct !== null ? (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  kpis.deltaPct >= 0
                    ? "bg-rose-50 text-rose-700"
                    : "bg-emerald-50 text-emerald-700"
                )}
              >
                {kpis.deltaPct >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {kpis.deltaPct >= 0 ? "+" : ""}
                {kpis.deltaPct.toFixed(1)}%
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">{kpis.txCount} transactions</span>
            )}
            <span className="truncate text-[11px] text-slate-400">
              {kpis.deltaPct !== null ? periodWindow.prevLabel : periodWindow.label}
            </span>
          </div>
        </motion.div>

        {/* KPI 2: Daily Burn Rate */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Daily Burn Rate</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Flame className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {formatMoney(Math.round(kpis.avgDaily), currency)}
            <span className="ml-1 text-xs font-medium text-slate-400">/day</span>
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Activity className="h-3.5 w-3.5 text-amber-500" />
            <span>
              {timeframe === "month" ? "Projected month: " : "30-day run rate: "}
              <strong className="font-semibold text-slate-800">
                {formatCompact(kpis.projectedMonthEnd, currency)}
              </strong>
            </span>
          </div>
        </motion.div>

        {/* KPI 3: Savings Rate & Cashflow */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Savings Rate</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <PiggyBank className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
            {kpis.savingsRate !== null ? `${kpis.savingsRate.toFixed(1)}%` : "—"}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span>Net cashflow:</span>
            <strong
              className={cn(
                "font-semibold tabular-nums",
                kpis.netCashflow >= 0 ? "text-emerald-600" : "text-rose-600"
              )}
            >
              {formatMoney(kpis.netCashflow, currency)}
            </strong>
          </div>
        </motion.div>

        {/* KPI 4: Peak Category & Biggest Ticket */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Top Category</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <Calendar className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-900">
            {kpis.topCategory ? kpis.topCategory.category : "—"}
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="truncate">
              {kpis.topCategory
                ? `${kpis.topShare.toFixed(0)}% (${formatCompact(kpis.topCategory.total, currency)})`
                : "No expenses in range"}
            </span>
            {kpis.biggest.amount > 0 && (
              <span className="shrink-0 font-semibold text-slate-700">
                Max: {formatCompact(kpis.biggest.amount, currency)}
              </span>
            )}
          </div>
        </motion.div>
      </div>

      {/* ================= HERO: MONTH-OVER-MONTH COMPARISON STUDIO ================= */}
      <MonthComparisonStudio expenses={expenses} income={income} currency={currency} />

      {/* ================= ROW 1: VELOCITY / CASHFLOW CHART + CATEGORY DONUT ================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left (7 cols): Multi-mode Trajectory Chart */}
        <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-7">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                {velocityTab === "velocity"
                  ? "Cumulative Spending Velocity"
                  : velocityTab === "cashflow"
                  ? "Income vs Expense Cashflow"
                  : "Daily Spend Pulse"}
              </CardTitle>
              <p className="mt-0.5 text-xs text-slate-500">
                {velocityTab === "cashflow"
                  ? "Monthly inflow vs outflow trajectory"
                  : `${periodWindow.label} · ${kpis.txCount} recorded expenses`}
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
              {(
                [
                  { id: "velocity", label: "Velocity" },
                  { id: "daily", label: "Daily" },
                  { id: "cashflow", label: "Cashflow" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setVelocityTab(tab.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer",
                    velocityTab === tab.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="pt-4">
            <div className="h-72 w-full">
              {velocityTab === "velocity" && (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={velocitySeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="analyticsVelocity" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (v === 0 ? "0" : formatCompact(Number(v), currency))}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: TooltipValueType | undefined) => [
                        formatMoney(Number(val ?? 0), currency),
                        "Cumulative Spend",
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulative"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fill="url(#analyticsVelocity)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}

              {velocityTab === "daily" && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={velocitySeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="label"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (v === 0 ? "0" : formatCompact(Number(v), currency))}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: TooltipValueType | undefined) => [
                        formatMoney(Number(val ?? 0), currency),
                        "Spent",
                      ]}
                    />
                    {kpis.avgDaily > 0 && (
                      <ReferenceLine
                        y={Math.round(kpis.avgDaily)}
                        stroke="#f59e0b"
                        strokeDasharray="4 4"
                      />
                    )}
                    <Bar dataKey="daily" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              )}

              {velocityTab === "cashflow" && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashflowSeries} margin={{ top: 10, right: 12, left: -12, bottom: 0 }} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (v === 0 ? "0" : formatCompact(Number(v), currency))}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val: TooltipValueType | undefined, name: string | number | undefined) => [
                        formatMoney(Number(val ?? 0), currency),
                        name === "income" ? "Income" : "Expenses",
                      ]}
                    />
                    <Bar dataKey="income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="expense" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Right (5 cols): Category Mix Donut with Center Metric & Progress Bars */}
        <Card className="flex flex-col justify-between border-slate-200/80 bg-white shadow-sm lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">Category Mix</CardTitle>
            <p className="text-xs text-slate-500">{periodWindow.label} distribution</p>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-3">
            {categoryMix.length === 0 ? (
              <div className="my-auto py-12 text-center text-xs text-slate-400">
                No expenses recorded in {periodWindow.label}.
              </div>
            ) : (
              <>
                <div className="relative h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryMix}
                        dataKey="total"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={2.5}
                        cornerRadius={5}
                        stroke="none"
                      >
                        {categoryMix.map((c) => (
                          <Cell key={c.category} fill={c.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(val: TooltipValueType | undefined, name: string | number | undefined) => [
                          formatMoney(Number(val ?? 0), currency),
                          name,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Total
                    </span>
                    <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                      {formatCompact(kpis.totalOutflow, currency)}
                    </span>
                  </div>
                </div>

                <div className="max-h-44 space-y-2.5 overflow-y-auto pr-1">
                  {categoryMix.map((c) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                          <span className="truncate">{c.category}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-slate-600">
                          <strong className="font-semibold text-slate-900">
                            {formatMoney(c.total, currency)}
                          </strong>{" "}
                          <span className="text-[11px] text-slate-400">({c.pct.toFixed(0)}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${c.pct}%`, backgroundColor: c.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ================= ROW 2: SPENDING RHYTHM HEATMAP + CHANNELS & BUDGET HEALTH ================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left (6 cols): Weekday Pattern + 30-Day Activity Heatmap */}
        <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">Spending Rhythm & Heatmap</CardTitle>
            <p className="text-xs text-slate-500">
              Which weekdays drive your spending + 30-day daily intensity
            </p>
          </CardHeader>
          <CardContent className="space-y-5 pt-4">
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekdayRhythm} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={10}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => (v === 0 ? "0" : formatCompact(Number(v), currency))}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: TooltipValueType | undefined) => [
                      formatMoney(Number(val ?? 0), currency),
                      "Total Spent",
                    ]}
                  />
                  <Bar dataKey="total" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="border-t border-slate-100 pt-4">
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
                    title={`${d.label}: ${formatMoney(d.total, currency)} (${d.count} tx)`}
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
          </CardContent>
        </Card>

        {/* Right (6 cols): Payment Channels + Budget Utilization */}
        <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base font-bold text-slate-900">
              Payment Channels & Budget Health
            </CardTitle>
            <p className="text-xs text-slate-500">
              Where your transactions flow and current month budget pace
            </p>
          </CardHeader>
          <CardContent className="space-y-5 pt-4">
            {/* Payment methods */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Payment Mix ({periodWindow.label})
              </p>
              {paymentMix.length === 0 ? (
                <p className="py-4 text-xs text-slate-400">No payment transactions in this period.</p>
              ) : (
                paymentMix.map((p) => (
                  <div key={p.method} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <PaymentBadge method={p.method} />
                        <span className="text-[11px] text-slate-400">
                          {p.count} {p.count === 1 ? "tx" : "txs"}
                        </span>
                      </div>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatMoney(p.total, currency)}{" "}
                        <span className="text-[11px] font-normal text-slate-400">
                          ({p.pct.toFixed(0)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-800 transition-all duration-500"
                        style={{ width: `${p.pct}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Monthly Budgets */}
            <div className="border-t border-slate-100 pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  This Month&apos;s Budgets
                </p>
                <Link
                  href="/dashboard/budgets"
                  className="text-xs font-semibold text-emerald-600 hover:underline"
                >
                  Manage
                </Link>
              </div>
              {activeBudgets.length === 0 ? (
                <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-3">
                  <span className="text-xs text-slate-500">No budgets configured for this month.</span>
                  <Link
                    href="/dashboard/budgets"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add budget
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeBudgets.map((b) => (
                    <div key={b.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800">{b.category}</span>
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            b.over ? "text-rose-600" : "text-slate-700"
                          )}
                        >
                          {formatMoney(b.spent, currency)} / {formatMoney(b.limit, currency)}{" "}
                          <span className="text-[11px] font-normal text-slate-400">
                            ({Math.round(b.pct)}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, b.pct)}%`,
                            backgroundColor: b.over ? "#ef4444" : b.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ================= ROW 4: AI INSIGHTS + TOP EXPENSES LEADERBOARD ================= */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left (7 cols): Smart Financial Insights */}
        <Card className="border-emerald-200/80 bg-linear-to-br from-emerald-50/40 via-white to-sky-50/40 shadow-sm lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-linear-to-br from-emerald-600 to-teal-600 text-white shadow-xs">
                <Brain className="h-4.5 w-4.5" />
              </span>
              <div>
                <CardTitle className="text-base font-bold text-slate-900">Smart Financial Insights</CardTitle>
                <p className="text-xs text-slate-500">Automated diagnostics from your live data</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setInsightKey((k) => k + 1)}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </CardHeader>
          <CardContent className="pt-4">
            <div key={insightKey} className="grid gap-3">
              {insights.map((ins, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                  className={cn(
                    "rounded-2xl border bg-white p-4 shadow-2xs",
                    ins.tone === "warning" && "border-amber-200",
                    ins.tone === "success" && "border-emerald-200",
                    ins.tone === "info" && "border-sky-200"
                  )}
                >
                  <p
                    className={cn(
                      "text-xs font-bold",
                      ins.tone === "warning" && "text-amber-700",
                      ins.tone === "success" && "text-emerald-700",
                      ins.tone === "info" && "text-sky-700"
                    )}
                  >
                    {ins.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{ins.desc}</p>
                </motion.div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Right (5 cols): Top Expenses Leaderboard */}
        <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">Top Expenses</CardTitle>
              <p className="text-xs text-slate-500">Largest outlays in {periodWindow.label}</p>
            </div>
            <Link
              href="/dashboard/expenses"
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent className="pt-3">
            {topExpenses.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                No expenses recorded in {periodWindow.label}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {topExpenses.map((e, idx) => {
                  const color = CATEGORY_COLORS[e.category] ?? "#64748b";
                  return (
                    <div key={e.id} className="flex items-center justify-between gap-2.5 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-4 text-center text-xs font-bold text-slate-400">
                          {idx + 1}
                        </span>
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                          style={{ backgroundColor: color }}
                        >
                          <CategoryIcon category={e.category} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">{e.title}</p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                            <span className="truncate">{e.category}</span>
                            <span>•</span>
                            <span className="shrink-0">
                              {formatDate(e.date, { month: "short", day: "numeric" })}
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-slate-900">
                        {formatMoney(e.amount, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
