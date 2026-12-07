"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  PiggyBank,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipValueType,
} from "recharts";
import { CategoryIcon } from "@/components/category-icon";
import { PaymentBadge } from "@/components/dashboard/payment-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  CURRENCY_SYMBOLS,
  daysUntil,
  formatCompact,
  formatDate,
  formatMoney,
  monthKey,
  todayISO,
  toISODate,
} from "@/lib/format";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  CATEGORY_COLORS,
  type Category,
  type IncomeSource,
  type PaymentMethod,
} from "@/types";

type ReportMode = "all" | "monthly" | "yearly" | "custom";
type LedgerTab = "all" | "expenses" | "income";
type SortMode = "date_desc" | "date_asc" | "amount_desc" | "amount_asc";
type ChartView = "monthly" | "daily";

type UnifiedLedgerRow = {
  uid: string;
  id: string;
  kind: "expense" | "income";
  date: string;
  createdAt: string;
  title: string;
  categoryOrSource: string;
  category?: Category;
  source?: IncomeSource;
  paymentMethod?: PaymentMethod;
  notes?: string;
  tags?: string[];
  recurringLabel?: string;
  amount: number;
};

const SOURCE_COLORS: Record<IncomeSource, string> = {
  Salary: "#10b981",
  Freelancing: "#0ea5e9",
  Business: "#6366f1",
  Bonus: "#f59e0b",
  Investment: "#8b5cf6",
  "Other Income": "#14b8a6",
};

const tooltipStyle = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "0.75rem",
  fontSize: "12px",
  color: "#0f172a",
  boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)",
  padding: "8px 12px",
};

