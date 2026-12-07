"use client";

import React from "react";
import {
  Banknote,
  Building2,
  CreditCard,
  Smartphone,
  Globe,
  type LucideIcon,
} from "lucide-react";
import type { PaymentMethod } from "@/types";
import { cn } from "@/lib/utils";

const ICONS: Record<PaymentMethod, LucideIcon> = {
  Cash: Banknote,
  Bank: Building2,
  "Credit Card": CreditCard,
  "Debit Card": CreditCard,
  bKash: Smartphone,
  Nagad: Smartphone,
  Rocket: Smartphone,
  PayPal: Globe,
};

const STYLES: Record<
  PaymentMethod,
  { bg: string; text: string; border: string; dot: string }
> = {
  Cash: {
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
    dot: "bg-emerald-500",
  },
  "Credit Card": {
    bg: "bg-purple-50",
    text: "text-purple-700",
    border: "border-purple-200",
    dot: "bg-purple-500",
  },
  "Debit Card": {
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
    dot: "bg-blue-500",
  },
  Bank: {
    bg: "bg-indigo-50",
    text: "text-indigo-700",
    border: "border-indigo-200",
    dot: "bg-indigo-600",
  },
  bKash: {
    bg: "bg-pink-50",
    text: "text-[#e2136e] font-bold",
    border: "border-pink-200",
    dot: "bg-[#e2136e]",
  },
  Nagad: {
    bg: "bg-orange-50",
    text: "text-[#ea580c] font-bold",
    border: "border-orange-200",
    dot: "bg-[#ea580c]",
  },
  Rocket: {
    bg: "bg-fuchsia-50",
    text: "text-[#8c3494] font-bold",
    border: "border-fuchsia-200",
    dot: "bg-[#8c3494]",
  },
  PayPal: {
    bg: "bg-sky-50",
    text: "text-[#0284c7] font-bold",
    border: "border-sky-200",
    dot: "bg-[#0284c7]",
  },
};

export function PaymentBadge({
  method,
  className,
  showIcon = true,
}: {
  method: PaymentMethod;
  className?: string;
  showIcon?: boolean;
}) {
  const style = STYLES[method] ?? {
    bg: "bg-slate-50",
    text: "text-slate-700",
    border: "border-slate-200",
    dot: "bg-slate-400",
  };
  const Icon = ICONS[method] ?? CreditCard;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border shadow-2xs transition-colors",
        style.bg,
        style.text,
        style.border,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", style.dot)} />
      {showIcon && <Icon className="h-3 w-3 shrink-0" />}
      <span>{method}</span>
    </span>
  );
}

