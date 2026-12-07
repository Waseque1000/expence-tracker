"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  BarChart2,
  CalendarPlus,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Layers,
  LayoutList,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { categoryBreakdown } from "@/lib/analytics";
import { formatCompact, formatMoney, monthKey } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CATEGORIES,
  CATEGORY_COLORS,
  type Category,
  type Expense,
  type Income,
  type UserSettings,
} from "@/types";

export const COMPARISON_PALETTE = [
  {
    stroke: "#10b981",
    fill: "#10b981",
    dash: "",
    pillBg: "bg-emerald-50",
    pillText: "text-emerald-700",
    pillBorder: "border-emerald-200",
    ring: "ring-emerald-500/20",
  },
  {
    stroke: "#3b82f6",
    fill: "#3b82f6",
    dash: "6 4",
    pillBg: "bg-blue-50",
    pillText: "text-blue-700",
    pillBorder: "border-blue-200",
    ring: "ring-blue-500/20",
  },
  {
    stroke: "#8b5cf6",
    fill: "#8b5cf6",
    dash: "3 3",
    pillBg: "bg-violet-50",
    pillText: "text-violet-700",
    pillBorder: "border-violet-200",
    ring: "ring-violet-500/20",
  },
  {
    stroke: "#f59e0b",
    fill: "#f59e0b",
    dash: "8 4 2 4",
    pillBg: "bg-amber-50",
    pillText: "text-amber-700",
    pillBorder: "border-amber-200",
    ring: "ring-amber-500/20",
  },
  {
    stroke: "#ec4899",
    fill: "#ec4899",
    dash: "5 3",
    pillBg: "bg-pink-50",
    pillText: "text-pink-700",
    pillBorder: "border-pink-200",
    ring: "ring-pink-500/20",
  },
  {
    stroke: "#06b6d4",
    fill: "#06b6d4",
    dash: "2 3",
    pillBg: "bg-cyan-50",
    pillText: "text-cyan-700",
    pillBorder: "border-cyan-200",
    ring: "ring-cyan-500/20",
  },
] as const;

type ChartLens = "cumulative" | "daily" | "cashflow";
type ComparisonBasis = "pace" | "full";
type CategoryViewMode = "bars" | "chart";

export function formatMonthLabel(key: string, format: "short" | "long" = "short") {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: format === "long" ? "long" : "short",
    year: "numeric",
  });
}

export function formatMonthOnly(key: string) {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" });
}

