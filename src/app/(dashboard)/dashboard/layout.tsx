import * as React from "react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { LoadingState } from "@/components/ui/loading-state";
import { requirePageSession } from "@/lib/auth/session";

async function AuthenticatedDashboardGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageSession("/dashboard");
  return <DashboardShell user={user}>{children}</DashboardShell>;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <LoadingState label="Verifying session..." />
        </div>
      }
    >
      <AuthenticatedDashboardGate>{children}</AuthenticatedDashboardGate>
    </React.Suspense>
  );
}
