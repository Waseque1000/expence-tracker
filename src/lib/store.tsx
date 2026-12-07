"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Bill, Budget, Expense, Goal, Income, UserSettings } from "@/types";
import { uid } from "@/lib/utils";
import { monthKey, todayISO } from "@/lib/format";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/components/ui/toast";

type Store = {
  expenses: Expense[];
  income: Income[];
  budgets: Budget[];
  bills: Bill[];
  goals: Goal[];
  settings: UserSettings;
};

type StoreContextValue = Store & {
  loading: boolean;
  syncError: string | null;
  retrySync: () => void;
  addExpense: (e: Omit<Expense, "id" | "createdAt">) => void;
  updateExpense: (id: string, patch: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  duplicateExpense: (id: string) => void;
  addIncome: (i: Omit<Income, "id" | "createdAt">) => void;
  updateIncome: (id: string, patch: Partial<Income>) => void;
  deleteIncome: (id: string) => void;
  addBudget: (b: Omit<Budget, "id">) => void;
  deleteBudget: (id: string) => void;
  addBill: (b: Omit<Bill, "id">) => void;
  toggleBillPaid: (id: string) => void;
  deleteBill: (id: string) => void;
  addGoal: (g: Omit<Goal, "id">) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  addToGoal: (id: string, amount: number) => void;
  deleteGoal: (id: string) => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
};

const DEFAULT_SETTINGS: UserSettings = {
  name: "",
  email: "",
  currency: "BDT",
  theme: "dark",
  timezone: "Asia/Dhaka",
  language: "English",
  monthlyIncome: 0,
};

const EMPTY_STORE: Store = {
  expenses: [],
  income: [],
  budgets: [],
  bills: [],
  goals: [],
  settings: DEFAULT_SETTINGS,
};

const StoreContext = createContext<StoreContextValue | null>(null);

type FetchedData = Partial<Store> & { settings?: Partial<UserSettings> };

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const userId = user?.uid;
  const displayName = user?.displayName;
  const email = user?.email;
  const [state, setState] = useState<Store>(EMPTY_STORE);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const loading = Boolean(userId && userId !== loadedFor);
  const visibleState = userId && userId === loadedFor ? state : EMPTY_STORE;

  useEffect(() => {
    if (!userId || !user) return;

    let cancelled = false;

    const loadData = async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/data", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const result = (await response.json()) as { data?: FetchedData; error?: string };
        if (!response.ok) throw new Error(result.error ?? "Unable to load your data");
        if (cancelled) return;

        const data = result.data ?? {};
        const dbSettings: Partial<UserSettings> = data.settings ?? {};
        setState({
          expenses: data.expenses ?? [],
          income: data.income ?? [],
          budgets: data.budgets ?? [],
          bills: data.bills ?? [],
          goals: data.goals ?? [],
          settings: {
            ...DEFAULT_SETTINGS,
            ...dbSettings,
            name: dbSettings.name || displayName || "",
            email: dbSettings.email || email || "",
          },
        });
        setSyncError(null);
        setLoadedFor(userId);
      } catch (error) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : "Unable to load your data";
        setSyncError(message);
        toast({ title: "Unable to load your data", description: message, type: "error" });
      }
    };

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [userId, displayName, email, loadAttempt, user, toast]);

  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistQueue = useRef<Promise<void>>(Promise.resolve());

  const persistSnapshot = useCallback(
    (snapshot: Store, currentUser: NonNullable<typeof user>) => {
      const request = persistQueue.current.catch(() => undefined).then(async () => {
        const token = await currentUser.getIdToken();
        const response = await fetch("/api/data", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ data: snapshot }),
        });
        const result = (await response.json()) as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Unable to save your changes");
      });
      persistQueue.current = request;
      return request;
    },
    []
  );

  useEffect(() => {
    if (!userId || !user || userId !== loadedFor) return;
    if (persistTimer.current) clearTimeout(persistTimer.current);
    persistTimer.current = setTimeout(() => {
      void persistSnapshot(state, user)
        .then(() => setSyncError(null))
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "Unable to save your changes";
          setSyncError(message);
          toast({ title: "Unable to save your changes", description: message, type: "error" });
        });
    }, 400);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [state, user, userId, loadedFor, persistSnapshot, toast]);

  const retrySync = useCallback(() => {
    if (!user || !userId) return;
    if (userId !== loadedFor) {
      setLoadAttempt((attempt) => attempt + 1);
      return;
    }

    void persistSnapshot(state, user)
      .then(() => setSyncError(null))
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Unable to save your changes";
        setSyncError(message);
        toast({ title: "Unable to save your changes", description: message, type: "error" });
      });
  }, [loadedFor, persistSnapshot, state, toast, user, userId]);

  const addExpense = useCallback((e: Omit<Expense, "id" | "createdAt">) => {
    setState((s) => ({
      ...s,
      expenses: [{ ...e, id: uid(), createdAt: new Date().toISOString() }, ...s.expenses],
    }));
  }, []);

  const updateExpense = useCallback((id: string, patch: Partial<Expense>) => {
    setState((s) => ({
      ...s,
      expenses: s.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  }, []);

  const deleteExpense = useCallback((id: string) => {
    setState((s) => ({ ...s, expenses: s.expenses.filter((e) => e.id !== id) }));
  }, []);

  const duplicateExpense = useCallback((id: string) => {
    setState((s) => {
      const src = s.expenses.find((e) => e.id === id);
      if (!src) return s;
      return {
        ...s,
        expenses: [{ ...src, id: uid(), createdAt: new Date().toISOString() }, ...s.expenses],
      };
    });
  }, []);

  const addIncome = useCallback((i: Omit<Income, "id" | "createdAt">) => {
    setState((s) => ({
      ...s,
      income: [{ ...i, id: uid(), createdAt: new Date().toISOString() }, ...s.income],
    }));
  }, []);

  const updateIncome = useCallback((id: string, patch: Partial<Income>) => {
    setState((s) => ({ ...s, income: s.income.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  }, []);

  const deleteIncome = useCallback((id: string) => {
    setState((s) => ({ ...s, income: s.income.filter((i) => i.id !== id) }));
  }, []);

  const addBudget = useCallback((b: Omit<Budget, "id">) => {
    setState((s) => ({
      ...s,
      budgets: [
        ...s.budgets.filter((x) => !(x.category === b.category && x.month === b.month)),
        { ...b, id: uid() },
      ],
    }));
  }, []);

  const deleteBudget = useCallback((id: string) => {
    setState((s) => ({ ...s, budgets: s.budgets.filter((b) => b.id !== id) }));
  }, []);

  const addBill = useCallback((b: Omit<Bill, "id">) => {
    setState((s) => ({ ...s, bills: [{ ...b, id: uid() }, ...s.bills] }));
  }, []);

  const toggleBillPaid = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      bills: s.bills.map((b) =>
        b.id === id
          ? { ...b, paid: !b.paid, paidDate: !b.paid ? todayISO() : undefined }
          : b
      ),
    }));
  }, []);

  const deleteBill = useCallback((id: string) => {
    setState((s) => ({ ...s, bills: s.bills.filter((b) => b.id !== id) }));
  }, []);

  const addGoal = useCallback((g: Omit<Goal, "id">) => {
    setState((s) => ({ ...s, goals: [...s.goals, { ...g, id: uid() }] }));
  }, []);

  const updateGoal = useCallback((id: string, patch: Partial<Goal>) => {
    setState((s) => ({
      ...s,
      goals: s.goals.map((g) => {
        if (g.id !== id) return g;
        const next = { ...g, ...patch };
        return {
          ...next,
          saved: Math.max(0, Math.min(next.target, next.saved)),
        };
      }),
    }));
  }, []);

  const addToGoal = useCallback((id: string, amount: number) => {
    setState((s) => ({
      ...s,
      goals: s.goals.map((g) => (g.id === id ? { ...g, saved: Math.min(g.target, g.saved + amount) } : g)),
    }));
  }, []);

  const deleteGoal = useCallback((id: string) => {
    setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) }));
  }, []);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      ...visibleState,
      loading,
      syncError,
      retrySync,
      addExpense,
      updateExpense,
      deleteExpense,
      duplicateExpense,
      addIncome,
      updateIncome,
      deleteIncome,
      addBudget,
      deleteBudget,
      addBill,
      toggleBillPaid,
      deleteBill,
      addGoal,
      updateGoal,
      addToGoal,
      deleteGoal,
      updateSettings,
    }),
    [
      visibleState,
      loading,
      syncError,
      retrySync,
      addExpense,
      updateExpense,
      deleteExpense,
      duplicateExpense,
      addIncome,
      updateIncome,
      deleteIncome,
      addBudget,
      deleteBudget,
      addBill,
      toggleBillPaid,
      deleteBill,
      addGoal,
      updateGoal,
      addToGoal,
      deleteGoal,
      updateSettings,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}

export function useExpenseTotals() {
  const { expenses, income, budgets, settings } = useStore();
  const currency = settings.currency;

  const monthlyExpenses = useMemo(
    () =>
      expenses
        .filter((e) => monthKey(e.date) === monthKey(new Date()))
        .reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );
  const monthlyIncome = useMemo(
    () =>
      income
        .filter((i) => monthKey(i.date) === monthKey(new Date()))
        .reduce((sum, i) => sum + i.amount, 0),
    [income]
  );
  const totalExpenses = useMemo(() => expenses.reduce((s, e) => s + e.amount, 0), [expenses]);
  const totalIncome = useMemo(() => income.reduce((s, i) => s + i.amount, 0), [income]);
  const totalBudget = useMemo(
    () => budgets.filter((b) => b.month === monthKey(new Date())).reduce((s, b) => s + b.limit, 0),
    [budgets]
  );
  const remainingBudget = totalBudget - monthlyExpenses;
  const savings = totalIncome - totalExpenses;

  return { monthlyExpenses, monthlyIncome, totalExpenses, totalIncome, totalBudget, remainingBudget, savings, currency };
}