function getDaysInMonth(key: string) {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

interface MonthComparisonStudioProps {
  expenses: Expense[];
  income: Income[];
  currency: UserSettings["currency"];
}

export function MonthComparisonStudio({
  expenses,
  income,
  currency,
}: MonthComparisonStudioProps) {
  const now = useMemo(() => new Date(), []);
  const curMonthKey = useMemo(() => monthKey(now), [now]);
  const currentDay = now.getDate();

  const [chartLens, setChartLens] = useState<ChartLens>("cumulative");
  const [basis, setBasis] = useState<ComparisonBasis>("pace");
  const [showProjection, setShowProjection] = useState<boolean>(true);
  const [categoryView, setCategoryView] = useState<CategoryViewMode>("bars");
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [hiddenMonths, setHiddenMonths] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  // Close "+ Add Month" popover when clicking outside
  useEffect(() => {
    if (!pickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [pickerOpen]);

  // Build available months list (past 12 calendar months + any month present in ledger)
  const monthCatalog = useMemo(() => {
    const totalsByMonth = new Map<string, { expense: number; income: number; txCount: number }>();
    expenses.forEach((e) => {
      const k = monthKey(e.date);
      const prev = totalsByMonth.get(k) ?? { expense: 0, income: 0, txCount: 0 };
      totalsByMonth.set(k, {
        expense: prev.expense + e.amount,
        income: prev.income,
        txCount: prev.txCount + 1,
      });
    });
    income.forEach((i) => {
      const k = monthKey(i.date);
      const prev = totalsByMonth.get(k) ?? { expense: 0, income: 0, txCount: 0 };
      totalsByMonth.set(k, {
        expense: prev.expense,
        income: prev.income + i.amount,
        txCount: prev.txCount,
      });
    });

    const keys = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.add(monthKey(d));
    }
    totalsByMonth.forEach((_, k) => keys.add(k));

    return Array.from(keys)
      .sort()
      .reverse()
      .map((k) => {
        const stats = totalsByMonth.get(k) ?? { expense: 0, income: 0, txCount: 0 };
        return {
          monthKey: k,
          label: formatMonthLabel(k, "short"),
          longLabel: formatMonthLabel(k, "long"),
          shortMonth: formatMonthOnly(k),
          ...stats,
        };
      });
  }, [expenses, income, now]);

  // Default to 3 months (e.g., Dec vs Nov vs Oct) so multi-month comparison is immediate
  const [selectedMonths, setSelectedMonths] = useState<string[]>(() => {
    const defaults: string[] = [];
    for (let i = 0; i < 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      defaults.push(monthKey(d));
    }
    return defaults;
  });

  const unselectedMonths = useMemo(
    () => monthCatalog.filter((m) => !selectedMonths.includes(m.monthKey)),
    [monthCatalog, selectedMonths]
  );

  const primaryIncludesCurrentMonth = selectedMonths[0] === curMonthKey;
  const effectiveBasis: ComparisonBasis = primaryIncludesCurrentMonth ? basis : "full";
  const paceDayCutoff = currentDay;

  // Detailed metrics per selected month
  const monthsData = useMemo(() => {
    return selectedMonths.map((mKey, idx) => {
      const palette = COMPARISON_PALETTE[idx % COMPARISON_PALETTE.length];
      const daysInMonth = getDaysInMonth(mKey);
      const isCurrent = mKey === curMonthKey;
      const activeDays = isCurrent ? Math.min(currentDay, daysInMonth) : daysInMonth;

      const mExp = expenses.filter((e) => monthKey(e.date) === mKey);
      const mInc = income.filter((i) => monthKey(i.date) === mKey);

      const dailyExpenses = Array(31).fill(0) as number[];
      mExp.forEach((e) => {
        const dayNum = Number(e.date.slice(8, 10));
        if (dayNum >= 1 && dayNum <= 31) {
          dailyExpenses[dayNum - 1] += e.amount;
        }
      });

      const cumulativeByDay = Array(31).fill(0) as number[];
      let running = 0;
      for (let d = 0; d < 31; d++) {
        running += dailyExpenses[d];
        cumulativeByDay[d] = running;
      }

      const totalExpense = running;
      const totalIncome = mInc.reduce((s, i) => s + i.amount, 0);
      const clampedCutoff = Math.min(paceDayCutoff, daysInMonth);
      const paceExpense = cumulativeByDay[clampedCutoff - 1] ?? 0;

      const dailyAvg = activeDays > 0 ? (isCurrent ? paceExpense : totalExpense) / activeDays : 0;
      const projectedTotal = isCurrent ? Math.round(dailyAvg * daysInMonth) : totalExpense;

      const net = totalIncome - totalExpense;
      const topCategory = categoryBreakdown(mExp)[0] ?? null;

      const catMap = new Map<Category, number>();
      const paceCatMap = new Map<Category, number>();
      mExp.forEach((e) => {
        catMap.set(e.category, (catMap.get(e.category) ?? 0) + e.amount);
        const dayNum = Number(e.date.slice(8, 10));
        if (dayNum <= clampedCutoff) {
          paceCatMap.set(e.category, (paceCatMap.get(e.category) ?? 0) + e.amount);
        }
      });

      return {
        monthKey: mKey,
        label: formatMonthLabel(mKey, "short"),
        longLabel: formatMonthLabel(mKey, "long"),
        shortMonth: formatMonthOnly(mKey),
        isCurrent,
        daysInMonth,
        activeDays,
        clampedCutoff,
        palette,
        color: palette.stroke,
        dailyExpenses,
        cumulativeByDay,
        totalExpense,
        paceExpense,
        projectedTotal,
        dailyAvg,
        totalIncome,
        net,
        topCategory,
        txCount: mExp.length,
        catMap,
        paceCatMap,
      };
    });
  }, [selectedMonths, expenses, income, curMonthKey, currentDay, paceDayCutoff]);

  const primaryMonth = monthsData[0];
  const visibleMonths = useMemo(
    () => monthsData.filter((m) => !hiddenMonths.includes(m.monthKey)),
    [monthsData, hiddenMonths]
  );

  // Day 1..31 chart dataset for Cumulative Pace & Daily Spend lenses
  const daySeriesData = useMemo(() => {
    return Array.from({ length: 31 }, (_, idx) => {
      const day = idx + 1;
      const row: Record<string, string | number | null> = {
        day: String(day),
        dayNum: day,
      };

      monthsData.forEach((m) => {
        if (m.isCurrent) {
          row[`cum_${m.monthKey}`] = day <= currentDay ? m.cumulativeByDay[idx] : null;
          row[`daily_${m.monthKey}`] = day <= currentDay ? m.dailyExpenses[idx] : null;
          // Projected trajectory from currentDay -> daysInMonth
          if (
            m.monthKey === primaryMonth?.monthKey &&
            day >= currentDay &&
            day <= m.daysInMonth &&
            m.dailyAvg > 0
          ) {
            row[`proj_${m.monthKey}`] = Math.round(
              m.paceExpense + m.dailyAvg * (day - currentDay)
            );
          } else {
            row[`proj_${m.monthKey}`] = null;
          }
        } else {
          // Completed month: carry final cumulative plateau to day 31 so comparison curves span cleanly
          row[`cum_${m.monthKey}`] = m.cumulativeByDay[idx];
          row[`daily_${m.monthKey}`] = day <= m.daysInMonth ? m.dailyExpenses[idx] : null;
        }
      });

      return row;
    });
  }, [monthsData, currentDay, primaryMonth]);

  // Monthly Cashflow & Net comparison series (chronological left-to-right)
  const cashflowComparisonData = useMemo(() => {
    return [...monthsData].reverse().map((m) => ({
      monthKey: m.monthKey,
      label: m.label,
      income: m.totalIncome,
      expenses: m.totalExpense,
      net: m.net,
      color: m.color,
    }));
  }, [monthsData]);

  // Headline comparisons of Primary Month vs every other selected month
  const primaryDisplayAmount = primaryMonth
    ? effectiveBasis === "pace" && primaryMonth.isCurrent
      ? primaryMonth.paceExpense
      : primaryMonth.totalExpense
    : 0;

  const comparisonsVsPrimary = useMemo(() => {
    if (!primaryMonth) return [];
    return monthsData.slice(1).map((comp) => {
      const baseline =
        effectiveBasis === "pace" && primaryMonth.isCurrent
          ? comp.paceExpense
          : comp.totalExpense;
      const diff = primaryDisplayAmount - baseline;
      const pct = baseline > 0 ? (diff / baseline) * 100 : null;
      return {
        monthKey: comp.monthKey,
        label: comp.label,
        shortMonth: comp.shortMonth,
        color: comp.color,
        palette: comp.palette,
        baseline,
        fullTotal: comp.totalExpense,
        diff,
        pct,
        periodSuffix:
          effectiveBasis === "pace" && primaryMonth.isCurrent
            ? `1–${comp.clampedCutoff}`
            : "full",
      };
    });
  }, [monthsData, primaryMonth, effectiveBasis, primaryDisplayAmount]);

  // Category comparison rows (ranked by combined spend across selected months)
  const categoryRows = useMemo(() => {
    const totals = new Map<Category, number>();
    monthsData.forEach((m) => {
      const sourceMap =
        effectiveBasis === "pace" && primaryMonth?.isCurrent ? m.paceCatMap : m.catMap;
      sourceMap.forEach((amt, cat) => {
        if (amt > 0) totals.set(cat, (totals.get(cat) ?? 0) + amt);
      });
    });

    const activeCats =
      totals.size > 0
        ? Array.from(totals.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([cat]) => cat)
        : CATEGORIES.slice(0, 6);

    let maxSingleValue = 1;
    activeCats.forEach((cat) => {
      monthsData.forEach((m) => {
        const map =
          effectiveBasis === "pace" && primaryMonth?.isCurrent ? m.paceCatMap : m.catMap;
        const val = map.get(cat) ?? 0;
        if (val > maxSingleValue) maxSingleValue = val;
      });
    });

    return activeCats.map((cat) => {
      const values = monthsData.map((m) => {
        const map =
          effectiveBasis === "pace" && primaryMonth?.isCurrent ? m.paceCatMap : m.catMap;
        return {
          monthKey: m.monthKey,
          label: m.label,
          shortMonth: m.shortMonth,
          color: m.color,
          amount: map.get(cat) ?? 0,
        };
      });

      const firstVal = values[0]?.amount ?? 0;
      const secondVal = values[1]?.amount ?? 0;
      const deltaPct =
        values.length >= 2 && secondVal > 0 ? ((firstVal - secondVal) / secondVal) * 100 : null;

      const chartRow: Record<string, string | number> = { category: cat };
      values.forEach((v) => {
        chartRow[v.monthKey] = v.amount;
      });

      return {
        category: cat,
        color: CATEGORY_COLORS[cat] ?? "#64748b",
        values,
        maxSingleValue,
        deltaPct,
        deltaDiff: firstVal - secondVal,
        chartRow,
      };
    });
  }, [monthsData, effectiveBasis, primaryMonth]);

  const maxMonthDisplaySpend = useMemo(() => {
    return Math.max(
      1,
      ...monthsData.map((m) =>
        effectiveBasis === "pace" && primaryMonth?.isCurrent ? m.paceExpense : m.totalExpense
      )
    );
  }, [monthsData, effectiveBasis, primaryMonth]);

  const handleAddMonth = (mKey: string) => {
    if (!mKey || selectedMonths.includes(mKey) || selectedMonths.length >= 6) return;
    const next = [...selectedMonths, mKey].sort().reverse();
    setSelectedMonths(next);
    setHiddenMonths((prev) => prev.filter((k) => k !== mKey));
    setPickerOpen(false);
  };

  const handleRemoveMonth = (mKey: string) => {
    if (selectedMonths.length <= 1) return;
    setSelectedMonths((prev) => prev.filter((m) => m !== mKey));
    setHiddenMonths((prev) => prev.filter((k) => k !== mKey));
  };

  const handleToggleVisibility = (mKey: string) => {
    setHiddenMonths((prev) => {
      if (prev.includes(mKey)) {
        return prev.filter((k) => k !== mKey);
      }
      // Keep at least 1 month visible on the chart
      if (selectedMonths.length - prev.length <= 1) return prev;
      return [...prev, mKey];
    });
  };

  const applyPreset = (count: number) => {
    const slice = monthCatalog.slice(0, count).map((m) => m.monthKey);
    if (slice.length > 0) {
      setSelectedMonths(slice);
      setHiddenMonths([]);
    }
  };

  return (
    <section
      id="month-comparison"
      className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm"
    >
      {/* ================= TOP STUDIO HEADER & MONTH BUILDER BAR ================= */}
      <div className="border-b border-slate-100 bg-gradient-to-br from-slate-50/90 via-white to-emerald-50/30 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <ArrowUpDown className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-lg font-bold tracking-tight text-slate-900">
                Month-Over-Month Spending Comparison
              </h2>
              <Badge className="border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700">
                <Sparkles className="mr-1 h-3 w-3" /> Core Insights
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Add any months (e.g.{" "}
              <span className="font-semibold text-slate-700">
                {monthCatalog
                  .slice(0, 3)
                  .map((m) => m.shortMonth)
                  .join(" vs ")}
              </span>
              ) to compare cumulative daily pace, cashflow, and category shifts side-by-side.
            </p>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Compare:
            </span>
            {[
              { count: 2, label: "2 Months" },
              { count: 3, label: "3 Months" },
              { count: 6, label: "6 Months" },
            ].map((preset) => {
              const isPresetActive =
                selectedMonths.length === preset.count &&
                monthCatalog
                  .slice(0, preset.count)
                  .every((m, idx) => selectedMonths[idx] === m.monthKey);
              return (
                <button
                  key={preset.count}
                  type="button"
                  onClick={() => applyPreset(preset.count)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer",
                    isPresetActive
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Month Pills + Rich "+ Add Month" Popover */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Comparing ({selectedMonths.length}/6):
          </span>

          {monthsData.map((m, idx) => {
            const isHidden = hiddenMonths.includes(m.monthKey);
            const displayAmt =
              effectiveBasis === "pace" && primaryMonth?.isCurrent
                ? m.paceExpense
                : m.totalExpense;
            return (
              <div
                key={m.monthKey}
                onMouseEnter={() => setHoveredMonth(m.monthKey)}
                onMouseLeave={() => setHoveredMonth(null)}
                className={cn(
                  "group inline-flex items-center gap-2 rounded-full border bg-white py-1 pr-2 pl-2.5 text-xs transition-all shadow-2xs",
                  isHidden
                    ? "border-slate-200 opacity-50"
                    : "border-slate-200/90 hover:border-slate-300",
                  idx === 0 && !isHidden && "ring-2 ring-emerald-500/15 border-emerald-300"
                )}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: m.color }}
                />
                <span className="font-bold text-slate-800">{m.label}</span>
                {idx === 0 && (
                  <span className="rounded-full bg-emerald-50 px-1.5 py-0.2 text-[10px] font-bold text-emerald-700">
                    Focus
                  </span>
                )}
                <span className="font-semibold tabular-nums text-slate-500">
                  {formatCompact(displayAmt, currency)}
                </span>

                <button
                  type="button"
                  onClick={() => handleToggleVisibility(m.monthKey)}
                  className="rounded-full p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  title={isHidden ? `Show ${m.label} on chart` : `Hide ${m.label} on chart`}
                >
                  {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                </button>

                {selectedMonths.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMonth(m.monthKey)}
                    className="rounded-full p-0.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title={`Remove ${m.label}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Rich Add Month Dropdown */}
          {unselectedMonths.length > 0 && selectedMonths.length < 6 && (
            <div ref={pickerRef} className="relative">
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-emerald-400 bg-emerald-50/60 px-3 py-1 text-xs font-bold text-emerald-700 transition hover:border-emerald-500 hover:bg-emerald-50 cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Add Month</span>
                <ChevronDown
                  className={cn("h-3 w-3 transition-transform", pickerOpen && "rotate-180")}
                />
              </button>

              {pickerOpen && (
                <div className="absolute left-0 z-30 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2 text-[11px] font-semibold text-slate-500">
                    Select a month to add ({6 - selectedMonths.length} slots left)
                  </div>
                  <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto py-1">
                    {unselectedMonths.map((item) => (
                      <button
                        key={item.monthKey}
                        type="button"
                        onClick={() => handleAddMonth(item.monthKey)}
                        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition hover:bg-emerald-50/60 cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-800">{item.longLabel}</div>
                          <div className="text-[10px] text-slate-400">
                            {item.txCount > 0
                              ? `${item.txCount} expense${item.txCount === 1 ? "" : "s"}`
                              : "No expenses logged"}
                          </div>
                        </div>
                        <span
                          className={cn(
                            "rounded-lg px-2 py-0.5 font-bold tabular-nums",
                            item.expense > 0
                              ? "bg-slate-100 text-slate-800"
                              : "text-[11px] font-medium text-slate-400"
                          )}
                        >
                          {item.expense > 0 ? formatMoney(item.expense, currency) : "—"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ================= MAIN BODY ================= */}
      <div className="space-y-6 p-5 sm:p-6">
        {/* ================= HERO CUMULATIVE / DAILY / CASHFLOW COMPARISON CARD ================= */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          {/* Top KPI Readout (Modeled on Monthly Cumulative Expenses reference, expanded for multi-month!) */}
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-500">
                  {chartLens === "cumulative"
                    ? "Monthly Cumulative Expenses"
                    : chartLens === "daily"
                    ? "Daily Spending Breakdown (Days 1–31)"
                    : "Income, Expenses & Net Savings"}
                </span>
                {primaryMonth && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {primaryMonth.longLabel}
                    {primaryMonth.isCurrent && effectiveBasis === "pace"
                      ? ` · Days 1–${currentDay}`
                      : ""}
                  </span>
                )}
              </div>

              {/* Big Primary Spend Readout */}
              <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-900 sm:text-4xl">
                  {formatMoney(primaryDisplayAmount, currency)}
                </span>
                {primaryMonth?.isCurrent &&
                  showProjection &&
                  primaryMonth.projectedTotal > 0 &&
                  chartLens === "cumulative" && (
                    <span className="text-xs font-medium text-slate-400">
                      Est. month-end:{" "}
                      <strong className="font-semibold text-slate-700 tabular-nums">
                        {formatMoney(primaryMonth.projectedTotal, currency)}
                      </strong>
                    </span>
                  )}
              </div>

              {/* Multi-Month Comparison Delta Badges (e.g. vs Nov 1-7 AND vs Oct 1-7) */}
              {comparisonsVsPrimary.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {comparisonsVsPrimary.map((c) => {
                    const isSaving = c.diff <= 0;
                    return (
                      <div
                        key={c.monthKey}
                        onMouseEnter={() => setHoveredMonth(c.monthKey)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs transition",
                          c.pct === null
                            ? "border-slate-200 bg-slate-50 text-slate-600"
                            : isSaving
                            ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-700"
                            : "border-rose-200/80 bg-rose-50/70 text-rose-700"
                        )}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.pct !== null ? (
                          <>
                            {isSaving ? (
                              <TrendingDown className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : (
                              <TrendingUp className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                            )}
                            <span className="font-bold tabular-nums">
                              {c.pct > 0 ? "+" : ""}
                              {c.pct.toFixed(1)}%
                            </span>
                            <span className="text-slate-500">
                              vs {c.label}
                              {c.periodSuffix !== "full" ? ` (${c.periodSuffix})` : ""}
                            </span>
                            <span className="hidden sm:inline text-[11px] font-semibold opacity-80">
                              · {isSaving ? "Saved " : "+"}
                              {formatCompact(Math.abs(c.diff), currency)}
                            </span>
                          </>
                        ) : (
                          <span>
                            vs {c.label}:{" "}
                            <strong className="font-semibold text-slate-700">
                              {c.fullTotal > 0
                                ? `${formatCompact(c.baseline, currency)} (${c.periodSuffix})`
                                : "No prior spend"}
                            </strong>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chart Controls: Basis Toggle (Same Period vs Full) + Chart Lens Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              {primaryIncludesCurrentMonth && chartLens !== "cashflow" && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setBasis("pace")}
                    className={cn(
                      "rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer",
                      basis === "pace"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    )}
                    title={`Compare apples-to-apples across Days 1–${currentDay} of each month`}
                  >
                    Same Period (1–{currentDay})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBasis("full")}
                    className={cn(
                      "rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer",
                      basis === "full"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800"
                    )}
                    title="Compare against full-month totals"
                  >
                    Full Month
                  </button>
                </div>
              )}

              {primaryIncludesCurrentMonth && chartLens === "cumulative" && (
                <button
                  type="button"
                  onClick={() => setShowProjection((p) => !p)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                    showProjection
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-500 hover:text-slate-800"
                  )}
                >
                  {showProjection && <Check className="h-3 w-3" />}
                  <span>Pace Forecast</span>
                </button>
              )}

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
                {(
                  [
                    { id: "cumulative", label: "Cumulative (1–31)" },
                    { id: "daily", label: "Daily Bars" },
                    { id: "cashflow", label: "Cashflow" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChartLens(tab.id)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer",
                      chartLens === tab.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-500 hover:text-slate-900"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ================= CHART CANVAS ================= */}
          <div className="mt-6 h-80 w-full">
            {chartLens === "cumulative" && (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={daySeriesData}
                  margin={{ top: 14, right: 16, left: -8, bottom: 4 }}
                >
                  <defs>
                    {monthsData.map((m, idx) => (
                      <linearGradient
                        key={m.monthKey}
                        id={`cumFill_${m.monthKey}`}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor={m.color}
                          stopOpacity={idx === 0 ? 0.22 : 0.08}
                        />
                        <stop offset="100%" stopColor={m.color} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>

                  <CartesianGrid
                    strokeDasharray="4 4"
                    stroke="#eef2f6"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="day"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    ticks={["1", "4", "7", "10", "13", "16", "19", "22", "25", "28", "31"]}
                    tickMargin={8}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tickFormatter={(v) =>
                      Number(v) === 0 ? "0" : formatCompact(Number(v), currency)
                    }
                  />

                  <Tooltip
                    cursor={{ stroke: "#cbd5e1", strokeWidth: 1, strokeDasharray: "4 4" }}
                    content={({ active, label }) => {
                      if (!active || !label) return null;
                      const dayNum = Number(label);
                      if (!dayNum || dayNum < 1 || dayNum > 31) return null;
                      const primaryVal =
                        primaryMonth && (!primaryMonth.isCurrent || dayNum <= currentDay)
                          ? primaryMonth.cumulativeByDay[dayNum - 1]
                          : null;

                      return (
                        <div className="min-w-[230px] rounded-2xl border border-slate-200/90 bg-white/98 p-3.5 text-xs shadow-xl backdrop-blur-md">
                          <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="font-bold text-slate-900">Day {dayNum} of Month</span>
                            {primaryIncludesCurrentMonth && dayNum === currentDay && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                Today
                              </span>
                            )}
                          </div>
                          <div className="space-y-2">
                            {visibleMonths.map((m, idx) => {
                              const isFuture = m.isCurrent && dayNum > currentDay;
                              const cumVal = isFuture ? null : m.cumulativeByDay[dayNum - 1];
                              const daySpend =
                                !isFuture && dayNum <= m.daysInMonth
                                  ? m.dailyExpenses[dayNum - 1]
                                  : 0;
                              const diffFromPrimary =
                                idx > 0 && primaryVal !== null && cumVal !== null
                                  ? primaryVal - cumVal
                                  : null;

                              return (
                                <div
                                  key={m.monthKey}
                                  className="flex items-center justify-between gap-4"
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: m.color }}
                                    />
                                    <div>
                                      <div className="font-semibold text-slate-800">{m.label}</div>
                                      {daySpend > 0 && (
                                        <div className="text-[10px] text-slate-400">
                                          +{formatMoney(daySpend, currency)} on day {dayNum}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="text-right tabular-nums">
                                    {cumVal !== null ? (
                                      <>
                                        <div className="font-bold text-slate-900">
                                          {formatMoney(cumVal, currency)}
                                        </div>
                                        {diffFromPrimary !== null && cumVal > 0 && (
                                          <div
                                            className={cn(
                                              "text-[10px] font-semibold",
                                              diffFromPrimary <= 0
                                                ? "text-emerald-600"
                                                : "text-rose-600"
                                            )}
                                          >
                                            {primaryMonth?.shortMonth} is{" "}
                                            {diffFromPrimary <= 0 ? "lower by " : "higher by "}
                                            {formatCompact(Math.abs(diffFromPrimary), currency)}
                                          </div>
                                        )}
                                      </>
                                    ) : (
                                      <span className="text-[11px] italic text-slate-400">
                                        {showProjection &&
                                        m.monthKey === primaryMonth?.monthKey &&
                                        dayNum <= m.daysInMonth &&
                                        m.dailyAvg > 0
                                          ? `~${formatCompact(
                                              m.paceExpense + m.dailyAvg * (dayNum - currentDay),
                                              currency
                                            )} est.`
                                          : "Upcoming"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }}
                  />

                  {/* Vertical "Today" checkpoint marker when comparing in-progress current month */}
                  {primaryIncludesCurrentMonth && (
                    <ReferenceLine
                      x={String(currentDay)}
                      stroke="#10b981"
                      strokeDasharray="3 3"
                      strokeOpacity={0.65}
                      label={{
                        value: `Day ${currentDay} · Today`,
                        position: "insideTopRight",
                        fill: "#059669",
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    />
                  )}

                  {/* Render older comparison months first so Primary Month sits crisply on top */}
                  {[...visibleMonths].reverse().map((m) => {
                    const isPrimary = m.monthKey === primaryMonth?.monthKey;
                    const isDimmed = hoveredMonth !== null && hoveredMonth !== m.monthKey;
                    const isHighlighted = hoveredMonth === m.monthKey;
                    const strokeW = isHighlighted ? 3.5 : isPrimary ? 3 : 2.25;
                    const opacity = isDimmed ? 0.22 : 1;
                    const endDay = m.isCurrent ? currentDay : m.daysInMonth;

                    if (isPrimary) {
                      return (
                        <Area
                          key={m.monthKey}
                          type="monotone"
                          dataKey={`cum_${m.monthKey}`}
                          name={m.label}
                          stroke={m.color}
                          strokeWidth={strokeW}
                          strokeOpacity={opacity}
                          fill={`url(#cumFill_${m.monthKey})`}
                          fillOpacity={isDimmed ? 0.2 : 1}
                          connectNulls={false}
                          isAnimationActive={false}
                          activeDot={{ r: 5, strokeWidth: 2, stroke: "#ffffff", fill: m.color }}
                          dot={(dotProps) => {
                            const { cx, cy, payload } = dotProps as {
                              cx?: number;
                              cy?: number;
                              payload?: { dayNum?: number };
                            };
                            if (
                              typeof cx !== "number" ||
                              typeof cy !== "number" ||
                              payload?.dayNum !== endDay
                            ) {
                              return <g key={`empty-${payload?.dayNum ?? 0}`} />;
                            }
                            return (
                              <g key={`endpoint-${m.monthKey}`}>
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={8}
                                  fill={m.color}
                                  fillOpacity={0.22}
                                />
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={4.5}
                                  fill={m.color}
                                  stroke="#ffffff"
                                  strokeWidth={2}
                                />
                              </g>
                            );
                          }}
                        />
                      );
                    }

                    return (
                      <Line
                        key={m.monthKey}
                        type="monotone"
                        dataKey={`cum_${m.monthKey}`}
                        name={m.label}
                        stroke={m.color}
                        strokeWidth={strokeW}
                        strokeOpacity={opacity}
                        strokeDasharray={m.palette.dash}
                        dot={false}
                        activeDot={{ r: 4.5, strokeWidth: 2, stroke: "#ffffff", fill: m.color }}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    );
                  })}

                  {/* Optional projected trajectory line for current in-progress primary month */}
                  {primaryIncludesCurrentMonth &&
                    showProjection &&
                    primaryMonth &&
                    !hiddenMonths.includes(primaryMonth.monthKey) &&
                    primaryMonth.dailyAvg > 0 && (
                      <Line
                        type="monotone"
                        dataKey={`proj_${primaryMonth.monthKey}`}
                        name={`${primaryMonth.label} Projected`}
                        stroke={primaryMonth.color}
                        strokeWidth={1.75}
                        strokeDasharray="2 4"
                        strokeOpacity={0.55}
                        dot={false}
                        activeDot={false}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    )}
                </ComposedChart>
              </ResponsiveContainer>
            )}

            {chartLens === "daily" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={daySeriesData}
                  margin={{ top: 14, right: 12, left: -8, bottom: 4 }}
                  barGap={2}
                >
                  <CartesianGrid strokeDasharray="4 4" stroke="#eef2f6" vertical={false} />
                  <XAxis
                    dataKey="day"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    ticks={["1", "4", "7", "10", "13", "16", "19", "22", "25", "28", "31"]}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tickFormatter={(v) =>
                      Number(v) === 0 ? "0" : formatCompact(Number(v), currency)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9", opacity: 0.6 }}
                    content={({ active, label }) => {
                      if (!active || !label) return null;
                      const dayNum = Number(label);
                      return (
                        <div className="min-w-[200px] rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-xl">
                          <div className="mb-2 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                            Day {dayNum} Daily Spend
                          </div>
                          <div className="space-y-1.5">
                            {visibleMonths.map((m) => {
                              const isFuture = m.isCurrent && dayNum > currentDay;
                              const amt =
                                !isFuture && dayNum <= m.daysInMonth
                                  ? m.dailyExpenses[dayNum - 1]
                                  : null;
                              return (
                                <div
                                  key={m.monthKey}
                                  className="flex items-center justify-between gap-4"
                                >
                                  <span className="flex items-center gap-1.5 font-medium text-slate-700">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: m.color }}
                                    />
                                    {m.label}
                                  </span>
                                  <span className="font-bold tabular-nums text-slate-900">
                                    {amt !== null ? formatMoney(amt, currency) : "—"}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  {visibleMonths.map((m) => (
                    <Bar
                      key={m.monthKey}
                      dataKey={`daily_${m.monthKey}`}
                      name={m.label}
                      fill={m.color}
                      fillOpacity={hoveredMonth && hoveredMonth !== m.monthKey ? 0.25 : 0.9}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={14}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}

            {chartLens === "cashflow" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cashflowComparisonData}
                  margin={{ top: 14, right: 16, left: -8, bottom: 4 }}
                  barGap={6}
                >
                  <CartesianGrid strokeDasharray="4 4" stroke="#eef2f6" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#94a3b8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                    tickFormatter={(v) =>
                      Number(v) === 0 ? "0" : formatCompact(Number(v), currency)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9", opacity: 0.55 }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0]?.payload as
                        | { income: number; expenses: number; net: number }
                        | undefined;
                      if (!row) return null;
                      return (
                        <div className="min-w-[210px] rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl">
                          <div className="mb-2 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                            {label} Cashflow Summary
                          </div>
                          <div className="space-y-1.5 tabular-nums">
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-slate-600">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                Income
                              </span>
                              <span className="font-bold text-slate-900">
                                {formatMoney(row.income, currency)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="flex items-center gap-1.5 text-slate-600">
                                <span className="h-2 w-2 rounded-full bg-rose-500" />
                                Expenses
                              </span>
                              <span className="font-bold text-slate-900">
                                {formatMoney(row.expenses, currency)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1.5">
                              <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                                <span className="h-2 w-2 rounded-full bg-slate-900" />
                                Net Balance
                              </span>
                              <span
                                className={cn(
                                  "font-extrabold",
                                  row.net >= 0 ? "text-emerald-600" : "text-rose-600"
                                )}
                              >
                                {formatMoney(row.net, currency)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="income"
                    name="Income"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#f43f5e"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="net"
                    name="Net Balance"
                    fill="#1e293b"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Interactive Legend Footer (Matching Reference Image Style, Expanded for Multi-Month) */}
          {chartLens !== "cashflow" ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-100 pt-3.5 text-xs">
              {monthsData.map((m, idx) => {
                const isHidden = hiddenMonths.includes(m.monthKey);
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => handleToggleVisibility(m.monthKey)}
                    onMouseEnter={() => setHoveredMonth(m.monthKey)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg px-2 py-1 transition cursor-pointer hover:bg-slate-50",
                      isHidden && "opacity-40 line-through"
                    )}
                  >
                    {idx === 0 ? (
                      <span
                        className="h-1 w-5 rounded-full"
                        style={{ backgroundColor: m.color }}
                      />
                    ) : (
                      <span
                        className="w-5 border-t-2 border-dashed"
                        style={{ borderColor: m.color }}
                      />
                    )}
                    <span className="font-semibold text-slate-700">{m.label}</span>
                    <span className="tabular-nums text-slate-400">
                      ({formatCompact(m.totalExpense, currency)})
                    </span>
                  </button>
                );
              })}

              {primaryIncludesCurrentMonth && showProjection && chartLens === "cumulative" && (
                <span className="inline-flex items-center gap-2 px-2 py-1 text-slate-400">
                  <span className="w-4 border-t-2 border-dotted border-emerald-500" />
                  <span>Projected pace</span>
                </span>
              )}
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-6 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-2 font-medium">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Total Income
              </span>
              <span className="inline-flex items-center gap-2 font-medium">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                Total Expenses
              </span>
              <span className="inline-flex items-center gap-2 font-medium">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-800" />
                Net Savings
              </span>
            </div>
          )}
        </div>

        {/* ================= SIDE-BY-SIDE MONTH SCORECARDS ================= */}
        <div
          className={cn(
            "grid gap-4",
            monthsData.length === 1
              ? "grid-cols-1"
              : monthsData.length === 2
              ? "sm:grid-cols-2"
              : monthsData.length === 3
              ? "lg:grid-cols-3"
              : "sm:grid-cols-2 xl:grid-cols-4"
          )}
        >
          {monthsData.map((m, idx) => {
            const priorMonth = monthsData[idx + 1];
            const usePace = effectiveBasis === "pace" && primaryMonth?.isCurrent;
            const headlineSpend = usePace ? m.paceExpense : m.totalExpense;
            const barWidthPct = Math.min(100, (headlineSpend / maxMonthDisplaySpend) * 100);

            let vsPriorPct: number | null = null;
            let vsPriorLabel = "";
            if (priorMonth) {
              const priorVal =
                m.isCurrent || usePace
                  ? priorMonth.cumulativeByDay[
                      Math.min(
                        m.isCurrent ? currentDay : paceDayCutoff,
                        priorMonth.daysInMonth
                      ) - 1
                    ] ?? 0
                  : priorMonth.totalExpense;
              const curVal = m.isCurrent || usePace ? m.paceExpense : m.totalExpense;
              if (priorVal > 0) {
                vsPriorPct = ((curVal - priorVal) / priorVal) * 100;
                vsPriorLabel =
                  m.isCurrent || usePace
                    ? `vs ${priorMonth.shortMonth} (1–${Math.min(
                        currentDay,
                        priorMonth.daysInMonth
                      )})`
                    : `vs ${priorMonth.shortMonth}`;
              }
            }

            return (
              <div
                key={m.monthKey}
                onMouseEnter={() => setHoveredMonth(m.monthKey)}
                onMouseLeave={() => setHoveredMonth(null)}
                className={cn(
                  "relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 transition-all",
                  hoveredMonth === m.monthKey
                    ? "border-slate-300 shadow-md -translate-y-0.5"
                    : "border-slate-200/90 shadow-2xs"
                )}
              >
                <div
                  className="absolute inset-x-0 top-0 h-1.5"
                  style={{ backgroundColor: m.color }}
                />

                <div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: m.color }}
                      />
                      <span className="text-sm font-bold text-slate-900">{m.longLabel}</span>
                    </div>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10px] font-bold",
                        m.palette.pillBg,
                        m.palette.pillText,
                        m.palette.pillBorder
                      )}
                    >
                      {m.isCurrent ? `Day ${currentDay}/${m.daysInMonth}` : `${m.txCount} txs`}
                    </span>
                  </div>

                  {/* Primary value + secondary full-month note when viewing same-period pace */}
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                        {formatMoney(headlineSpend, currency)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {usePace
                          ? m.isCurrent
                            ? `Spent in days 1–${currentDay}`
                            : `Days 1–${m.clampedCutoff} · Full month: ${formatMoney(
                                m.totalExpense,
                                currency
                              )}`
                          : `${m.txCount} recorded expense${m.txCount === 1 ? "" : "s"}`}
                      </p>
                    </div>

                    {vsPriorPct !== null && (
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                          vsPriorPct <= 0
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        )}
                      >
                        {vsPriorPct <= 0 ? (
                          <ArrowDownRight className="h-3 w-3" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3" />
                        )}
                        {vsPriorPct > 0 ? "+" : ""}
                        {vsPriorPct.toFixed(1)}%{" "}
                        <span className="ml-0.5 font-medium opacity-80">{vsPriorLabel}</span>
                      </span>
                    )}
                  </div>

                  {/* Relative Spend Magnitude Bar */}
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${headlineSpend > 0 ? Math.max(4, barWidthPct) : 0}%`,
                        backgroundColor: m.color,
                      }}
                    />
                  </div>
                </div>

                {/* Bottom Metrics Grid */}
                <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs">
                  <div className="rounded-xl bg-slate-50/80 px-2.5 py-2">
                    <span className="text-[10px] font-medium text-slate-400">Daily Pace</span>
                    <p className="mt-0.5 font-bold tabular-nums text-slate-800">
                      {formatMoney(Math.round(m.dailyAvg), currency)}
                      <span className="text-[10px] font-normal text-slate-400">/d</span>
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-50/80 px-2.5 py-2">
                    <span className="text-[10px] font-medium text-slate-400">Net Savings</span>
                    <p
                      className={cn(
                        "mt-0.5 font-bold tabular-nums",
                        m.net >= 0 ? "text-emerald-600" : "text-rose-600"
                      )}
                    >
                      {formatCompact(m.net, currency)}
                    </p>
                  </div>

                  <div className="col-span-2 flex items-center justify-between rounded-xl bg-slate-50/80 px-2.5 py-2">
                    <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <Wallet className="h-3 w-3 text-slate-400" />
                      Income:{" "}
                      <strong className="font-semibold tabular-nums text-slate-800">
                        {formatCompact(m.totalIncome, currency)}
                      </strong>
                    </span>
                    <span className="max-w-[130px] truncate text-[11px] font-semibold text-slate-700">
                      Top: {m.topCategory ? m.topCategory.category : "—"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ================= CATEGORY-BY-CATEGORY MULTI-MONTH BREAKDOWN ================= */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Where Spending Changed Across Categories
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {effectiveBasis === "pace" && primaryMonth?.isCurrent
                  ? `Comparing Days 1–${currentDay} spend per category across ${monthsData
                      .map((m) => m.shortMonth)
                      .join(", ")}`
                  : `Full-month category comparison across ${monthsData
                      .map((m) => m.label)
                      .join(", ")}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCategoryView("bars")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer",
                    categoryView === "bars"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  <span>Easy Compare</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryView("chart")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer",
                    categoryView === "chart"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  <BarChart2 className="h-3.5 w-3.5" />
                  <span>Column Chart</span>
                </button>
              </div>
            </div>
          </div>

          {categoryView === "bars" ? (
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {categoryRows.slice(0, 8).map((row) => {
                const hasAnySpend = row.values.some((v) => v.amount > 0);
                return (
                  <div
                    key={row.category}
                    className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 transition hover:border-slate-200 hover:bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-2xs"
                          style={{ backgroundColor: row.color }}
                        >
                          <CategoryIcon category={row.category} className="h-4 w-4 text-white" />
                        </span>
                        <span className="text-xs font-bold text-slate-800">{row.category}</span>
                      </div>

                      {row.deltaPct !== null && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                            row.deltaPct <= 0
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-rose-50 text-rose-700"
                          )}
                        >
                          {row.deltaPct <= 0 ? (
                            <TrendingDown className="h-3 w-3" />
                          ) : (
                            <TrendingUp className="h-3 w-3" />
                          )}
                          {row.deltaPct > 0 ? "+" : ""}
                          {row.deltaPct.toFixed(0)}% vs {monthsData[1]?.shortMonth}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {row.values.map((v) => {
                        const widthPct = hasAnySpend
                          ? Math.min(100, (v.amount / row.maxSingleValue) * 100)
                          : 0;
                        return (
                          <div
                            key={v.monthKey}
                            className="grid grid-cols-[64px_1fr_auto] items-center gap-2.5 text-[11px]"
                          >
                            <span className="truncate font-semibold text-slate-500">
                              {v.label}
                            </span>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-200/70">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${v.amount > 0 ? Math.max(4, widthPct) : 0}%`,
                                  backgroundColor: v.color,
                                }}
                              />
                            </div>
                            <span
                              className={cn(
                                "w-20 text-right font-bold tabular-nums",
                                v.amount > 0 ? "text-slate-800" : "text-slate-400"
                              )}
                            >
                              {formatMoney(v.amount, currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryRows.map((r) => r.chartRow)}
                  margin={{ top: 10, right: 10, left: -10, bottom: 28 }}
                  barGap={3}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="category"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) =>
                      Number(v) === 0 ? "0" : formatCompact(Number(v), currency)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9", opacity: 0.6 }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div className="min-w-[190px] rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-xl">
                          <div className="mb-2 border-b border-slate-100 pb-1.5 font-bold text-slate-900">
                            {label}
                          </div>
                          <div className="space-y-1.5">
                            {monthsData.map((m) => {
                              const entry = payload.find((p) => p.dataKey === m.monthKey);
                              const val = Number(entry?.value ?? 0);
                              return (
                                <div
                                  key={m.monthKey}
                                  className="flex items-center justify-between gap-4"
                                >
                                  <span className="flex items-center gap-1.5 font-medium text-slate-700">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: m.color }}
                                    />
                                    {m.label}
                                  </span>
                                  <span className="font-bold tabular-nums text-slate-900">
                                    {formatMoney(val, currency)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }}
                  />
                  {monthsData.map((m) => (
                    <Bar
                      key={m.monthKey}
                      dataKey={m.monthKey}
                      name={m.label}
                      fill={m.color}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
