"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipValueType,
} from "recharts";
import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { Select, SelectItem } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { CURRENCY_SYMBOLS, formatCompact, formatMoney, monthKey } from "@/lib/format";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CATEGORIES, CATEGORY_COLORS, type Budget, type Category } from "@/types";

const schema = z.object({
  limit: z.coerce.number().positive("Enter a valid limit"),
});

type Values = z.infer<typeof schema>;
type BudgetFilter = "all" | "risk" | "healthy";

const LIMIT_PRESETS = [1000, 2500, 5000, 10000];

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "0.75rem",
  fontSize: "12px",
  color: "#0f172a",
  boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)",
  padding: "8px 12px",
};

function formatMonthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export default function BudgetsPage() {
  const { budgets, expenses, addBudget, deleteBudget, settings } = useStore();
  const { toast } = useToast();
  const currency = settings.currency;
  const currencySymbol = CURRENCY_SYMBOLS[currency];

  const now = useMemo(() => new Date(), []);
  const currentMonthKey = monthKey(now);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonthKey]);
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set.add(monthKey(d));
    }
    budgets.forEach((b) => set.add(b.month));
    expenses.forEach((e) => set.add(monthKey(e.date)));
    return Array.from(set).sort().reverse();
  }, [budgets, expenses, currentMonthKey, now]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => currentMonthKey);
  const [filter, setFilter] = useState<BudgetFilter>("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [modalCategory, setModalCategory] = useState<Category>("Food");

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema) as never,
    defaultValues: { limit: undefined },
  });

  // Month stats
  const isCurrentMonth = selectedMonth === currentMonthKey;
  const [selYear, selMonthNum] = selectedMonth.split("-").map(Number);
  const daysInMonth = new Date(selYear, selMonthNum, 0).getDate();
  const elapsedDays = isCurrentMonth
    ? Math.max(1, now.getDate())
    : selectedMonth < currentMonthKey
    ? daysInMonth
    : 1;
  const remainingDays = isCurrentMonth
    ? Math.max(1, daysInMonth - now.getDate() + 1)
    : daysInMonth;

  const monthExpenses = useMemo(
    () => expenses.filter((e) => monthKey(e.date) === selectedMonth),
    [expenses, selectedMonth]
  );

  const spentByCatMap = useMemo(() => {
    const map = new Map<Category, { total: number; count: number }>();
    monthExpenses.forEach((e) => {
      const prev = map.get(e.category) ?? { total: 0, count: 0 };
      map.set(e.category, { total: prev.total + e.amount, count: prev.count + 1 });
    });
    return map;
  }, [monthExpenses]);

  const monthBudgets = useMemo(() => {
    return budgets
      .filter((b) => b.month === selectedMonth)
      .map((b) => {
        const entry = spentByCatMap.get(b.category) ?? { total: 0, count: 0 };
        const spent = entry.total;
        const pct = (spent / Math.max(1, b.limit)) * 100;
        const remaining = b.limit - spent;
        const over = spent > b.limit;
        const atRisk = !over && pct >= 75;
        const projected = (spent / elapsedDays) * daysInMonth;
        const dailyAllowance = remaining > 0 ? remaining / remainingDays : 0;
        return {
          ...b,
          spent,
          txCount: entry.count,
          pct,
          remaining,
          over,
          atRisk,
          projected,
          dailyAllowance,
          color: CATEGORY_COLORS[b.category] ?? "#64748b",
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [budgets, selectedMonth, spentByCatMap, elapsedDays, daysInMonth, remainingDays]);

  // Previous month budgets (for 1-click copy)
  const prevMonthKey = useMemo(() => {
    const d = new Date(selYear, selMonthNum - 2, 1);
    return monthKey(d);
  }, [selYear, selMonthNum]);

  const prevMonthBudgets = useMemo(
    () => budgets.filter((b) => b.month === prevMonthKey),
    [budgets, prevMonthKey]
  );

  // Unbudgeted spending categories in selected month
  const unbudgetedCategories = useMemo(() => {
    const budgetedSet = new Set(monthBudgets.map((b) => b.category));
    return Array.from(spentByCatMap.entries())
      .filter(([cat, data]) => !budgetedSet.has(cat) && data.total > 0)
      .map(([category, data]) => ({
        category,
        spent: data.total,
        count: data.count,
        color: CATEGORY_COLORS[category] ?? "#64748b",
      }))
      .sort((a, b) => b.spent - a.spent);
  }, [monthBudgets, spentByCatMap]);

  // Aggregate summary metrics
  const summary = useMemo(() => {
    const totalLimit = monthBudgets.reduce((s, b) => s + b.limit, 0);
    const totalBudgetedSpent = monthBudgets.reduce((s, b) => s + b.spent, 0);
    const totalUnbudgetedSpent = unbudgetedCategories.reduce((s, u) => s + u.spent, 0);
    const totalMonthSpent = monthExpenses.reduce((s, e) => s + e.amount, 0);
    const remainingBudget = totalLimit - totalBudgetedSpent;
    const usagePct = totalLimit > 0 ? (totalBudgetedSpent / totalLimit) * 100 : 0;
    const overCount = monthBudgets.filter((b) => b.over).length;
    const riskCount = monthBudgets.filter((b) => b.atRisk).length;
    const healthyCount = monthBudgets.filter((b) => !b.over && !b.atRisk).length;
    const dailySafeToSpend = remainingBudget > 0 ? remainingBudget / remainingDays : 0;
    const projectedSpend = (totalBudgetedSpent / elapsedDays) * daysInMonth;

    return {
      totalLimit,
      totalBudgetedSpent,
      totalUnbudgetedSpent,
      totalMonthSpent,
      remainingBudget,
      usagePct,
      overCount,
      riskCount,
      healthyCount,
      dailySafeToSpend,
      projectedSpend,
    };
  }, [monthBudgets, unbudgetedCategories, monthExpenses, remainingDays, elapsedDays, daysInMonth]);

  const visibleBudgets = useMemo(() => {
    if (filter === "risk") return monthBudgets.filter((b) => b.over || b.atRisk);
    if (filter === "healthy") return monthBudgets.filter((b) => !b.over && !b.atRisk);
    return monthBudgets;
  }, [monthBudgets, filter]);

  const chartData = useMemo(
    () =>
      monthBudgets.map((b) => ({
        category: b.category,
        limit: b.limit,
        spent: b.spent,
        over: b.over,
        atRisk: b.atRisk,
      })),
    [monthBudgets]
  );

  const openAdd = (presetCategory?: Category, suggestedLimit?: number) => {
    setEditing(null);
    const cat = presetCategory ?? "Food";
    setModalCategory(cat);
    reset({ limit: suggestedLimit });
    setOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setModalCategory(b.category);
    reset({ limit: b.limit });
    setOpen(true);
  };

  const onSubmit = (v: Values) => {
    addBudget({ category: modalCategory, limit: v.limit, month: selectedMonth });
    toast({
      title: editing ? "Budget updated" : "Budget created",
      description: `${modalCategory} · ${formatMoney(v.limit, currency)}/month`,
      type: "success",
    });
    setOpen(false);
  };

  const handleCopyPreviousMonth = () => {
    if (prevMonthBudgets.length === 0) return;
    prevMonthBudgets.forEach((b) => {
      addBudget({ category: b.category, limit: b.limit, month: selectedMonth });
    });
    toast({
      title: "Budgets copied",
      description: `Imported ${prevMonthBudgets.length} budgets from ${formatMonthLabel(prevMonthKey)}`,
      type: "success",
    });
  };

  const handlePrevMonth = () => {
    const idx = availableMonths.indexOf(selectedMonth);
    if (idx < availableMonths.length - 1) setSelectedMonth(availableMonths[idx + 1]);
  };

  const handleNextMonth = () => {
    const idx = availableMonths.indexOf(selectedMonth);
    if (idx > 0) setSelectedMonth(availableMonths[idx - 1]);
  };

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedUsage = Math.min(100, Math.max(0, summary.usagePct));
  const ringOffset = ringCircumference - (clampedUsage / 100) * ringCircumference;
  const ringStroke =
    summary.usagePct > 100 ? "#ef4444" : summary.usagePct >= 75 ? "#f59e0b" : "#10b981";

  const modalCatSpent = spentByCatMap.get(modalCategory)?.total ?? 0;

  return (
    <div className="space-y-6 pb-12 text-slate-900 antialiased">
      {/* ================= HERO HEADER & MONTH SWITCHER ================= */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Budgets & Limits</h1>
            <Badge className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700">
              <Sparkles className="h-3 w-3" /> {monthBudgets.length} active
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Category spending caps, safe daily allowance & month-end pace forecast
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={availableMonths.indexOf(selectedMonth) >= availableMonths.length - 1}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent px-2 text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleNextMonth}
              disabled={availableMonths.indexOf(selectedMonth) <= 0}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {prevMonthBudgets.length > 0 && monthBudgets.length === 0 && (
            <Button variant="outline" size="sm" onClick={handleCopyPreviousMonth} className="h-9 gap-1.5 text-xs">
              <Copy className="h-3.5 w-3.5" /> Copy last month
            </Button>
          )}

          <Button variant="gradient" onClick={() => openAdd()}>
            <Plus className="h-4 w-4" /> Add budget
          </Button>
        </div>
      </div>

      {/* ================= OVER-BUDGET ALERT ================= */}
      {(summary.overCount > 0 || summary.riskCount > 0) && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "flex items-start gap-3 rounded-2xl border p-4",
            summary.overCount > 0
              ? "border-rose-200 bg-rose-50/70"
              : "border-amber-200 bg-amber-50/70"
          )}
        >
          <AlertTriangle
            className={cn(
              "mt-0.5 h-5 w-5 shrink-0",
              summary.overCount > 0 ? "text-rose-600" : "text-amber-600"
            )}
          />
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-sm font-bold",
                summary.overCount > 0 ? "text-rose-800" : "text-amber-800"
              )}
            >
              {summary.overCount > 0
                ? `${summary.overCount} ${summary.overCount === 1 ? "category is" : "categories are"} over budget`
                : `${summary.riskCount} ${summary.riskCount === 1 ? "category is" : "categories are"} above 75% usage`}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {monthBudgets
                .filter((b) => b.over || b.atRisk)
                .map((b) => `${b.category} (${Math.round(b.pct)}%)`)
                .join(" · ")}{" "}
              — review spending or adjust category limits below.
            </p>
          </div>
        </motion.div>
      )}

      {/* ================= EXECUTIVE SUMMARY BENTO ================= */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Overall Ring Card */}
        <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-5">
          <CardContent className="flex items-center gap-5 p-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90 transform" viewBox="0 0 92 92">
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  stroke="#f1f5f9"
                  strokeWidth="8"
                  fill="transparent"
                />
                {summary.totalLimit > 0 && (
                  <circle
                    cx="46"
                    cy="46"
                    r={ringRadius}
                    stroke={ringStroke}
                    strokeWidth="8"
                    fill="transparent"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                    className="transition-all duration-700 ease-out"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold tabular-nums text-slate-900">
                  {summary.totalLimit > 0 ? `${Math.round(summary.usagePct)}%` : "0%"}
                </span>
                <span className="text-[10px] font-medium text-slate-400">used</span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Budget Utilization</p>
                {isCurrentMonth && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    <Calendar className="h-3 w-3" /> {remainingDays}d left
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                {formatMoney(summary.totalBudgetedSpent, currency)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                of {formatMoney(summary.totalLimit, currency)} budgeted ·{" "}
                <strong
                  className={cn(
                    summary.remainingBudget >= 0 ? "text-emerald-600" : "text-rose-600"
                  )}
                >
                  {summary.remainingBudget >= 0
                    ? `${formatMoney(summary.remainingBudget, currency)} left`
                    : `${formatMoney(Math.abs(summary.remainingBudget), currency)} over`}
                </strong>
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                  {summary.healthyCount} on track
                </span>
                {summary.riskCount > 0 && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                    {summary.riskCount} at risk
                  </span>
                )}
                {summary.overCount > 0 && (
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                    {summary.overCount} over
                  </span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right 3 Metric Cards */}
        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
          <Card className="flex flex-col justify-between border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Daily Safe-to-Spend</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {summary.totalLimit > 0 ? formatMoney(Math.floor(summary.dailySafeToSpend), currency) : "—"}
              {summary.totalLimit > 0 && (
                <span className="ml-1 text-xs font-medium text-slate-400">/day</span>
              )}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {summary.totalLimit > 0
                ? `Across ${remainingDays} remaining day${remainingDays === 1 ? "" : "s"}`
                : "Set a budget to unlock daily allowance"}
            </p>
          </Card>

          <Card className="flex flex-col justify-between border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Projected Month-End</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Flame className="h-4 w-4" />
              </span>
            </div>
            <p
              className={cn(
                "mt-2 text-2xl font-bold tracking-tight tabular-nums",
                summary.totalLimit > 0 && summary.projectedSpend > summary.totalLimit
                  ? "text-rose-600"
                  : "text-slate-900"
              )}
            >
              {formatMoney(Math.round(summary.projectedSpend), currency)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {summary.totalLimit > 0
                ? summary.projectedSpend <= summary.totalLimit
                  ? "On pace to finish under budget"
                  : `Pacing ${formatCompact(summary.projectedSpend - summary.totalLimit, currency)} over`
                : "Based on budgeted categories"}
            </p>
          </Card>

          <Card className="flex flex-col justify-between border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Unbudgeted Spend</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <PiggyBank className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {formatMoney(summary.totalUnbudgetedSpent, currency)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {unbudgetedCategories.length > 0
                ? `In ${unbudgetedCategories.length} uncapped ${
                    unbudgetedCategories.length === 1 ? "category" : "categories"
                  }`
                : "All active spending has limits"}
            </p>
          </Card>
        </div>
      </div>

      {/* ================= ROW 2: BUDGET VS ACTUAL CHART + UNBUDGETED WATCHLIST ================= */}
      {(monthBudgets.length > 0 || unbudgetedCategories.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left (7 cols): Planned vs Actual Grouped Bar Chart */}
          <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-7">
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-bold text-slate-900">Planned vs Actual</CardTitle>
                <p className="text-xs text-slate-500">
                  Category limit vs month-to-date spending in {formatMonthLabel(selectedMonth)}
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Limit
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Spent
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {chartData.length === 0 ? (
                <div className="flex h-56 flex-col items-center justify-center text-center">
                  <p className="text-xs font-semibold text-slate-600">No budgets set for this month</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Add a category budget to compare planned vs actual spend.
                  </p>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }} barGap={6}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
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
                          name === "limit" ? "Monthly Limit" : "Actual Spent",
                        ]}
                      />
                      <Bar dataKey="limit" fill="#cbd5e1" radius={[5, 5, 0, 0]} maxBarSize={26} />
                      <Bar dataKey="spent" radius={[5, 5, 0, 0]} maxBarSize={26}>
                        {chartData.map((entry) => (
                          <Cell
                            key={entry.category}
                            fill={entry.over ? "#ef4444" : entry.atRisk ? "#f59e0b" : "#10b981"}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right (5 cols): Unbudgeted Categories Watchlist */}
          <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base font-bold text-slate-900">Unbudgeted Categories</CardTitle>
              <p className="text-xs text-slate-500">
                Spending in {formatMonthLabel(selectedMonth)} without a monthly cap
              </p>
            </CardHeader>
            <CardContent className="pt-4">
              {unbudgetedCategories.length === 0 ? (
                <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-center">
                  <ShieldCheck className="h-6 w-6 text-emerald-500" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">100% Covered</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Every category with spending this month has an active budget limit.
                  </p>
                </div>
              ) : (
                <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto pr-1">
                  {unbudgetedCategories.map((u) => {
                    const suggested = Math.max(500, Math.ceil((u.spent * 1.5) / 500) * 500);
                    return (
                      <div key={u.category} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: u.color }}
                          >
                            <CategoryIcon category={u.category} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-800">{u.category}</p>
                            <p className="text-[11px] text-slate-400">
                              {formatMoney(u.spent, currency)} spent · {u.count}{" "}
                              {u.count === 1 ? "tx" : "txs"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openAdd(u.category, suggested)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:text-emerald-700 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" /> Set cap
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ================= FILTER TABS ================= */}
      {monthBudgets.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-2xs">
            {(
              [
                { id: "all", label: `All (${monthBudgets.length})` },
                { id: "risk", label: `At Risk / Over (${summary.overCount + summary.riskCount})` },
                { id: "healthy", label: `On Track (${summary.healthyCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                  filter === tab.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-400">
            Total month spending (all categories):{" "}
            <strong className="font-semibold text-slate-700">
              {formatMoney(summary.totalMonthSpent, currency)}
            </strong>
          </span>
        </div>
      )}

      {/* ================= CATEGORY BUDGET CARDS GRID ================= */}
      {visibleBudgets.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-5 w-5" />}
          title={
            monthBudgets.length === 0
              ? `No budgets for ${formatMonthLabel(selectedMonth)}`
              : "No budgets match this filter"
          }
          description={
            monthBudgets.length === 0
              ? "Set monthly category limits to track daily allowance and stay ahead of overspending."
              : "Switch tabs or add a new category budget."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {prevMonthBudgets.length > 0 && monthBudgets.length === 0 && (
                <Button size="sm" variant="outline" onClick={handleCopyPreviousMonth}>
                  <Copy className="h-4 w-4" /> Copy from {formatMonthLabel(prevMonthKey)}
                </Button>
              )}
              <Button size="sm" variant="gradient" onClick={() => openAdd()}>
                <Plus className="h-4 w-4" /> Create budget
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visibleBudgets.map((b, i) => {
            const barColor = b.over ? "#ef4444" : b.atRisk ? "#f59e0b" : b.color;
            return (
              <motion.div
                key={b.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Card
                  className={cn(
                    "group flex h-full flex-col justify-between overflow-hidden border-slate-200/80 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
                    b.over && "border-rose-300"
                  )}
                >
                  <div>
                    <div className="h-1.5 w-full" style={{ backgroundColor: barColor }} />
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                            style={{ backgroundColor: b.color }}
                          >
                            <CategoryIcon category={b.category} className="h-4.5 w-4.5" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-slate-900">{b.category}</h3>
                            <p className="text-[11px] text-slate-400">
                              {b.txCount} {b.txCount === 1 ? "transaction" : "transactions"}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => openEdit(b)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            title="Edit budget"
                            aria-label={`Edit ${b.category} budget`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteBudget(b.id);
                              toast({ title: "Budget deleted", description: b.category, type: "info" });
                            }}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="Delete budget"
                            aria-label={`Delete ${b.category} budget`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Spend vs Limit */}
                      <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <p className="text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                            {formatMoney(b.spent, currency)}
                          </p>
                          <p className="text-xs text-slate-400">
                            of {formatMoney(b.limit, currency)} limit
                          </p>
                        </div>
                        <Badge variant={b.over ? "danger" : b.atRisk ? "warning" : "success"}>
                          {b.over
                            ? "Over budget"
                            : b.atRisk
                            ? `${Math.round(b.pct)}% used`
                            : `${Math.max(0, Math.round(100 - b.pct))}% left`}
                        </Badge>
                      </div>

                      {/* Progress bar */}
                      <div className="relative mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(100, b.pct)}%` }}
                          transition={{ duration: 0.7 }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: barColor }}
                        />
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs">
                        <span
                          className={cn(
                            "font-semibold",
                            b.over ? "text-rose-600" : "text-slate-700"
                          )}
                        >
                          {b.over
                            ? `${formatMoney(Math.abs(b.remaining), currency)} over limit`
                            : `${formatMoney(b.remaining, currency)} remaining`}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          Proj: {formatCompact(b.projected, currency)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Safe daily allowance & edit trigger */}
                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-[11px]">
                    <span className="text-slate-500">
                      {b.over ? (
                        "Cap exceeded"
                      ) : isCurrentMonth ? (
                        <>
                          Safe:{" "}
                          <strong className="font-semibold text-slate-800">
                            {formatMoney(Math.floor(b.dailyAllowance), currency)}/day
                          </strong>
                        </>
                      ) : (
                        `${Math.round(b.pct)}% of cap`
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline cursor-pointer"
                    >
                      Adjust <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ================= CREATE / EDIT BUDGET MODAL ================= */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${modalCategory} budget` : "Set category budget"}
        description={`Monthly spending cap for ${formatMonthLabel(selectedMonth)}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="budget-form" variant="gradient">
              {editing ? "Save changes" : "Create budget"}
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Category">
            <Select
              value={modalCategory}
              onValueChange={(v) => setModalCategory(v as Category)}
              disabled={Boolean(editing)}
            >
              {CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
          </Field>

          <Field
            label="Monthly limit"
            hint={`Spent so far this month in ${modalCategory}: ${formatMoney(modalCatSpent, currency)}`}
          >
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                {currencySymbol}
              </span>
              <Input
                {...register("limit")}
                type="number"
                step="100"
                min="1"
                placeholder="5000"
                className="pl-8"
              />
            </div>
            {errors.limit && <p className="text-xs text-rose-500">{errors.limit.message}</p>}
          </Field>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-500">Quick presets</span>
            <div className="flex flex-wrap gap-1.5">
              {LIMIT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setValue("limit", preset, { shouldValidate: true })}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {formatCompact(preset, currency)}
                </button>
              ))}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
