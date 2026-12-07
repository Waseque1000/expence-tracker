"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  PiggyBank,
  Plus,
  Rocket,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { CURRENCY_SYMBOLS, daysUntil, formatCompact, formatDate, formatMoney } from "@/lib/format";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { Goal } from "@/types";

const schema = z.object({
  title: z.string().min(2, "Goal title is required"),
  target: z.coerce.number().positive("Enter a valid target"),
  saved: z.coerce.number().min(0, "Saved amount cannot be negative").optional(),
  deadline: z.string().optional(),
});

type Values = z.infer<typeof schema>;

type GoalFilter = "all" | "active" | "completed";
type GoalSort = "progress" | "deadline" | "target";

const GOAL_COLORS = [
  "#8b5cf6",
  "#10b981",
  "#0ea5e9",
  "#ec4899",
  "#f59e0b",
  "#6366f1",
];

const QUICK_TEMPLATES = [
  { title: "Emergency Fund", target: 100000, color: "#10b981" },
  { title: "New Laptop", target: 150000, color: "#6366f1" },
  { title: "Dream Vacation", target: 80000, color: "#0ea5e9" },
  { title: "Buy a Car", target: 500000, color: "#8b5cf6" },
];

const QUICK_AMOUNTS = [500, 1000, 5000];

function deadlineMeta(deadline?: string) {
  if (!deadline) return { label: "Flexible timeline", tone: "neutral" as const, monthsLeft: null };
  const days = daysUntil(deadline);
  if (days < 0) {
    return { label: `${Math.abs(days)}d overdue`, tone: "danger" as const, monthsLeft: 1 };
  }
  if (days === 0) {
    return { label: "Due today", tone: "warning" as const, monthsLeft: 1 };
  }
  if (days < 30) {
    return { label: `${days}d left`, tone: "warning" as const, monthsLeft: 1 };
  }
  const months = Math.max(1, Math.round(days / 30.4));
  if (months < 12) {
    return { label: `${months} mo left`, tone: "info" as const, monthsLeft: months };
  }
  const years = Math.floor(months / 12);
  const remMo = months % 12;
  return {
    label: remMo > 0 ? `${years}y ${remMo}m left` : `${years}y left`,
    tone: "info" as const,
    monthsLeft: months,
  };
}

