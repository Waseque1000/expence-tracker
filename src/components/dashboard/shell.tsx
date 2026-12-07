"use client";

import { useState } from "react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { Header } from "@/components/dashboard/header";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="lg:pl-[196px]">
        <Header onMenuClick={() => setSidebarOpen(true)} />
        <main className="mx-auto max-w-[998px] px-4 py-6">{children}</main>
      </div>
    </div>
  );
}