function formatMonthLong(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function formatMonthShort(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

function daysInMonthFromKey(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

function previousMonthKey(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function inclusiveDayCount(startISO: string, endISO: string) {
  const a = new Date(startISO + "T00:00:00").getTime();
  const b = new Date(endISO + "T00:00:00").getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 1;
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1);
}

function escapeCSV(val: string | number | undefined | null) {
  const str = val == null ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHTML(val: string | number | undefined | null) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function ReportsPage() {
  const { expenses, income, budgets, bills, goals, settings, loading } = useStore();
  const { toast } = useToast();

  const currency = settings.currency;
  const currencySymbol = CURRENCY_SYMBOLS[currency];
  const today = todayISO();
  const currentYM = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  // Scope controls — default to "all" so the user immediately sees ALL website data + monthly breakdown
  const [mode, setMode] = useState<ReportMode>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYM);
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return toISODate(d);
  });
  const [customTo, setCustomTo] = useState<string>(today);
  const [chartView, setChartView] = useState<ChartView>("monthly");

  // Ledger controls
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<string>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("date_desc");
  const [showAllLedger, setShowAllLedger] = useState(false);

  // Discover all months & years present across the entire database
  const { allDataMonths, selectableMonths, selectableYears } = useMemo(() => {
    const dataMonthSet = new Set<string>();
    expenses.forEach((e) => dataMonthSet.add(e.date.slice(0, 7)));
    income.forEach((i) => dataMonthSet.add(i.date.slice(0, 7)));
    budgets.forEach((b) => dataMonthSet.add(b.month));

    const sortedDataMonths = Array.from(dataMonthSet).sort().reverse();

    const navMonthSet = new Set<string>(dataMonthSet);
    navMonthSet.add(currentYM);
    const now = new Date();
    for (let idx = 0; idx < 12; idx++) {
      const d = new Date(now.getFullYear(), now.getMonth() - idx, 1);
      navMonthSet.add(monthKey(d));
    }
    const sortedSelectableMonths = Array.from(navMonthSet).sort().reverse();

    const yearSet = new Set<string>([currentYear]);
    sortedSelectableMonths.forEach((m) => yearSet.add(m.slice(0, 4)));
    const sortedYears = Array.from(yearSet).sort().reverse();

    return {
      allDataMonths: sortedDataMonths,
      selectableMonths: sortedSelectableMonths,
      selectableYears: sortedYears,
    };
  }, [expenses, income, budgets, currentYM, currentYear]);

  const normalizedCustomRange = useMemo(() => {
    if (customFrom <= customTo) {
      return { from: customFrom, to: customTo };
    }
    return { from: customTo, to: customFrom };
  }, [customFrom, customTo]);

  // Scope description & filtering
  const scopeLabel = useMemo(() => {
    if (mode === "all") {
      if (allDataMonths.length === 0) return "All Data • Complete Website Statement";
      const oldest = allDataMonths[allDataMonths.length - 1];
      const newest = allDataMonths[0];
      return oldest === newest
        ? `All Data • ${formatMonthLong(newest)}`
        : `All Data • ${formatMonthShort(oldest)} – ${formatMonthShort(newest)}`;
    }
    if (mode === "monthly") return `Monthly Statement • ${formatMonthLong(selectedMonth)}`;
    if (mode === "yearly") return `Annual Statement • ${selectedYear}`;
    return `Custom Statement • ${formatDate(normalizedCustomRange.from)} – ${formatDate(
      normalizedCustomRange.to
    )}`;
  }, [mode, allDataMonths, selectedMonth, selectedYear, normalizedCustomRange]);

  const scopedData = useMemo(() => {
    const inDateScope = (isoDate: string) => {
      if (mode === "all") return true;
      if (mode === "monthly") return isoDate.slice(0, 7) === selectedMonth;
      if (mode === "yearly") return isoDate.slice(0, 4) === selectedYear;
      return isoDate >= normalizedCustomRange.from && isoDate <= normalizedCustomRange.to;
    };

    const inMonthScope = (ym: string) => {
      if (mode === "all") return true;
      if (mode === "monthly") return ym === selectedMonth;
      if (mode === "yearly") return ym.slice(0, 4) === selectedYear;
      const fromYM = normalizedCustomRange.from.slice(0, 7);
      const toYM = normalizedCustomRange.to.slice(0, 7);
      return ym >= fromYM && ym <= toYM;
    };

    const filteredExpenses = expenses.filter((e) => inDateScope(e.date));
    const filteredIncome = income.filter((i) => inDateScope(i.date));
    const filteredBudgets = budgets.filter((b) => inMonthScope(b.month));

    return {
      expenses: filteredExpenses,
      income: filteredIncome,
      budgets: filteredBudgets,
    };
  }, [expenses, income, budgets, mode, selectedMonth, selectedYear, normalizedCustomRange]);

  // Exact Month-by-Month Master Breakdown across ALL website data (or scoped year)
  const monthlyStatementRows = useMemo(() => {
    // Build maps keyed by yyyy-MM across ALL records so the monthly table is always 100% accurate
    const monthSet = new Set<string>();
    expenses.forEach((e) => monthSet.add(e.date.slice(0, 7)));
    income.forEach((i) => monthSet.add(i.date.slice(0, 7)));
    budgets.forEach((b) => monthSet.add(b.month));

    if (mode === "yearly") {
      // Include active months in that year
      Array.from(monthSet).forEach((m) => {
        if (!m.startsWith(selectedYear)) monthSet.delete(m);
      });
    } else if (mode === "custom") {
      const fromYM = normalizedCustomRange.from.slice(0, 7);
      const toYM = normalizedCustomRange.to.slice(0, 7);
      Array.from(monthSet).forEach((m) => {
        if (m < fromYM || m > toYM) monthSet.delete(m);
      });
    }

    const months = Array.from(monthSet).sort().reverse();

    return months.map((ym) => {
      const mExpenses = expenses.filter((e) => {
        if (e.date.slice(0, 7) !== ym) return false;
        if (mode === "custom") {
          return e.date >= normalizedCustomRange.from && e.date <= normalizedCustomRange.to;
        }
        return true;
      });
      const mIncome = income.filter((i) => {
        if (i.date.slice(0, 7) !== ym) return false;
        if (mode === "custom") {
          return i.date >= normalizedCustomRange.from && i.date <= normalizedCustomRange.to;
        }
        return true;
      });
      const mBudgets = budgets.filter((b) => b.month === ym);

      const incomeSum = mIncome.reduce((acc, i) => acc + i.amount, 0);
      const expenseSum = mExpenses.reduce((acc, e) => acc + e.amount, 0);
      const net = incomeSum - expenseSum;
      const savingsRate = incomeSum > 0 ? (net / incomeSum) * 100 : null;

      const budgetCap = mBudgets.reduce((acc, b) => acc + b.limit, 0);
      const budgetedCategories = new Set(mBudgets.map((b) => b.category));
      const budgetedSpend = mExpenses
        .filter((e) => budgetedCategories.has(e.category))
        .reduce((acc, e) => acc + e.amount, 0);

      // Top expense category in this month
      const catTotals = new Map<Category, number>();
      mExpenses.forEach((e) => {
        catTotals.set(e.category, (catTotals.get(e.category) ?? 0) + e.amount);
      });
      let topCategory: { category: Category; amount: number } | null = null;
      catTotals.forEach((amt, cat) => {
        if (!topCategory || amt > topCategory.amount) {
          topCategory = { category: cat, amount: amt };
        }
      });

      return {
        month: ym,
        label: formatMonthLong(ym),
        shortLabel: formatMonthShort(ym),
        expenseCount: mExpenses.length,
        incomeCount: mIncome.length,
        totalRecords: mExpenses.length + mIncome.length,
        income: incomeSum,
        expenses: expenseSum,
        net,
        savingsRate,
        budgetCount: mBudgets.length,
        budgetCap,
        budgetedSpend,
        topCategory: topCategory as { category: Category; amount: number } | null,
      };
    });
  }, [expenses, income, budgets, mode, selectedYear, normalizedCustomRange]);

  // Core KPI calculations with strict reconciliation
  const kpis = useMemo(() => {
    const totalIncome = scopedData.income.reduce((s, i) => s + i.amount, 0);
    const totalExpenses = scopedData.expenses.reduce((s, e) => s + e.amount, 0);
    const netSavings = totalIncome - totalExpenses;
    const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : null;
    const expenseToIncomeRatio = totalIncome > 0 ? (totalExpenses / totalIncome) * 100 : null;

    // Active months count for averages
    const activeExpMonthSet = new Set(scopedData.expenses.map((e) => e.date.slice(0, 7)));
    const activeAnyMonthSet = new Set([
      ...scopedData.expenses.map((e) => e.date.slice(0, 7)),
      ...scopedData.income.map((i) => i.date.slice(0, 7)),
    ]);
    const activeMonthsCount = Math.max(1, activeAnyMonthSet.size);
    const avgMonthlyExpense =
      activeExpMonthSet.size > 0 ? totalExpenses / activeExpMonthSet.size : 0;
    const avgMonthlyIncome =
      activeAnyMonthSet.size > 0 ? totalIncome / activeMonthsCount : 0;
    const avgExpenseTicket =
      scopedData.expenses.length > 0 ? totalExpenses / scopedData.expenses.length : 0;

    // Daily average & apples-to-apples prior period comparison
    let dailyAvg = 0;
    let dailyAvgBasis = "";
    let expenseComparison: {
      pct: number | null;
      diff: number;
      label: string;
    } | null = null;
    let incomeComparison: {
      pct: number | null;
      diff: number;
      label: string;
    } | null = null;

    if (mode === "monthly") {
      const isCurrent = selectedMonth === currentYM;
      const totalDaysInSelected = daysInMonthFromKey(selectedMonth);
      const elapsedDays = isCurrent
        ? Math.min(Number(today.slice(8, 10)), totalDaysInSelected)
        : totalDaysInSelected;
      dailyAvg = elapsedDays > 0 ? totalExpenses / elapsedDays : 0;
      dailyAvgBasis = isCurrent
        ? `${elapsedDays}d elapsed`
        : `${totalDaysInSelected}d month`;

      const prevYM = previousMonthKey(selectedMonth);
      const prevMaxDays = daysInMonthFromKey(prevYM);
      const clampedCutoff = isCurrent ? Math.min(elapsedDays, prevMaxDays) : prevMaxDays;

      const prevExpenses = expenses
        .filter((e) => {
          if (e.date.slice(0, 7) !== prevYM) return false;
          if (isCurrent) {
            const day = Number(e.date.slice(8, 10));
            return day <= clampedCutoff;
          }
          return true;
        })
        .reduce((s, e) => s + e.amount, 0);

      const prevIncome = income
        .filter((i) => i.date.slice(0, 7) === prevYM)
        .reduce((s, i) => s + i.amount, 0);

      const compSuffix = isCurrent
        ? `vs ${formatMonthShort(prevYM)} (days 1–${clampedCutoff})`
        : `vs ${formatMonthShort(prevYM)}`;

      expenseComparison = {
        pct: prevExpenses > 0 ? ((totalExpenses - prevExpenses) / prevExpenses) * 100 : null,
        diff: totalExpenses - prevExpenses,
        label: compSuffix,
      };
      incomeComparison = {
        pct: prevIncome > 0 ? ((totalIncome - prevIncome) / prevIncome) * 100 : null,
        diff: totalIncome - prevIncome,
        label: `vs ${formatMonthShort(prevYM)}`,
      };
    } else if (mode === "custom") {
      const days = inclusiveDayCount(normalizedCustomRange.from, normalizedCustomRange.to);
      dailyAvg = totalExpenses / days;
      dailyAvgBasis = `${days}d range`;

      const startDate = new Date(normalizedCustomRange.from + "T00:00:00");
      const prevEnd = new Date(startDate);
      prevEnd.setDate(prevEnd.getDate() - 1);
      const prevStart = new Date(prevEnd);
      prevStart.setDate(prevStart.getDate() - (days - 1));
      const prevFromISO = toISODate(prevStart);
      const prevToISO = toISODate(prevEnd);

      const prevExp = expenses
        .filter((e) => e.date >= prevFromISO && e.date <= prevToISO)
        .reduce((s, e) => s + e.amount, 0);
      expenseComparison = {
        pct: prevExp > 0 ? ((totalExpenses - prevExp) / prevExp) * 100 : null,
        diff: totalExpenses - prevExp,
        label: `vs prior ${days}d`,
      };
    } else if (mode === "yearly") {
      const prevYear = String(Number(selectedYear) - 1);
      const prevExp = expenses
        .filter((e) => e.date.slice(0, 4) === prevYear)
        .reduce((s, e) => s + e.amount, 0);
      const prevInc = income
        .filter((i) => i.date.slice(0, 4) === prevYear)
        .reduce((s, i) => s + i.amount, 0);
      if (prevExp > 0) {
        expenseComparison = {
          pct: ((totalExpenses - prevExp) / prevExp) * 100,
          diff: totalExpenses - prevExp,
          label: `vs ${prevYear}`,
        };
      }
      if (prevInc > 0) {
        incomeComparison = {
          pct: ((totalIncome - prevInc) / prevInc) * 100,
          diff: totalIncome - prevInc,
          label: `vs ${prevYear}`,
        };
      }
    }

    // Exact Budget reconciliation: match each Budget strictly to scoped expenses in (b.month, b.category)
    const expByMonthAndCat = new Map<string, number>();
    scopedData.expenses.forEach((e) => {
      const key = `${e.date.slice(0, 7)}::${e.category}`;
      expByMonthAndCat.set(key, (expByMonthAndCat.get(key) ?? 0) + e.amount);
    });

    const budgetRows = scopedData.budgets
      .map((b) => {
        const spent = expByMonthAndCat.get(`${b.month}::${b.category}`) ?? 0;
        const remaining = b.limit - spent;
        const pct = b.limit > 0 ? (spent / b.limit) * 100 : 0;
        return {
          ...b,
          spent,
          remaining,
          pct,
          isOver: spent > b.limit,
        };
      })
      .sort((a, b) => {
        if (a.month !== b.month) return b.month.localeCompare(a.month);
        return b.pct - a.pct;
      });

    const totalBudgetLimit = budgetRows.reduce((s, b) => s + b.limit, 0);
    const totalBudgetedSpend = budgetRows.reduce((s, b) => s + b.spent, 0);
    const budgetsWithinLimit = budgetRows.filter((b) => !b.isOver).length;
    const budgetedKeySet = new Set(scopedData.budgets.map((b) => `${b.month}::${b.category}`));
    const unbudgetedSpend = scopedData.expenses
      .filter((e) => !budgetedKeySet.has(`${e.date.slice(0, 7)}::${e.category}`))
      .reduce((s, e) => s + e.amount, 0);

    // Website-wide Goals summary
    const totalGoalTarget = goals.reduce((s, g) => s + g.target, 0);
    const totalGoalSaved = goals.reduce((s, g) => s + g.saved, 0);
    const totalGoalRemaining = goals.reduce((s, g) => s + Math.max(0, g.target - g.saved), 0);
    const goalProgressPct = totalGoalTarget > 0 ? (totalGoalSaved / totalGoalTarget) * 100 : 0;
    const completedGoals = goals.filter((g) => g.target > 0 && g.saved >= g.target).length;

    // Website-wide Bills summary
    const unpaidBills = bills.filter((b) => !b.paid);
    const paidBills = bills.filter((b) => b.paid);
    const unpaidBillsTotal = unpaidBills.reduce((s, b) => s + b.amount, 0);
    const paidBillsTotal = paidBills.reduce((s, b) => s + b.amount, 0);
    const overdueBillsCount = unpaidBills.filter((b) => daysUntil(b.dueDate) < 0).length;
    const dueSoonBillsCount = unpaidBills.filter((b) => {
      const d = daysUntil(b.dueDate);
      return d >= 0 && d <= 7;
    }).length;

    return {
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRate,
      expenseToIncomeRatio,
      activeMonthsCount: activeAnyMonthSet.size,
      activeExpMonthsCount: activeExpMonthSet.size,
      avgMonthlyExpense,
      avgMonthlyIncome,
      avgExpenseTicket,
      dailyAvg,
      dailyAvgBasis,
      expenseComparison,
      incomeComparison,
      budgetRows,
      totalBudgetLimit,
      totalBudgetedSpend,
      budgetsWithinLimit,
      unbudgetedSpend,
      totalGoalTarget,
      totalGoalSaved,
      totalGoalRemaining,
      goalProgressPct,
      completedGoals,
      unpaidBills,
      paidBills,
      unpaidBillsTotal,
      paidBillsTotal,
      overdueBillsCount,
      dueSoonBillsCount,
    };
  }, [
    scopedData,
    expenses,
    income,
    goals,
    bills,
    mode,
    selectedMonth,
    selectedYear,
    currentYM,
    today,
    normalizedCustomRange,
  ]);

  // Complete Breakdowns: Categories, Income Sources, Payment Methods
  const breakdowns = useMemo(() => {
    // 1. Expenses by Category
    const catMap = new Map<Category, { category: Category; amount: number; count: number }>();
    scopedData.expenses.forEach((e) => {
      const prev = catMap.get(e.category) ?? { category: e.category, amount: 0, count: 0 };
      prev.amount += e.amount;
      prev.count += 1;
      catMap.set(e.category, prev);
    });
    const byCategory = Array.from(catMap.values())
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        share: kpis.totalExpenses > 0 ? (item.amount / kpis.totalExpenses) * 100 : 0,
        avg: item.count > 0 ? item.amount / item.count : 0,
        color: CATEGORY_COLORS[item.category] ?? "#64748b",
      }));

    // 2. Income by Source
    const srcMap = new Map<IncomeSource, { source: IncomeSource; amount: number; count: number }>();
    scopedData.income.forEach((i) => {
      const prev = srcMap.get(i.source) ?? { source: i.source, amount: 0, count: 0 };
      prev.amount += i.amount;
      prev.count += 1;
      srcMap.set(i.source, prev);
    });
    const bySource = Array.from(srcMap.values())
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        share: kpis.totalIncome > 0 ? (item.amount / kpis.totalIncome) * 100 : 0,
        avg: item.count > 0 ? item.amount / item.count : 0,
        color: SOURCE_COLORS[item.source] ?? "#10b981",
      }));

    // 3. Expenses by Payment Method
    const payMap = new Map<
      PaymentMethod,
      { method: PaymentMethod; amount: number; count: number }
    >();
    scopedData.expenses.forEach((e) => {
      const prev = payMap.get(e.paymentMethod) ?? {
        method: e.paymentMethod,
        amount: 0,
        count: 0,
      };
      prev.amount += e.amount;
      prev.count += 1;
      payMap.set(e.paymentMethod, prev);
    });
    const byPayment = Array.from(payMap.values())
      .sort((a, b) => b.amount - a.amount)
      .map((item) => ({
        ...item,
        share: kpis.totalExpenses > 0 ? (item.amount / kpis.totalExpenses) * 100 : 0,
        avg: item.count > 0 ? item.amount / item.count : 0,
      }));

    return { byCategory, bySource, byPayment };
  }, [scopedData, kpis.totalExpenses, kpis.totalIncome]);

  // Chart series: Monthly Cashflow Series (chronological) & Daily Cashflow Series (for selected month / custom range)
  const monthlyChartSeries = useMemo(() => {
    return [...monthlyStatementRows]
      .reverse()
      .map((r) => ({
        month: r.month,
        label: r.shortLabel,
        Income: r.income,
        Expenses: r.expenses,
        "Net Savings": r.net,
      }));
  }, [monthlyStatementRows]);

  const dailyChartSeries = useMemo(() => {
    const targetMonth = mode === "monthly" ? selectedMonth : currentYM;
    const daysCount = daysInMonthFromKey(targetMonth);
    const expMap = new Map<string, number>();
    const incMap = new Map<string, number>();

    expenses.forEach((e) => {
      if (e.date.slice(0, 7) === targetMonth) {
        expMap.set(e.date, (expMap.get(e.date) ?? 0) + e.amount);
      }
    });
    income.forEach((i) => {
      if (i.date.slice(0, 7) === targetMonth) {
        incMap.set(i.date, (incMap.get(i.date) ?? 0) + i.amount);
      }
    });

    let cumulativeExp = 0;
    const points: {
      date: string;
      day: string;
      Income: number;
      Expenses: number;
      "Cumulative Spend": number;
    }[] = [];

    for (let d = 1; d <= daysCount; d++) {
      const dd = String(d).padStart(2, "0");
      const iso = `${targetMonth}-${dd}`;
      const dayExp = expMap.get(iso) ?? 0;
      const dayInc = incMap.get(iso) ?? 0;
      cumulativeExp += dayExp;
      points.push({
        date: iso,
        day: dd,
        Income: dayInc,
        Expenses: dayExp,
        "Cumulative Spend": cumulativeExp,
      });
    }
    return { targetMonth, points };
  }, [mode, selectedMonth, currentYM, expenses, income]);

  const effectiveChartView: ChartView =
    mode === "monthly" ? chartView : monthlyChartSeries.length > 0 ? chartView : "daily";

  // Unified Master Ledger (All Cashflow + Expenses + Income)
  const unifiedLedger = useMemo(() => {
    const rows: UnifiedLedgerRow[] = [];

    if (ledgerTab === "all" || ledgerTab === "expenses") {
      scopedData.expenses.forEach((e) => {
        rows.push({
          uid: `exp-${e.id}`,
          id: e.id,
          kind: "expense",
          date: e.date,
          createdAt: e.createdAt,
          title: e.title,
          categoryOrSource: e.category,
          category: e.category,
          paymentMethod: e.paymentMethod,
          notes: e.notes,
          tags: e.tags,
          recurringLabel: e.recurring ? e.recurring.frequency : undefined,
          amount: e.amount,
        });
      });
    }

    if (ledgerTab === "all" || ledgerTab === "income") {
      scopedData.income.forEach((i) => {
        rows.push({
          uid: `inc-${i.id}`,
          id: i.id,
          kind: "income",
          date: i.date,
          createdAt: i.createdAt,
          title: i.notes?.trim() ? i.notes.trim() : `${i.source} Income`,
          categoryOrSource: i.source,
          source: i.source,
          notes: i.notes,
          amount: i.amount,
        });
      });
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = rows.filter((r) => {
      if (categoryFilter !== "ALL") {
        if (r.categoryOrSource !== categoryFilter) return false;
      }
      if (paymentFilter !== "ALL") {
        if (r.kind !== "expense" || r.paymentMethod !== paymentFilter) return false;
      }
      if (q) {
        const hay = [
          r.title,
          r.categoryOrSource,
          r.paymentMethod ?? "",
          r.notes ?? "",
          ...(r.tags ?? []),
          r.date,
          String(r.amount),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortMode === "date_desc") {
        return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
      }
      if (sortMode === "date_asc") {
        return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt);
      }
      if (sortMode === "amount_desc") {
        return b.amount - a.amount || b.date.localeCompare(a.date);
      }
      return a.amount - b.amount || b.date.localeCompare(a.date);
    });

    const inflow = filtered
      .filter((r) => r.kind === "income")
      .reduce((s, r) => s + r.amount, 0);
    const outflow = filtered
      .filter((r) => r.kind === "expense")
      .reduce((s, r) => s + r.amount, 0);

    return {
      rows: filtered,
      inflow,
      outflow,
      net: inflow - outflow,
    };
  }, [scopedData, ledgerTab, categoryFilter, paymentFilter, searchQuery, sortMode]);

  const hasActiveLedgerFilters =
    searchQuery.trim() !== "" ||
    categoryFilter !== "ALL" ||
    paymentFilter !== "ALL" ||
    ledgerTab !== "all";

  const visibleLedgerRows = showAllLedger
    ? unifiedLedger.rows
    : unifiedLedger.rows.slice(0, 30);

  // Month & Year steppers
  const stepMonth = (dir: -1 | 1) => {
    const idx = selectableMonths.indexOf(selectedMonth);
    if (idx === -1) return;
    // selectableMonths is newest-first, so -1 (older) is idx + 1, +1 (newer) is idx - 1
    const nextIdx = dir === -1 ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < selectableMonths.length) {
      setSelectedMonth(selectableMonths[nextIdx]);
    }
  };

  const stepYear = (dir: -1 | 1) => {
    const idx = selectableYears.indexOf(selectedYear);
    if (idx === -1) return;
    const nextIdx = dir === -1 ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < selectableYears.length) {
      setSelectedYear(selectableYears[nextIdx]);
    }
  };

  const applyCustomPreset = (days: number | "ytd") => {
    const end = new Date();
    if (days === "ytd") {
      setCustomFrom(`${end.getFullYear()}-01-01`);
      setCustomTo(toISODate(end));
      return;
    }
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setCustomFrom(toISODate(start));
    setCustomTo(toISODate(end));
  };

  // Export handlers (100% real data across every section)
  const handleExportMasterCSV = () => {
    const lines: string[] = [];
    lines.push(
      [
        "FINTRACK MASTER FINANCIAL REPORT",
        escapeCSV(scopeLabel),
        `Generated: ${today}`,
        `Currency: ${currency}`,
      ].join(",")
    );
    lines.push("");

    lines.push("EXECUTIVE SUMMARY");
    lines.push("Metric,Value,Details");
    lines.push(
      `Total Income,${kpis.totalIncome},${escapeCSV(`${scopedData.income.length} entries`)}`
    );
    lines.push(
      `Total Expenses,${kpis.totalExpenses},${escapeCSV(
        `${scopedData.expenses.length} transactions`
      )}`
    );
    lines.push(
      `Net Savings,${kpis.netSavings},${escapeCSV(
        kpis.savingsRate !== null ? `${kpis.savingsRate.toFixed(1)}% savings rate` : "No income"
      )}`
    );
    lines.push(
      `Budget Caps (In Scope),${kpis.totalBudgetLimit},${escapeCSV(
        `Budgeted spend: ${kpis.totalBudgetedSpend} | Unbudgeted spend: ${kpis.unbudgetedSpend}`
      )}`
    );
    lines.push(
      `Savings Goals,${kpis.totalGoalSaved},${escapeCSV(
        `Target: ${kpis.totalGoalTarget} (${kpis.goalProgressPct.toFixed(1)}%)`
      )}`
    );
    lines.push(
      `Unpaid Bills,${kpis.unpaidBillsTotal},${escapeCSV(
        `${kpis.unpaidBills.length} unpaid / ${bills.length} total bills`
      )}`
    );
    lines.push("");

    lines.push("MONTH-BY-MONTH STATEMENT");
    lines.push(
      "Month,Income Entries,Expense Count,Income,Expenses,Net Savings,Savings Rate %,Budget Cap,Top Category"
    );
    monthlyStatementRows.forEach((m) => {
      lines.push(
        [
          escapeCSV(m.label),
          m.incomeCount,
          m.expenseCount,
          m.income,
          m.expenses,
          m.net,
          m.savingsRate !== null ? m.savingsRate.toFixed(1) : "",
          m.budgetCap,
          escapeCSV(
            m.topCategory ? `${m.topCategory.category} (${m.topCategory.amount})` : "None"
          ),
        ].join(",")
      );
    });
    lines.push("");

    lines.push("EXPENSES BY CATEGORY");
    lines.push("Category,Transactions,Amount,Share %,Average Ticket");
    breakdowns.byCategory.forEach((c) => {
      lines.push(
        [
          escapeCSV(c.category),
          c.count,
          c.amount,
          c.share.toFixed(2),
          c.avg.toFixed(2),
        ].join(",")
      );
    });
    lines.push("");

    lines.push("INCOME BY SOURCE");
    lines.push("Source,Entries,Amount,Share %");
    breakdowns.bySource.forEach((s) => {
      lines.push([escapeCSV(s.source), s.count, s.amount, s.share.toFixed(2)].join(","));
    });
    lines.push("");

    lines.push("EXPENSES BY PAYMENT METHOD");
    lines.push("Payment Method,Transactions,Amount,Share %");
    breakdowns.byPayment.forEach((p) => {
      lines.push([escapeCSV(p.method), p.count, p.amount, p.share.toFixed(2)].join(","));
    });
    lines.push("");

    lines.push("BUDGET COMPLIANCE");
    lines.push("Month,Category,Budget Limit,Actual Spent,Remaining,Utilization %");
    kpis.budgetRows.forEach((b) => {
      lines.push(
        [
          b.month,
          escapeCSV(b.category),
          b.limit,
          b.spent,
          b.remaining,
          b.pct.toFixed(1),
        ].join(",")
      );
    });
    lines.push("");

    lines.push("SAVINGS GOALS");
    lines.push("Goal,Saved,Target,Remaining,Funded %,Deadline");
    goals.forEach((g) => {
      const pct = g.target > 0 ? ((g.saved / g.target) * 100).toFixed(1) : "0.0";
      lines.push(
        [
          escapeCSV(g.title),
          g.saved,
          g.target,
          Math.max(0, g.target - g.saved),
          pct,
          g.deadline ?? "",
        ].join(",")
      );
    });
    lines.push("");

    lines.push("BILLS & OBLIGATIONS");
    lines.push("Title,Provider,Amount,Frequency,Due Date,Status");
    bills.forEach((b) => {
      lines.push(
        [
          escapeCSV(b.title),
          escapeCSV(b.provider ?? ""),
          b.amount,
          b.frequency,
          b.dueDate,
          b.paid ? "Paid" : "Unpaid",
        ].join(",")
      );
    });
    lines.push("");

    lines.push("COMPLETE CASHFLOW LEDGER");
    lines.push("Date,Type,Description,Category / Source,Payment Method,Amount,Notes");
    const allSorted = [
      ...scopedData.expenses.map((e) => ({
        date: e.date,
        type: "Expense",
        title: e.title,
        cat: e.category,
        pay: e.paymentMethod,
        amount: -e.amount,
        notes: e.notes ?? "",
      })),
      ...scopedData.income.map((i) => ({
        date: i.date,
        type: "Income",
        title: i.notes?.trim() || `${i.source} Income`,
        cat: i.source,
        pay: "—",
        amount: i.amount,
        notes: i.notes ?? "",
      })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    allSorted.forEach((r) => {
      lines.push(
        [
          r.date,
          r.type,
          escapeCSV(r.title),
          escapeCSV(r.cat),
          escapeCSV(r.pay),
          r.amount,
          escapeCSV(r.notes),
        ].join(",")
      );
    });

    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const slug =
      mode === "all"
        ? "all-data"
        : mode === "monthly"
          ? selectedMonth
          : mode === "yearly"
            ? selectedYear
            : `${normalizedCustomRange.from}_to_${normalizedCustomRange.to}`;
    a.download = `fintrack-master-report-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Master CSV exported", type: "success" });
  };

  const handleExportExcel = () => {
    const monthlyRowsHtml = monthlyStatementRows
      .map(
        (m) => `<tr>
          <td>${escapeHTML(m.label)}</td>
          <td>${m.incomeCount}</td>
          <td>${m.expenseCount}</td>
          <td>${m.income}</td>
          <td>${m.expenses}</td>
          <td>${m.net}</td>
          <td>${m.savingsRate !== null ? `${m.savingsRate.toFixed(1)}%` : "—"}</td>
          <td>${m.budgetCap}</td>
          <td>${escapeHTML(m.topCategory ? `${m.topCategory.category} (${m.topCategory.amount})` : "—")}</td>
        </tr>`
      )
      .join("");

    const ledgerRowsHtml = [
      ...scopedData.expenses.map((e) => ({
        date: e.date,
        type: "Expense",
        title: e.title,
        cat: e.category,
        pay: e.paymentMethod,
        amount: -e.amount,
        notes: e.notes ?? "",
      })),
      ...scopedData.income.map((i) => ({
        date: i.date,
        type: "Income",
        title: i.notes?.trim() || `${i.source} Income`,
        cat: i.source,
        pay: "—",
        amount: i.amount,
        notes: i.notes ?? "",
      })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(
        (r) => `<tr>
          <td>${escapeHTML(r.date)}</td>
          <td>${escapeHTML(r.type)}</td>
          <td>${escapeHTML(r.title)}</td>
          <td>${escapeHTML(r.cat)}</td>
          <td>${escapeHTML(r.pay)}</td>
          <td>${r.amount}</td>
          <td>${escapeHTML(r.notes)}</td>
        </tr>`
      )
      .join("");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body>
      <h2>FinTrack Master Financial Report — ${escapeHTML(scopeLabel)}</h2>
      <p>Account: ${escapeHTML(settings.name)} (${escapeHTML(settings.email)}) | Currency: ${escapeHTML(currency)} | Generated: ${escapeHTML(today)}</p>
      <h3>Executive Summary</h3>
      <table border="1" cellspacing="0" cellpadding="4">
        <tr><th>Total Income</th><th>Total Expenses</th><th>Net Savings</th><th>Savings Rate</th><th>Budget Limit</th><th>Goals Saved / Target</th></tr>
        <tr>
          <td>${kpis.totalIncome}</td>
          <td>${kpis.totalExpenses}</td>
          <td>${kpis.netSavings}</td>
          <td>${kpis.savingsRate !== null ? `${kpis.savingsRate.toFixed(1)}%` : "—"}</td>
          <td>${kpis.totalBudgetLimit}</td>
          <td>${kpis.totalGoalSaved} / ${kpis.totalGoalTarget}</td>
        </tr>
      </table>
      <h3>Month-by-Month Statement</h3>
      <table border="1" cellspacing="0" cellpadding="4">
        <tr><th>Month</th><th>Income Count</th><th>Expense Count</th><th>Income</th><th>Expenses</th><th>Net Savings</th><th>Savings Rate</th><th>Budget Cap</th><th>Top Category</th></tr>
        ${monthlyRowsHtml}
      </table>
      <h3>Complete Cashflow Ledger</h3>
      <table border="1" cellspacing="0" cellpadding="4">
        <tr><th>Date</th><th>Type</th><th>Description</th><th>Category / Source</th><th>Payment Method</th><th>Amount</th><th>Notes</th></tr>
        ${ledgerRowsHtml}
      </table>
    </body></html>`;

    const blob = new Blob(["\uFEFF" + html], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fintrack-master-report-${today}.xls`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Excel workbook exported", type: "success" });
  };

  const handleCopySummary = async () => {
    const topCat = breakdowns.byCategory[0];
    const lines = [
      `FinTrack Financial Statement (${scopeLabel})`,
      `Account: ${settings.name || "User"} • Currency: ${currency}`,
      `----------------------------------------`,
      `Total Income:   ${formatMoney(kpis.totalIncome, currency)} (${scopedData.income.length} entries)`,
      `Total Expenses: ${formatMoney(kpis.totalExpenses, currency)} (${scopedData.expenses.length} txs)`,
      `Net Savings:    ${kpis.netSavings >= 0 ? "+" : ""}${formatMoney(kpis.netSavings, currency)}${
        kpis.savingsRate !== null ? ` (${kpis.savingsRate.toFixed(1)}% savings rate)` : ""
      }`,
      topCat
        ? `Top Category:   ${topCat.category} — ${formatMoney(topCat.amount, currency)} (${topCat.share.toFixed(1)}%)`
        : `Top Category:   None`,
      `Budgets:        ${formatMoney(kpis.totalBudgetedSpend, currency)} spent of ${formatMoney(
        kpis.totalBudgetLimit,
        currency
      )} budgeted (${kpis.budgetRows.length} caps)`,
      `Savings Goals:  ${formatMoney(kpis.totalGoalSaved, currency)} / ${formatMoney(
        kpis.totalGoalTarget,
        currency
      )} (${kpis.goalProgressPct.toFixed(1)}%)`,
      `Bills Status:   ${kpis.unpaidBills.length} unpaid (${formatMoney(
        kpis.unpaidBillsTotal,
        currency
      )}) • ${kpis.paidBills.length} paid`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast({ title: "Executive summary copied to clipboard", type: "success" });
    } catch {
      toast({ title: "Could not copy summary", type: "error" });
    }
  };

  // Monthly table grand totals (exact sum of displayed rows)
  const monthlyTableTotals = useMemo(() => {
    const incCount = monthlyStatementRows.reduce((s, r) => s + r.incomeCount, 0);
    const expCount = monthlyStatementRows.reduce((s, r) => s + r.expenseCount, 0);
    const incSum = monthlyStatementRows.reduce((s, r) => s + r.income, 0);
    const expSum = monthlyStatementRows.reduce((s, r) => s + r.expenses, 0);
    const net = incSum - expSum;
    const rate = incSum > 0 ? (net / incSum) * 100 : null;
    const budgetCap = monthlyStatementRows.reduce((s, r) => s + r.budgetCap, 0);
    const budgetCount = monthlyStatementRows.reduce((s, r) => s + r.budgetCount, 0);
    return { incCount, expCount, incSum, expSum, net, rate, budgetCap, budgetCount };
  }, [monthlyStatementRows]);

  const totalWebsiteRecords =
    expenses.length + income.length + budgets.length + goals.length + bills.length;

  return (
    <div className="space-y-6 pb-10">
      {/* Print-only formal letterhead */}
      <div className="hidden print:block border-b border-slate-300 pb-4 mb-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              FinTrack Official Financial Statement
            </p>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{scopeLabel}</h1>
            <p className="text-xs text-slate-600 mt-1">
              Prepared for {settings.name || "Account Holder"}{" "}
              {settings.email ? `(${settings.email})` : ""} • Currency: {currency} (
              {currencySymbol})
            </p>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>Generated on {formatDate(today)}</p>
            <p>{totalWebsiteRecords} total database records</p>
          </div>
        </div>
      </div>

      {/* Top Executive Banner & Export Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-2xs print:hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <Database className="h-3.5 w-3.5" />
                Master Financial Report
              </span>
              <Badge variant="outline" className="text-xs font-medium text-slate-600 bg-slate-50">
                {scopeLabel}
              </Badge>
              {loading && (
                <Badge variant="info" className="text-xs">
                  Syncing live data...
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Complete Website Data & Monthly Statement
            </h1>
            <p className="text-sm text-slate-500">
              Every record reconciled in one place —{" "}
              <span className="font-semibold text-slate-700">{expenses.length}</span> expenses,{" "}
              <span className="font-semibold text-slate-700">{income.length}</span> income entries,{" "}
              <span className="font-semibold text-slate-700">{budgets.length}</span> budgets,{" "}
              <span className="font-semibold text-slate-700">{goals.length}</span> goals &{" "}
              <span className="font-semibold text-slate-700">{bills.length}</span> bills across{" "}
              <span className="font-semibold text-slate-700">
                {allDataMonths.length} active {allDataMonths.length === 1 ? "month" : "months"}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopySummary}
              className="gap-1.5 text-xs font-semibold"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy Summary
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportMasterCSV}
              className="gap-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5 text-emerald-600" />
              Master CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="gap-1.5 text-xs font-semibold"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-sky-600" />
              Excel (.xls)
            </Button>
            <Button
              size="sm"
              onClick={() => window.print()}
              className="gap-1.5 text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </Button>
          </div>
        </div>

        {/* Scope Selector Toolbar */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 w-fit">
            {(
              [
                { id: "all", label: "All Data (Complete)" },
                { id: "monthly", label: "Monthly Report" },
                { id: "yearly", label: "Yearly Report" },
                { id: "custom", label: "Custom Date Range" },
              ] as { id: ReportMode; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  if (tab.id === "monthly") {
                    setChartView("daily");
                  } else {
                    setChartView("monthly");
                  }
                }}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  mode === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Dynamic Scope Sub-Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {mode === "all" && allDataMonths.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 mr-1">
                  Quick jump to month:
                </span>
                {allDataMonths.slice(0, 6).map((ym) => (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => {
                      setSelectedMonth(ym);
                      setMode("monthly");
                      setChartView("daily");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800 transition-colors cursor-pointer"
                  >
                    <Calendar className="h-3 w-3 text-slate-400" />
                    {formatMonthShort(ym)}
                  </button>
                ))}
              </div>
            )}

            {mode === "monthly" && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => stepMonth(-1)}
                    disabled={
                      selectableMonths.indexOf(selectedMonth) === selectableMonths.length - 1
                    }
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                    title="Previous month"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    aria-label="Select report month"
                    className="bg-transparent px-2.5 py-1 text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
                  >
                    {selectableMonths.map((ym) => {
                      const hasData = allDataMonths.includes(ym);
                      return (
                        <option key={ym} value={ym}>
                          {formatMonthLong(ym)}
                          {hasData ? " •" : ""}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={() => stepMonth(1)}
                    disabled={selectableMonths.indexOf(selectedMonth) <= 0}
                    className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                    title="Next month"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {allDataMonths.slice(0, 5).map((ym) => (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => setSelectedMonth(ym)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                      selectedMonth === ym
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    )}
                  >
                    {formatMonthShort(ym)}
                  </button>
                ))}
              </div>
            )}

            {mode === "yearly" && (
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
                <button
                  type="button"
                  onClick={() => stepYear(-1)}
                  disabled={selectableYears.indexOf(selectedYear) === selectableYears.length - 1}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                  title="Previous year"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  aria-label="Select report year"
                  className="bg-transparent px-3 py-1 text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
                >
                  {selectableYears.map((y) => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => stepYear(1)}
                  disabled={selectableYears.indexOf(selectedYear) <= 0}
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                  title="Next year"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {mode === "custom" && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500">From</span>
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => e.target.value && setCustomFrom(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                  <span className="text-xs font-medium text-slate-500">to</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => e.target.value && setCustomTo(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { label: "7D", val: 7 },
                      { label: "30D", val: 30 },
                      { label: "90D", val: 90 },
                      { label: "YTD", val: "ytd" },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyCustomPreset(p.val)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 1: 6-Pillar Executive KPI Grid (Income, Expenses, Net Balance, Budgets, Goals, Bills) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {/* 1. Total Income */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Income
                </p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {formatMoney(kpis.totalIncome, currency)}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              <span className="font-medium text-slate-600">
                {scopedData.income.length}{" "}
                {scopedData.income.length === 1 ? "entry" : "entries"}
                {mode === "all" || mode === "yearly"
                  ? ` • ${formatMoney(Math.round(kpis.avgMonthlyIncome), currency)}/mo avg`
                  : breakdowns.bySource[0]
                    ? ` • Top: ${breakdowns.bySource[0].source}`
                    : ""}
              </span>
              {kpis.incomeComparison && kpis.incomeComparison.pct !== null ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 font-semibold",
                    kpis.incomeComparison.pct >= 0 ? "text-emerald-600" : "text-rose-600"
                  )}
                >
                  {kpis.incomeComparison.pct >= 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5" />
                  )}
                  {Math.abs(kpis.incomeComparison.pct).toFixed(1)}%{" "}
                  <span className="font-normal text-slate-400 ml-0.5">
                    {kpis.incomeComparison.label}
                  </span>
                </span>
              ) : (
                <Link
                  href="/dashboard/income"
                  className="font-semibold text-emerald-600 hover:text-emerald-700 print:hidden"
                >
                  Income →
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 2. Total Expenses */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Expenses
                </p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums text-slate-900">
                  {formatMoney(kpis.totalExpenses, currency)}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 border border-rose-100">
                <TrendingDown className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              <span className="font-medium text-slate-600">
                {scopedData.expenses.length} txs •{" "}
                {mode === "monthly" || mode === "custom"
                  ? `${formatMoney(Math.round(kpis.dailyAvg), currency)}/day (${kpis.dailyAvgBasis})`
                  : `${formatMoney(Math.round(kpis.avgMonthlyExpense), currency)}/mo avg`}
              </span>
              {kpis.expenseComparison && kpis.expenseComparison.pct !== null ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 font-semibold",
                    kpis.expenseComparison.pct <= 0 ? "text-emerald-600" : "text-rose-600"
                  )}
                >
                  {kpis.expenseComparison.pct > 0 ? (
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowDownRight className="h-3.5 w-3.5" />
                  )}
                  {Math.abs(kpis.expenseComparison.pct).toFixed(1)}%{" "}
                  <span className="font-normal text-slate-400 ml-0.5">
                    {kpis.expenseComparison.label}
                  </span>
                </span>
              ) : (
                <span className="text-slate-500 tabular-nums">
                  Avg/tx: {formatMoney(Math.round(kpis.avgExpenseTicket), currency)}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 3. Net Balance / Savings */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Net Balance (Income − Spend)
                </p>
                <p
                  className={cn(
                    "mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums",
                    kpis.netSavings >= 0 ? "text-emerald-600" : "text-rose-600"
                  )}
                >
                  {kpis.netSavings >= 0 ? "+" : ""}
                  {formatMoney(kpis.netSavings, currency)}
                </p>
              </div>
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                  kpis.netSavings >= 0
                    ? "bg-emerald-50 text-emerald-600 border-emerald-100"
                    : "bg-rose-50 text-rose-600 border-rose-100"
                )}
              >
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              {kpis.savingsRate !== null ? (
                <>
                  <span className="font-semibold text-slate-700">
                    Savings rate:{" "}
                    <span
                      className={cn(
                        "tabular-nums",
                        kpis.savingsRate >= 0 ? "text-emerald-600" : "text-rose-600"
                      )}
                    >
                      {kpis.savingsRate.toFixed(1)}%
                    </span>
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    Spent {kpis.expenseToIncomeRatio?.toFixed(1)}% of income
                  </span>
                </>
              ) : (
                <span className="text-slate-500">No income recorded in this period</span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 4. Budgets Compliance */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Budget Caps ({kpis.budgetRows.length})
                </p>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                  {kpis.totalBudgetLimit > 0 ? (
                    <>
                      {formatMoney(kpis.totalBudgetedSpend, currency)}
                      <span className="text-sm font-medium text-slate-400">
                        {" "}
                        / {formatMoney(kpis.totalBudgetLimit, currency)}
                      </span>
                    </>
                  ) : (
                    "No caps set"
                  )}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 border border-sky-100">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              {kpis.budgetRows.length > 0 ? (
                <>
                  <span className="font-medium text-slate-600">
                    {kpis.budgetsWithinLimit} of {kpis.budgetRows.length} within limit
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    Unbudgeted: {formatMoney(kpis.unbudgetedSpend, currency)}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-500">No monthly budgets in this scope</span>
                  <Link
                    href="/dashboard/budgets"
                    className="font-semibold text-sky-600 hover:text-sky-700 print:hidden"
                  >
                    Set budgets →
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 5. Savings Goals Portfolio */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Savings Goals ({goals.length})
                </p>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                  {goals.length > 0 ? (
                    <>
                      {formatMoney(kpis.totalGoalSaved, currency)}
                      <span className="text-sm font-medium text-slate-400">
                        {" "}
                        / {formatCompact(kpis.totalGoalTarget, currency)}
                      </span>
                    </>
                  ) : (
                    formatMoney(0, currency)
                  )}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 border border-violet-100">
                <Target className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              {goals.length > 0 ? (
                <>
                  <span className="font-semibold text-violet-700 tabular-nums">
                    {kpis.goalProgressPct.toFixed(1)}% funded ({kpis.completedGoals}/
                    {goals.length} done)
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    Left: {formatMoney(kpis.totalGoalRemaining, currency)}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-500">No savings goals created yet</span>
                  <Link
                    href="/dashboard/goals"
                    className="font-semibold text-violet-600 hover:text-violet-700 print:hidden"
                  >
                    Create goal →
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 6. Bills & Recurring Obligations */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Bills & Reminders ({bills.length})
                </p>
                <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                  {bills.length > 0
                    ? `${formatMoney(kpis.unpaidBillsTotal, currency)} due`
                    : "0 active bills"}
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-100">
                <Receipt className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs">
              {bills.length > 0 ? (
                <>
                  <span className="font-medium text-slate-600">
                    {kpis.unpaidBills.length} unpaid • {kpis.paidBills.length} paid (
                    {formatMoney(kpis.paidBillsTotal, currency)})
                  </span>
                  {kpis.overdueBillsCount > 0 ? (
                    <Badge variant="danger">{kpis.overdueBillsCount} overdue</Badge>
                  ) : kpis.dueSoonBillsCount > 0 ? (
                    <Badge variant="warning">{kpis.dueSoonBillsCount} due in 7d</Badge>
                  ) : (
                    <Badge variant="success">All clear</Badge>
                  )}
                </>
              ) : (
                <>
                  <span className="text-slate-500">No unpaid or scheduled bills</span>
                  <Link
                    href="/dashboard/bills"
                    className="font-semibold text-amber-600 hover:text-amber-700 print:hidden"
                  >
                    Manage bills →
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SECTION 2: Cashflow Visualization + Complete Month-by-Month Master Statement */}
      <Card className="border-slate-200/80 bg-white shadow-2xs">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <CardTitle className="text-base sm:text-lg font-bold text-slate-900">
              {effectiveChartView === "monthly"
                ? "Monthly Income, Expenses & Net Savings"
                : `Daily Cashflow & Cumulative Spend (${formatMonthLong(
                    dailyChartSeries.targetMonth
                  )})`}
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              {effectiveChartView === "monthly"
                ? "Complete month-by-month performance across your recorded financial history"
                : "Day-by-day income, spending bars, and running cumulative spend curve"}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 w-fit print:hidden">
            <button
              type="button"
              onClick={() => setChartView("monthly")}
              className={cn(
                "rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer",
                effectiveChartView === "monthly"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              Monthly Trend
            </button>
            <button
              type="button"
              onClick={() => setChartView("daily")}
              className={cn(
                "rounded-lg px-3 py-1 text-xs font-semibold transition-all cursor-pointer",
                effectiveChartView === "daily"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              Daily ({formatMonthShort(dailyChartSeries.targetMonth)})
            </button>
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-6">
          {/* Chart */}
          <div className="h-72 w-full">
            {effectiveChartView === "monthly" ? (
              monthlyChartSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={monthlyChartSeries}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatCompact(v, currency)}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      axisLine={false}
                      tickLine={false}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(
                        val: TooltipValueType | undefined,
                        name: string | number | undefined
                      ) => [formatMoney(Number(val ?? 0), currency), String(name ?? "")]}
                    />
                    <Bar
                      dataKey="Income"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={40}
                    />
                    <Bar
                      dataKey="Expenses"
                      fill="#f43f5e"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={40}
                    />
                    <Line
                      type="monotone"
                      dataKey="Net Savings"
                      stroke="#0f172a"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#0f172a", strokeWidth: 2, stroke: "#ffffff" }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400">
                  No monthly cashflow records available yet.
                </div>
              )
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={dailyChartSeries.points}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatCompact(v, currency)}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(label) =>
                      formatDate(`${dailyChartSeries.targetMonth}-${String(label)}`)
                    }
                    formatter={(
                      val: TooltipValueType | undefined,
                      name: string | number | undefined
                    ) => [formatMoney(Number(val ?? 0), currency), String(name ?? "")]}
                  />
                  <Bar
                    dataKey="Income"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                  <Bar
                    dataKey="Expenses"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                  <Line
                    type="monotone"
                    dataKey="Cumulative Spend"
                    stroke="#0284c7"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Chart Legend */}
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              Expenses
            </span>
            {effectiveChartView === "monthly" ? (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="h-0.5 w-4 bg-slate-900 inline-block" />
                Net Savings (Income − Expenses)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="h-0.5 w-4 bg-sky-600 inline-block" />
                Cumulative Monthly Spend
              </span>
            )}
          </div>

          {/* Complete Month-by-Month Master Table */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Month-by-Month Master Breakdown ({monthlyStatementRows.length}{" "}
                  {monthlyStatementRows.length === 1 ? "Month" : "Months"})
                </h3>
                <p className="text-xs text-slate-500">
                  Click any month to inspect its dedicated monthly statement, or switch back to All
                  Data anytime.
                </p>
              </div>
              {mode === "monthly" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMode("all");
                    setChartView("monthly");
                  }}
                  className="h-7 text-xs gap-1 print:hidden"
                >
                  <RotateCcw className="h-3 w-3" />
                  Show All Months Combined
                </Button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/90">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-3 py-3">Records</th>
                    <th className="px-3 py-3 text-right">Income</th>
                    <th className="px-3 py-3 text-right">Expenses</th>
                    <th className="px-3 py-3 text-right">Net Savings</th>
                    <th className="px-3 py-3 text-right">Savings Rate</th>
                    <th className="px-3 py-3">Budgets</th>
                    <th className="px-3 py-3">Top Expense Category</th>
                    <th className="px-4 py-3 text-right print:hidden">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {monthlyStatementRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-400">
                        No monthly transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    monthlyStatementRows.map((row) => {
                      const isSelectedMonth = mode === "monthly" && selectedMonth === row.month;
                      const isCurrent = row.month === currentYM;
                      return (
                        <tr
                          key={row.month}
                          className={cn(
                            "transition-colors hover:bg-slate-50/80",
                            isSelectedMonth && "bg-emerald-50/50"
                          )}
                        >
                          <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span>{row.label}</span>
                              {isCurrent && (
                                <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                                  Current
                                </span>
                              )}
                              {isSelectedMonth && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 print:hidden">
                                  Viewing
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                            {row.expenseCount} exp • {row.incomeCount} inc
                          </td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                            {formatMoney(row.income, currency)}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                            {formatMoney(row.expenses, currency)}
                          </td>
                          <td
                            className={cn(
                              "px-3 py-3 text-right font-bold tabular-nums whitespace-nowrap",
                              row.net >= 0 ? "text-emerald-600" : "text-rose-600"
                            )}
                          >
                            {row.net >= 0 ? "+" : ""}
                            {formatMoney(row.net, currency)}
                          </td>
                          <td className="px-3 py-3 text-right whitespace-nowrap">
                            {row.savingsRate !== null ? (
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                                  row.savingsRate >= 20
                                    ? "bg-emerald-50 text-emerald-700"
                                    : row.savingsRate >= 0
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-rose-50 text-rose-700"
                                )}
                              >
                                {row.savingsRate.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs whitespace-nowrap">
                            {row.budgetCount > 0 ? (
                              <span className="font-medium text-slate-700 tabular-nums">
                                {formatMoney(row.budgetedSpend, currency)} /{" "}
                                {formatMoney(row.budgetCap, currency)}
                              </span>
                            ) : (
                              <span className="text-slate-400">No cap</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs whitespace-nowrap">
                            {row.topCategory ? (
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                <span
                                  className="h-2 w-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor:
                                      CATEGORY_COLORS[row.topCategory.category] ?? "#64748b",
                                  }}
                                />
                                {row.topCategory.category}{" "}
                                <span className="text-slate-400 tabular-nums">
                                  ({formatMoney(row.topCategory.amount, currency)})
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                            {isSelectedMonth ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setMode("all");
                                  setChartView("monthly");
                                }}
                                className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                All Data
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMonth(row.month);
                                  setMode("monthly");
                                  setChartView("daily");
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer"
                              >
                                View
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {monthlyStatementRows.length > 0 && (
                  <tfoot className="bg-slate-50 border-t-2 border-slate-200 text-xs font-bold text-slate-900">
                    <tr>
                      <td className="px-4 py-3">
                        Grand Total ({monthlyStatementRows.length}{" "}
                        {monthlyStatementRows.length === 1 ? "month" : "months"})
                      </td>
                      <td className="px-3 py-3 tabular-nums text-slate-600">
                        {monthlyTableTotals.expCount} exp • {monthlyTableTotals.incCount} inc
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-emerald-700">
                        {formatMoney(monthlyTableTotals.incSum, currency)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-900">
                        {formatMoney(monthlyTableTotals.expSum, currency)}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-3 text-right tabular-nums",
                          monthlyTableTotals.net >= 0 ? "text-emerald-600" : "text-rose-600"
                        )}
                      >
                        {monthlyTableTotals.net >= 0 ? "+" : ""}
                        {formatMoney(monthlyTableTotals.net, currency)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {monthlyTableTotals.rate !== null
                          ? `${monthlyTableTotals.rate.toFixed(1)}%`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-slate-700">
                        {monthlyTableTotals.budgetCount > 0
                          ? `${monthlyTableTotals.budgetCount} caps (${formatMoney(
                              monthlyTableTotals.budgetCap,
                              currency
                            )})`
                          : "—"}
                      </td>
                      <td className="px-3 py-3 text-slate-500 font-medium">
                        Reconciled 100%
                      </td>
                      <td className="px-4 py-3 print:hidden" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 3: Complete Breakdowns — Expenses by Category, Income by Source, Expenses by Payment Channel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Card A: Expenses by Category */}
        <Card className="border-slate-200/80 bg-white shadow-2xs flex flex-col">
          <CardHeader className="border-b border-slate-100 pb-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Expenses by Category
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  {breakdowns.byCategory.length} active{" "}
                  {breakdowns.byCategory.length === 1 ? "category" : "categories"} • Click row to
                  filter ledger
                </p>
              </div>
              <Badge variant="secondary" className="tabular-nums font-semibold">
                {formatMoney(kpis.totalExpenses, currency)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
            {breakdowns.byCategory.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No expenses recorded in this period.
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {/* Compact Donut + Top Highlight */}
                  <div className="flex items-center gap-4 rounded-xl bg-slate-50/80 border border-slate-100 p-3">
                    <div className="h-24 w-24 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={breakdowns.byCategory}
                            dataKey="amount"
                            nameKey="category"
                            innerRadius={26}
                            outerRadius={42}
                            paddingAngle={2}
                            stroke="none"
                          >
                            {breakdowns.byCategory.map((c) => (
                              <Cell key={c.category} fill={c.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={tooltipStyle}
                            formatter={(val: TooltipValueType | undefined) =>
                              formatMoney(Number(val ?? 0), currency)
                            }
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Highest Category
                      </p>
                      <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                        {breakdowns.byCategory[0].category}
                      </p>
                      <p className="text-base font-bold tabular-nums text-slate-900">
                        {formatMoney(breakdowns.byCategory[0].amount, currency)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {breakdowns.byCategory[0].share.toFixed(1)}% of spend (
                        {breakdowns.byCategory[0].count} txs)
                      </p>
                    </div>
                  </div>

                  {/* Full Ranked Category List */}
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {breakdowns.byCategory.map((item) => {
                      const active = categoryFilter === item.category;
                      return (
                        <button
                          key={item.category}
                          type="button"
                          onClick={() => {
                            setCategoryFilter(active ? "ALL" : item.category);
                            setLedgerTab("expenses");
                          }}
                          className={cn(
                            "w-full text-left rounded-xl border p-2.5 transition-all cursor-pointer",
                            active
                              ? "border-emerald-400 bg-emerald-50/50"
                              : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/60"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-2 font-semibold text-slate-800 min-w-0">
                              <span
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                                style={{ backgroundColor: item.color }}
                              >
                                <CategoryIcon category={item.category} className="h-3.5 w-3.5" />
                              </span>
                              <span className="truncate">{item.category}</span>
                              <span className="text-slate-400 font-normal shrink-0">
                                ({item.count})
                              </span>
                            </span>
                            <span className="font-bold tabular-nums text-slate-900 shrink-0">
                              {formatMoney(item.amount, currency)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.max(2, item.share)}%`,
                                  backgroundColor: item.color,
                                }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold tabular-nums text-slate-500 w-11 text-right">
                              {item.share.toFixed(1)}%
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Total ({scopedData.expenses.length} expenses)</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatMoney(kpis.totalExpenses, currency)}
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Card B: Income by Source */}
        <Card className="border-slate-200/80 bg-white shadow-2xs flex flex-col">
          <CardHeader className="border-b border-slate-100 pb-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Income by Source
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  {breakdowns.bySource.length} active{" "}
                  {breakdowns.bySource.length === 1 ? "source" : "sources"} • Click row to filter
                  ledger
                </p>
              </div>
              <Badge variant="success" className="tabular-nums font-semibold">
                {formatMoney(kpis.totalIncome, currency)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
            {breakdowns.bySource.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No income entries recorded in this period.
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  {breakdowns.bySource.map((item) => {
                    const active = categoryFilter === item.source;
                    return (
                      <button
                        key={item.source}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(active ? "ALL" : item.source);
                          setLedgerTab("income");
                        }}
                        className={cn(
                          "w-full text-left rounded-xl border p-3 transition-all cursor-pointer",
                          active
                            ? "border-emerald-400 bg-emerald-50/60"
                            : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/60"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-xs font-bold text-slate-800 truncate">
                              {item.source}
                            </span>
                            <span className="text-xs text-slate-400">
                              ({item.count} {item.count === 1 ? "entry" : "entries"})
                            </span>
                          </div>
                          <span className="text-sm font-bold tabular-nums text-emerald-700 shrink-0">
                            +{formatMoney(item.amount, currency)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(2, item.share)}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span className="text-[11px] font-semibold tabular-nums text-slate-500 w-11 text-right">
                            {item.share.toFixed(1)}%
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                          Average entry: {formatMoney(Math.round(item.avg), currency)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Total ({scopedData.income.length} income entries)</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    +{formatMoney(kpis.totalIncome, currency)}
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Card C: Expenses by Payment Method */}
        <Card className="border-slate-200/80 bg-white shadow-2xs flex flex-col">
          <CardHeader className="border-b border-slate-100 pb-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Payment Channels
                </CardTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  {breakdowns.byPayment.length} payment{" "}
                  {breakdowns.byPayment.length === 1 ? "method" : "methods"} used • Click to filter
                </p>
              </div>
              <CreditCard className="h-4 w-4 text-slate-400" />
            </div>
          </CardHeader>
          <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
            {breakdowns.byPayment.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No payment channel activity in this period.
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  {breakdowns.byPayment.map((item) => {
                    const active = paymentFilter === item.method;
                    return (
                      <button
                        key={item.method}
                        type="button"
                        onClick={() => {
                          setPaymentFilter(active ? "ALL" : item.method);
                          setLedgerTab("expenses");
                        }}
                        className={cn(
                          "w-full text-left rounded-xl border p-3 transition-all cursor-pointer",
                          active
                            ? "border-emerald-400 bg-emerald-50/50"
                            : "border-slate-100 hover:border-slate-200 hover:bg-slate-50/60"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <PaymentBadge method={item.method} />
                            <span className="text-xs text-slate-400">({item.count} txs)</span>
                          </div>
                          <span className="text-sm font-bold tabular-nums text-slate-900">
                            {formatMoney(item.amount, currency)}
                          </span>
                        </div>
                        <div className="mt-2.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-slate-800"
                              style={{ width: `${Math.max(2, item.share)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-semibold tabular-nums text-slate-500 w-11 text-right">
                            {item.share.toFixed(1)}%
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          Avg ticket: {formatMoney(Math.round(item.avg), currency)}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Reconciled across {breakdowns.byPayment.length} channels</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatMoney(kpis.totalExpenses, currency)}
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SECTION 4: Website Modules Detail — Budgets Status, Savings Goals & Bills */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Budgets Compliance Detail */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                Budgets Compliance
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Planned cap vs actual category spend per month
              </p>
            </div>
            <Link
              href="/dashboard/budgets"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 print:hidden"
            >
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            {kpis.budgetRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <ShieldCheck className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">
                  No budgets set for this scope
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Total unbudgeted spend: {formatMoney(kpis.unbudgetedSpend, currency)}
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {kpis.budgetRows.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/50 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: CATEGORY_COLORS[b.category] ?? "#64748b" }}
                          >
                            <CategoryIcon category={b.category} className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {b.category}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatMonthShort(b.month)}
                            </p>
                          </div>
                        </div>
                        <Badge variant={b.isOver ? "danger" : b.pct >= 80 ? "warning" : "success"}>
                          {b.pct.toFixed(0)}%
                        </Badge>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            b.isOver
                              ? "bg-rose-500"
                              : b.pct >= 80
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                          )}
                          style={{ width: `${Math.min(100, b.pct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span className="text-slate-600 font-medium">
                          Spent: {formatMoney(b.spent, currency)} / {formatMoney(b.limit, currency)}
                        </span>
                        <span
                          className={cn(
                            "font-semibold",
                            b.isOver ? "text-rose-600" : "text-emerald-600"
                          )}
                        >
                          {b.isOver
                            ? `${formatMoney(Math.abs(b.remaining), currency)} over`
                            : `${formatMoney(b.remaining, currency)} left`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Reconciliation note so Budgeted + Unbudgeted === Total Expenses */}
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Budgeted categories spend</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatMoney(kpis.totalBudgetedSpend, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Unbudgeted categories/months spend</span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatMoney(kpis.unbudgetedSpend, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200 font-bold text-slate-900">
                    <span>Total Reconciled Expenses</span>
                    <span className="tabular-nums">
                      {formatMoney(kpis.totalBudgetedSpend + kpis.unbudgetedSpend, currency)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Savings Goals Detail */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                Savings Goals Report
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                All active & completed targets across your account
              </p>
            </div>
            <Link
              href="/dashboard/goals"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 print:hidden"
            >
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            {goals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <PiggyBank className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-600">No savings goals yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Add savings targets on the Goals page to track progress here.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {goals.map((g) => {
                  const pct = g.target > 0 ? (g.saved / g.target) * 100 : 0;
                  const remaining = Math.max(0, g.target - g.saved);
                  const daysLeft = g.deadline ? daysUntil(g.deadline) : null;
                  const monthsLeft =
                    daysLeft !== null && daysLeft > 0 ? Math.max(1, daysLeft / 30.44) : null;
                  const monthlyNeeded =
                    monthsLeft && remaining > 0 ? Math.ceil(remaining / monthsLeft) : null;

                  return (
                    <div
                      key={g.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/50 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: g.color || "#10b981" }}
                          />
                          <p className="text-sm font-bold text-slate-900 truncate">{g.title}</p>
                        </div>
                        <Badge variant={pct >= 100 ? "success" : "info"}>
                          {pct.toFixed(1)}%
                        </Badge>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, pct)}%`,
                            backgroundColor: g.color || "#10b981",
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-slate-800">
                          {formatMoney(g.saved, currency)}{" "}
                          <span className="font-normal text-slate-400">
                            of {formatMoney(g.target, currency)}
                          </span>
                        </span>
                        <span className="text-slate-500">
                          {remaining > 0
                            ? `${formatMoney(remaining, currency)} to go`
                            : "Completed"}
                        </span>
                      </div>
                      {(g.deadline || monthlyNeeded) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/60 text-[11px] text-slate-500">
                          {g.deadline && (
                            <span>
                              Target: {formatDate(g.deadline)}
                              {daysLeft !== null &&
                                (daysLeft >= 0
                                  ? ` (${daysLeft}d left)`
                                  : ` (${Math.abs(daysLeft)}d past)`)}
                            </span>
                          )}
                          {monthlyNeeded && (
                            <span className="font-semibold text-slate-700 tabular-nums">
                              Need ~{formatMoney(monthlyNeeded, currency)}/mo
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bills & Subscriptions Detail */}
        <Card className="border-slate-200/80 bg-white shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 pb-3.5">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                Bills & Obligations
              </CardTitle>
              <p className="text-xs text-slate-500 mt-0.5">
                Scheduled bills, due dates & payment status
              </p>
            </div>
            <Link
              href="/dashboard/bills"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 print:hidden"
            >
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            {bills.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">0 bills recorded</p>
                <p className="mt-1 text-xs text-slate-400">
                  You have no pending or recurring bills logged right now.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {[...bills]
                  .sort((a, b) => Number(a.paid) - Number(b.paid) || a.dueDate.localeCompare(b.dueDate))
                  .map((bill) => {
                    const dLeft = daysUntil(bill.dueDate);
                    const isOverdue = !bill.paid && dLeft < 0;
                    return (
                      <div
                        key={bill.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {bill.title}
                            </p>
                            <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {bill.frequency}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Due {formatDate(bill.dueDate)}
                            {bill.provider ? ` • ${bill.provider}` : ""}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-bold tabular-nums text-slate-900">
                            {formatMoney(bill.amount, currency)}
                          </p>
                          {bill.paid ? (
                            <Badge variant="success" className="mt-0.5 text-[10px]">
                              Paid
                            </Badge>
                          ) : isOverdue ? (
                            <Badge variant="danger" className="mt-0.5 text-[10px]">
                              <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />
                              Overdue
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="mt-0.5 text-[10px]">
                              Unpaid
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SECTION 5: Complete Auditable Cashflow Ledger (All Cashflow + Expenses + Income) */}
      <Card className="border-slate-200/80 bg-white shadow-2xs">
        <CardHeader className="border-b border-slate-100 pb-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900">
                  Complete Auditable Transaction Ledger
                </CardTitle>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Every single income and expense entry in {scopeLabel.toLowerCase()}, searchable and
                reconciled to the exact currency unit.
              </p>
            </div>

            {/* Ledger Type Tabs */}
            <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 w-fit print:hidden">
              <button
                type="button"
                onClick={() => setLedgerTab("all")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  ledgerTab === "all"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                All Cashflow ({scopedData.expenses.length + scopedData.income.length})
              </button>
              <button
                type="button"
                onClick={() => setLedgerTab("expenses")}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  ledgerTab === "expenses"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Expenses ({scopedData.expenses.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setLedgerTab("income");
                  setPaymentFilter("ALL");
                }}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  ledgerTab === "income"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                Income ({scopedData.income.length})
              </button>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12 print:hidden">
            <div className="relative lg:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, category, source, payment method, notes, date..."
                className="h-9 pl-9 text-xs"
              />
            </div>

            <div className="lg:col-span-3">
              <div className="relative flex items-center">
                <Filter className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter by category or source"
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                >
                  <option value="ALL">All Categories & Sources</option>
                  {breakdowns.byCategory.length > 0 && (
                    <optgroup label="Expense Categories">
                      {breakdowns.byCategory.map((c) => (
                        <option key={c.category} value={c.category}>
                          {c.category} ({c.count})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {breakdowns.bySource.length > 0 && (
                    <optgroup label="Income Sources">
                      {breakdowns.bySource.map((s) => (
                        <option key={s.source} value={s.source}>
                          {s.source} ({s.count})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </div>

            <div className="lg:col-span-2">
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                disabled={ledgerTab === "income"}
                aria-label="Filter by payment method"
                className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50 cursor-pointer"
              >
                <option value="ALL">All Channels</option>
                {breakdowns.byPayment.map((p) => (
                  <option key={p.method} value={p.method}>
                    {p.method} ({p.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 flex items-center gap-1.5">
              <div className="relative flex-1">
                <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Sort ledger"
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                >
                  <option value="date_desc">Newest First</option>
                  <option value="date_asc">Oldest First</option>
                  <option value="amount_desc">Highest Amount</option>
                  <option value="amount_asc">Lowest Amount</option>
                </select>
              </div>
              {hasActiveLedgerFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("ALL");
                    setPaymentFilter("ALL");
                    setLedgerTab("all");
                  }}
                  title="Reset ledger filters"
                  className="h-9 px-2.5 text-xs shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Live Reconciled Subtotal Strip for Currently Filtered Rows */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-slate-500" />
              <span className="font-semibold text-slate-800">
                Showing {unifiedLedger.rows.length}{" "}
                {unifiedLedger.rows.length === 1 ? "record" : "records"}
              </span>
              {categoryFilter !== "ALL" && (
                <Badge variant="outline" className="bg-white">
                  Filter: {categoryFilter}
                </Badge>
              )}
              {paymentFilter !== "ALL" && (
                <Badge variant="outline" className="bg-white">
                  Channel: {paymentFilter}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              {(ledgerTab === "all" || ledgerTab === "income") && (
                <span className="text-slate-600">
                  Inflow:{" "}
                  <strong className="text-emerald-700">
                    +{formatMoney(unifiedLedger.inflow, currency)}
                  </strong>
                </span>
              )}
              {(ledgerTab === "all" || ledgerTab === "expenses") && (
                <span className="text-slate-600">
                  Outflow:{" "}
                  <strong className="text-slate-900">
                    -{formatMoney(unifiedLedger.outflow, currency)}
                  </strong>
                </span>
              )}
              {ledgerTab === "all" && (
                <span className="text-slate-600">
                  Net:{" "}
                  <strong
                    className={cn(
                      unifiedLedger.net >= 0 ? "text-emerald-700" : "text-rose-600"
                    )}
                  >
                    {unifiedLedger.net >= 0 ? "+" : ""}
                    {formatMoney(unifiedLedger.net, currency)}
                  </strong>
                </span>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200/80">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Description & Notes</th>
                  <th className="px-3 py-3">Category / Source</th>
                  <th className="px-3 py-3">Payment Channel</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {unifiedLedger.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-400">
                      No matching records found for the selected scope and filters.
                    </td>
                  </tr>
                ) : (
                  unifiedLedger.rows.map((row, idx) => (
                    <tr
                      key={row.uid}
                      className={cn(
                        "hover:bg-slate-50/70 transition-colors",
                        !showAllLedger && idx >= 30 && "hidden print:table-row"
                      )}
                    >
                      <td className="px-5 py-3 text-xs font-medium text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDate(row.date)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {row.kind === "income" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <ArrowUpRight className="h-3 w-3" />
                            Income
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            <ArrowDownRight className="h-3 w-3 text-rose-500" />
                            Expense
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 max-w-xs">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                          {row.title}
                        </p>
                        {(row.notes && row.notes.trim() !== row.title) ||
                        (row.tags && row.tags.length > 0) ||
                        row.recurringLabel ? (
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            {row.notes && row.notes.trim() !== row.title && (
                              <span className="truncate max-w-56">{row.notes}</span>
                            )}
                            {row.recurringLabel && (
                              <span className="rounded bg-sky-50 px-1.5 py-0.2 text-[10px] font-semibold text-sky-700">
                                {row.recurringLabel}
                              </span>
                            )}
                            {row.tags?.map((t) => (
                              <span
                                key={t}
                                className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] text-slate-500"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {row.kind === "expense" && row.category ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <span
                              className="flex h-5 w-5 items-center justify-center rounded-md text-white shrink-0"
                              style={{
                                backgroundColor: CATEGORY_COLORS[row.category] ?? "#64748b",
                              }}
                            >
                              <CategoryIcon category={row.category} className="h-3 w-3" />
                            </span>
                            {row.category}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: row.source
                                  ? SOURCE_COLORS[row.source]
                                  : "#10b981",
                              }}
                            />
                            {row.categoryOrSource}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {row.paymentMethod ? (
                          <PaymentBadge method={row.paymentMethod} />
                        ) : (
                          <span className="text-xs text-slate-400">Direct Deposit / Source</span>
                        )}
                      </td>
                      <td
                        className={cn(
                          "px-5 py-3 text-right text-sm font-bold tabular-nums whitespace-nowrap",
                          row.kind === "income" ? "text-emerald-600" : "text-slate-900"
                        )}
                      >
                        {row.kind === "income" ? "+" : "-"}
                        {formatMoney(row.amount, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination / Show All toggle */}
          {unifiedLedger.rows.length > 30 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3.5 bg-slate-50/50 print:hidden">
              <span className="text-xs text-slate-500">
                Displaying {visibleLedgerRows.length} of {unifiedLedger.rows.length} records
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAllLedger((prev) => !prev)}
                className="text-xs font-semibold"
              >
                {showAllLedger
                  ? "Show First 30 Rows"
                  : `Show All ${unifiedLedger.rows.length} Records`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