export default function GoalsPage() {
  const { goals, income, expenses, addGoal, updateGoal, addToGoal, deleteGoal, settings } = useStore();
  const { toast } = useToast();
  const currency = settings.currency;
  const currencySymbol = CURRENCY_SYMBOLS[currency];

  const [filter, setFilter] = useState<GoalFilter>("all");
  const [sortBy, setSortBy] = useState<GoalSort>("progress");
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>(GOAL_COLORS[0]);

  const [contributeTo, setContributeTo] = useState<Goal | null>(null);
  const [contributeMode, setContributeMode] = useState<"add" | "withdraw">("add");
  const [amount, setAmount] = useState("");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema) as never,
    defaultValues: { title: "", target: undefined, saved: 0, deadline: "" },
  });

  // Portfolio metrics
  const metrics = useMemo(() => {
    const totalTarget = goals.reduce((s, g) => s + g.target, 0);
    const totalSaved = goals.reduce((s, g) => s + g.saved, 0);
    const remaining = Math.max(0, totalTarget - totalSaved);
    const overallPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;
    const completedCount = goals.filter((g) => g.saved >= g.target).length;
    const activeGoals = goals.filter((g) => g.saved < g.target);

    const monthlyPaceNeeded = activeGoals.reduce((sum, g) => {
      const rem = Math.max(0, g.target - g.saved);
      const { monthsLeft } = deadlineMeta(g.deadline);
      if (!monthsLeft) return sum;
      return sum + rem / monthsLeft;
    }, 0);

    const totalInflow = income.reduce((s, i) => s + i.amount, 0);
    const totalOutflow = expenses.reduce((s, e) => s + e.amount, 0);
    const netSurplus = totalInflow - totalOutflow;

    const closestGoal = [...activeGoals].sort(
      (a, b) => b.saved / Math.max(1, b.target) - a.saved / Math.max(1, a.target)
    )[0] ?? null;

    return {
      totalTarget,
      totalSaved,
      remaining,
      overallPct,
      completedCount,
      activeCount: activeGoals.length,
      monthlyPaceNeeded,
      netSurplus,
      closestGoal,
    };
  }, [goals, income, expenses]);

  // Filtered & sorted goals
  const visibleGoals = useMemo(() => {
    let list = [...goals];
    if (filter === "active") list = list.filter((g) => g.saved < g.target);
    if (filter === "completed") list = list.filter((g) => g.saved >= g.target);

    list.sort((a, b) => {
      if (sortBy === "target") return b.target - a.target;
      if (sortBy === "deadline") {
        if (!a.deadline && !b.deadline) return 0;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return a.deadline.localeCompare(b.deadline);
      }
      return b.saved / Math.max(1, b.target) - a.saved / Math.max(1, a.target);
    });
    return list;
  }, [goals, filter, sortBy]);

  const openCreateModal = () => {
    setEditingGoal(null);
    setSelectedColor(GOAL_COLORS[goals.length % GOAL_COLORS.length]);
    reset({ title: "", target: undefined, saved: 0, deadline: "" });
    setFormOpen(true);
  };

  const openEditModal = (g: Goal) => {
    setEditingGoal(g);
    setSelectedColor(g.color || GOAL_COLORS[0]);
    reset({
      title: g.title,
      target: g.target,
      saved: g.saved,
      deadline: g.deadline ?? "",
    });
    setFormOpen(true);
  };

  const onSubmitGoal = (v: Values) => {
    if (editingGoal) {
      updateGoal(editingGoal.id, {
        title: v.title,
        target: v.target,
        saved: v.saved ?? editingGoal.saved,
        deadline: v.deadline || undefined,
        color: selectedColor,
      });
      toast({ title: "Goal updated", description: v.title, type: "success" });
    } else {
      addGoal({
        title: v.title,
        target: v.target,
        saved: Math.min(v.target, v.saved ?? 0),
        deadline: v.deadline || undefined,
        color: selectedColor,
      });
      toast({ title: "Goal created", description: v.title, type: "success" });
    }
    setFormOpen(false);
    reset({ title: "", target: undefined, saved: 0, deadline: "" });
  };

  const handleQuickContribute = (g: Goal, quickAmt: number) => {
    addToGoal(g.id, quickAmt);
    toast({
      title: "Contribution added",
      description: `${g.title} · +${formatMoney(quickAmt, currency)}`,
      type: "success",
    });
  };

  const handleModalContribute = () => {
    if (!contributeTo) return;
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      toast({ title: "Enter a valid amount", type: "error" });
      return;
    }
    if (contributeMode === "add") {
      addToGoal(contributeTo.id, amt);
      toast({
        title: "Contribution added",
        description: `${contributeTo.title} · +${formatMoney(amt, currency)}`,
        type: "success",
      });
    } else {
      updateGoal(contributeTo.id, { saved: Math.max(0, contributeTo.saved - amt) });
      toast({
        title: "Savings adjusted",
        description: `${contributeTo.title} · -${formatMoney(amt, currency)}`,
        type: "info",
      });
    }
    setContributeTo(null);
    setAmount("");
  };

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (metrics.overallPct / 100) * ringCircumference;

  const previewSaved = contributeTo
    ? contributeMode === "add"
      ? Math.min(contributeTo.target, contributeTo.saved + (Number(amount) || 0))
      : Math.max(0, contributeTo.saved - (Number(amount) || 0))
    : 0;
  const previewPct = contributeTo
    ? Math.min(100, (previewSaved / Math.max(1, contributeTo.target)) * 100)
    : 0;

  return (
    <div className="space-y-6 pb-12 text-slate-900 antialiased">
      {/* ================= HERO HEADER ================= */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Savings Goals</h1>
            <Badge className="gap-1 border-violet-200 bg-violet-50 text-violet-700">
              <Sparkles className="h-3 w-3" /> {goals.length} {goals.length === 1 ? "goal" : "goals"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Track milestones, monthly saving pace & progress toward your targets
          </p>
        </div>

        <Button variant="gradient" onClick={openCreateModal}>
          <Plus className="h-4 w-4" /> New goal
        </Button>
      </div>

      {/* ================= EXECUTIVE SUMMARY BENTO ================= */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Overall Progress Hero Card with SVG Ring */}
        <Card className="border-slate-200/80 bg-white shadow-sm lg:col-span-5">
          <CardContent className="flex items-center gap-5 p-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90 transform" viewBox="0 0 92 92">
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  stroke="#ede9fe"
                  strokeWidth="8"
                  fill="transparent"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  stroke="#7c3aed"
                  strokeWidth="8"
                  fill="transparent"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold tabular-nums text-slate-900">
                  {Math.round(metrics.overallPct)}%
                </span>
                <span className="text-[10px] font-medium text-slate-400">funded</span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500">Total Saved Across Goals</p>
              <p className="mt-1 truncate text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                {formatMoney(metrics.totalSaved, currency)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                of {formatMoney(metrics.totalTarget, currency)} target ·{" "}
                <strong className="text-slate-700">{formatMoney(metrics.remaining, currency)}</strong> left
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">
                  {metrics.activeCount} active
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                  {metrics.completedCount} completed
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right 3 Metric Cards */}
        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
          <Card className="flex flex-col justify-between border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Monthly Pace Needed</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
              {metrics.monthlyPaceNeeded > 0
                ? formatMoney(Math.ceil(metrics.monthlyPaceNeeded), currency)
                : "—"}
              {metrics.monthlyPaceNeeded > 0 && (
                <span className="ml-1 text-xs font-medium text-slate-400">/mo</span>
              )}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {metrics.monthlyPaceNeeded > 0
                ? "To meet active goal deadlines"
                : "Add deadlines to calculate pace"}
            </p>
          </Card>

          <Card className="flex flex-col justify-between border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Available Surplus</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <PiggyBank className="h-4 w-4" />
              </span>
            </div>
            <p
              className={cn(
                "mt-2 text-2xl font-bold tracking-tight tabular-nums",
                metrics.netSurplus >= 0 ? "text-emerald-600" : "text-rose-600"
              )}
            >
              {formatMoney(metrics.netSurplus, currency)}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">All-time net cashflow buffer</p>
          </Card>

          <Card className="flex flex-col justify-between border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Next Milestone</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Rocket className="h-4 w-4" />
              </span>
            </div>
            {metrics.closestGoal ? (
              <>
                <p className="mt-2 truncate text-lg font-bold tracking-tight text-slate-900">
                  {metrics.closestGoal.title}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    {Math.round(
                      (metrics.closestGoal.saved / Math.max(1, metrics.closestGoal.target)) * 100
                    )}
                    % funded
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setContributeTo(metrics.closestGoal);
                      setContributeMode("add");
                      setAmount("");
                    }}
                    className="text-[11px] font-semibold text-violet-600 hover:underline cursor-pointer"
                  >
                    + Boost
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-2 text-lg font-bold text-slate-900">All complete</p>
                <p className="mt-1 text-[11px] text-slate-400">Create a new target anytime</p>
              </>
            )}
          </Card>
        </div>
      </div>

      {/* ================= FILTER & SORT TOOLBAR ================= */}
      {goals.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-2xs">
            {(
              [
                { id: "all", label: `All (${goals.length})` },
                { id: "active", label: `Active (${metrics.activeCount})` },
                { id: "completed", label: `Completed (${metrics.completedCount})` },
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

          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-slate-400">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as GoalSort)}
              className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs focus:outline-none focus:ring-2 focus:ring-violet-500 cursor-pointer"
            >
              <option value="progress">Highest progress</option>
              <option value="deadline">Soonest deadline</option>
              <option value="target">Highest target</option>
            </select>
          </div>
        </div>
      )}

      {/* ================= GOALS GRID ================= */}
      {visibleGoals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title={goals.length === 0 ? "No savings goals yet" : "No goals match this filter"}
          description={
            goals.length === 0
              ? "Set a savings mission — an emergency fund, a laptop, a car, or a trip — and track your pace."
              : "Switch tabs or create a new savings goal."
          }
          action={
            <Button size="sm" variant="gradient" onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> Create a goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {visibleGoals.map((g, i) => {
            const pct = Math.min(100, (g.saved / Math.max(1, g.target)) * 100);
            const completed = g.saved >= g.target;
            const remaining = Math.max(0, g.target - g.saved);
            const dl = deadlineMeta(g.deadline);
            const monthlyNeeded =
              !completed && dl.monthsLeft ? Math.ceil(remaining / dl.monthsLeft) : null;

            return (
              <motion.div
                key={g.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Card className="group flex h-full flex-col justify-between overflow-hidden border-slate-200/80 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
                  <div>
                    <div
                      className="h-1.5 w-full"
                      style={{
                        background: `linear-gradient(90deg, ${g.color}, ${g.color}66)`,
                      }}
                    />

                    <div className="p-5">
                      {/* Card Top: Icon, Title, Actions */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-xs"
                            style={{ backgroundColor: g.color }}
                          >
                            {completed ? <CheckCircle2 className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-bold text-slate-900">{g.title}</h3>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {g.deadline ? formatDate(g.deadline) : "No deadline"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => openEditModal(g)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                            title="Edit goal"
                            aria-label={`Edit ${g.title}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteGoal(g.id);
                              toast({ title: "Goal deleted", description: g.title, type: "info" });
                            }}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            title="Delete goal"
                            aria-label={`Delete ${g.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Saved vs Target + Status Badge */}
                      <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
                        <div>
                          <p className="text-2xl font-extrabold tracking-tight tabular-nums text-slate-900">
                            {formatMoney(g.saved, currency)}
                          </p>
                          <p className="text-xs text-slate-400">
                            of {formatMoney(g.target, currency)} goal
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge
                            variant={
                              completed
                                ? "success"
                                : dl.tone === "danger"
                                ? "danger"
                                : dl.tone === "warning"
                                ? "warning"
                                : "secondary"
                            }
                          >
                            {completed ? "Completed" : `${Math.round(pct)}% funded`}
                          </Badge>
                          <span className="text-[11px] font-medium text-slate-400">{dl.label}</span>
                        </div>
                      </div>

                      {/* Milestone Progress Bar (25%, 50%, 75% ticks) */}
                      <div className="relative mt-4">
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.7 }}
                            className="h-full rounded-full"
                            style={{ backgroundColor: completed ? "#10b981" : g.color }}
                          />
                        </div>
                        <div className="mt-1.5 flex justify-between text-[10px] font-medium text-slate-400">
                          <span>0%</span>
                          <span>25%</span>
                          <span>50%</span>
                          <span>75%</span>
                          <span>100%</span>
                        </div>
                      </div>

                      {/* Pace / Remaining Callout */}
                      <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        {completed ? (
                          <span className="font-semibold text-emerald-700">
                            Goal reached — {formatMoney(g.target, currency)} saved!
                          </span>
                        ) : monthlyNeeded ? (
                          <span>
                            Save{" "}
                            <strong className="font-semibold text-slate-900">
                              ~{formatMoney(monthlyNeeded, currency)}/mo
                            </strong>{" "}
                            · {formatMoney(remaining, currency)} left
                          </span>
                        ) : (
                          <span>
                            <strong className="font-semibold text-slate-900">
                              {formatMoney(remaining, currency)}
                            </strong>{" "}
                            remaining to reach target
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Contribute Footer */}
                  <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3">
                    {completed ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-xs"
                        onClick={() => openEditModal(g)}
                      >
                        Adjust target
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {QUICK_AMOUNTS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => handleQuickContribute(g, amt)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                          >
                            +{formatCompact(amt, currency)}
                          </button>
                        ))}
                        <Button
                          size="sm"
                          variant="outline"
                          className="ml-auto h-7 gap-1 px-2.5 text-[11px]"
                          onClick={() => {
                            setContributeTo(g);
                            setContributeMode("add");
                            setAmount("");
                          }}
                        >
                          <TrendingUp className="h-3 w-3" /> Custom
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ================= CREATE / EDIT GOAL MODAL ================= */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingGoal ? "Edit savings goal" : "Create a savings goal"}
        description={
          editingGoal ? "Update your target, saved progress, or timeline." : "Give your money a mission."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="goal-form" variant="gradient">
              {editingGoal ? "Save changes" : "Create goal"}
            </Button>
          </>
        }
      >
        <form id="goal-form" onSubmit={handleSubmit(onSubmitGoal)} className="space-y-4">
          {!editingGoal && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-slate-500">Quick templates</span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => {
                      setSelectedColor(tpl.color);
                      reset({ title: tpl.title, target: tpl.target, saved: 0, deadline: "" });
                    }}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <Field label="Goal title">
            <Input {...register("title")} placeholder="e.g. MacBook Pro" />
            {errors.title && <p className="text-xs text-rose-500">{errors.title.message}</p>}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target amount">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                  {currencySymbol}
                </span>
                <Input
                  {...register("target")}
                  type="number"
                  step="100"
                  min="1"
                  placeholder="250000"
                  className="pl-8"
                />
              </div>
              {errors.target && <p className="text-xs text-rose-500">{errors.target.message}</p>}
            </Field>

            <Field label={editingGoal ? "Currently saved" : "Starting amount (optional)"}>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                  {currencySymbol}
                </span>
                <Input
                  {...register("saved")}
                  type="number"
                  step="100"
                  min="0"
                  placeholder="0"
                  className="pl-8"
                />
              </div>
              {errors.saved && <p className="text-xs text-rose-500">{errors.saved.message}</p>}
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Deadline (optional)">
              <Input {...register("deadline")} type="date" />
            </Field>

            <Field label="Accent color">
              <div className="flex h-10 items-center gap-2">
                {GOAL_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
                    className={cn(
                      "h-7 w-7 rounded-full transition-transform cursor-pointer",
                      selectedColor === c && "scale-110 ring-2 ring-slate-900 ring-offset-2"
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </Field>
          </div>
        </form>
      </Modal>

      {/* ================= CONTRIBUTE / ADJUST MODAL ================= */}
      <Modal
        open={!!contributeTo}
        onClose={() => setContributeTo(null)}
        title={contributeTo ? `Update ${contributeTo.title}` : "Contribute"}
        description={
          contributeTo
            ? `${formatMoney(contributeTo.saved, currency)} of ${formatMoney(
                contributeTo.target,
                currency
              )} saved`
            : ""
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setContributeTo(null)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={handleModalContribute}>
              {contributeMode === "add" ? "Add contribution" : "Withdraw"}
            </Button>
          </>
        }
      >
        {contributeTo && (
          <div className="space-y-4">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setContributeMode("add")}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer",
                  contributeMode === "add"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                )}
              >
                Add funds
              </button>
              <button
                type="button"
                onClick={() => setContributeMode("withdraw")}
                className={cn(
                  "rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer",
                  contributeMode === "withdraw"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                )}
              >
                Withdraw
              </button>
            </div>

            <Field label="Amount">
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[var(--muted-foreground)]">
                  {currencySymbol}
                </span>
                <Input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  type="number"
                  min="0"
                  placeholder="5000"
                  className="pl-8"
                />
              </div>
            </Field>

            {contributeMode === "add" && (
              <div className="flex flex-wrap gap-1.5">
                {[500, 1000, 2500, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    +{formatCompact(preset, currency)}
                  </button>
                ))}
                {contributeTo.target > contributeTo.saved && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(contributeTo.target - contributeTo.saved))}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                  >
                    Complete goal
                  </button>
                )}
              </div>
            )}

            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">New progress preview</span>
                <span className="font-bold tabular-nums text-slate-900">
                  {formatMoney(previewSaved, currency)} ({Math.round(previewPct)}%)
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${previewPct}%`, backgroundColor: contributeTo.color }}
                />
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
