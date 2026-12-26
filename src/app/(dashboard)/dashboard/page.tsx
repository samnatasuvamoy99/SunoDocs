import * as React from "react";
import { LoadingState } from "@/components/ui/loading-state";
import { DashboardOverviewClient } from "@/components/dashboard/dashboard-overview-client";
import { requirePageSession } from "@/lib/auth/session";
import { analyticsRepository } from "@/repositories/analytics.repository";

async function DashboardOverviewContent() {
  const user = await requirePageSession("/dashboard");
  const overview = await analyticsRepository.getOverview(user.id, "30D");
  const firstName = user.name.trim().split(/\s+/)[0] || "Student";

  return (
    <DashboardOverviewClient
      firstName={firstName}
      totalDocuments={overview.totalDocuments}
      questionsAsked={overview.questionsAsked}
      totalReadingSeconds={overview.totalReadingSeconds}
      totalPagesRead={overview.totalPagesRead}
      quizzesCompleted={overview.quizzesCompleted}
      averageQuizScore={overview.averageQuizScore}
      overallProgressPercent={overview.overallProgressPercent}
      flashcardsKnown={overview.flashcardsKnown}
      flashcardsTotal={overview.flashcardsTotal}
      audioCount={overview.audioCount}
      recentActivity={overview.recentActivity.map((item) => ({
        ...item,
        createdAt: item.createdAt.toISOString(),
      }))}
    />
  );
}

export default function DashboardOverviewPage() {
  return (
    <React.Suspense
      fallback={<LoadingState label="Loading your learning dashboard..." />}
    >
      <DashboardOverviewContent />
    </React.Suspense>
  );
}
