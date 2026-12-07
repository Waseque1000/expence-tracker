import { AuthGuard } from "@/components/dashboard/auth-guard";
import { DashboardShell } from "@/components/dashboard/shell";
import { FinancialOverview } from "@/components/dashboard/financial-overview";

export default function Home() {
  return (
    <AuthGuard>
      <DashboardShell>
        <FinancialOverview />
      </DashboardShell>
    </AuthGuard>
  );
}
