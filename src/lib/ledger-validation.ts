import { z } from "zod";
import { CATEGORIES, INCOME_SOURCES, PAYMENT_METHODS } from "@/types";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const expenseSchema = z
  .object({
    id: z.string().min(1).max(128),
    title: z.string().min(1).max(200),
    amount: z.number().finite().positive(),
    category: z.enum(CATEGORIES),
    date: dateSchema,
    paymentMethod: z.enum(PAYMENT_METHODS),
    notes: z.string().max(2000).optional(),
    receipt: z.string().max(2000).optional(),
    tags: z.array(z.string().max(64)).max(30).default([]),
    recurring: z
      .object({
        frequency: z.enum(["Daily", "Weekly", "Monthly", "Yearly"]),
        endDate: dateSchema.optional(),
      })
      .strict()
      .optional(),
    createdAt: z.string().min(1).max(64),
  })
  .strict();

const incomeSchema = z
  .object({
    id: z.string().min(1).max(128),
    source: z.enum(INCOME_SOURCES),
    amount: z.number().finite().positive(),
    date: dateSchema,
    notes: z.string().max(2000).optional(),
    createdAt: z.string().min(1).max(64),
  })
  .strict();

const budgetSchema = z
  .object({
    id: z.string().min(1).max(128),
    category: z.enum(CATEGORIES),
    limit: z.number().finite().positive(),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  })
  .strict();

const billSchema = z
  .object({
    id: z.string().min(1).max(128),
    title: z.string().min(1).max(200),
    amount: z.number().finite().positive(),
    dueDate: dateSchema,
    frequency: z.enum(["Once", "Monthly", "Quarterly", "Yearly"]),
    paid: z.boolean(),
    paidDate: dateSchema.optional(),
    provider: z.string().max(200).optional(),
  })
  .strict();

const goalSchema = z
  .object({
    id: z.string().min(1).max(128),
    title: z.string().min(1).max(200),
    target: z.number().finite().positive(),
    saved: z.number().finite().nonnegative(),
    deadline: dateSchema.optional(),
    color: z.string().min(1).max(32),
  })
  .strict();

const settingsSchema = z
  .object({
    name: z.string().max(200),
    email: z.string().max(320),
    currency: z.enum(["BDT", "USD", "EUR", "INR"]),
    theme: z.enum(["light", "dark"]),
    timezone: z.string().max(100),
    language: z.string().max(100),
    monthlyIncome: z.number().finite().nonnegative(),
  })
  .partial()
  .strict();

export const ledgerDataSchema = z
  .object({
    expenses: z.array(expenseSchema).max(10000).default([]),
    income: z.array(incomeSchema).max(10000).default([]),
    budgets: z.array(budgetSchema).max(1000).default([]),
    bills: z.array(billSchema).max(1000).default([]),
    goals: z.array(goalSchema).max(1000).default([]),
    settings: settingsSchema.default({}),
  })
  .strict();
