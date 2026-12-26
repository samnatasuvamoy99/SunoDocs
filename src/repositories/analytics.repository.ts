import { prisma } from "@/lib/db/prisma";

export type AnalyticsRange = "7D" | "30D" | "3M" | "1Y";

function rangeStart(range: AnalyticsRange): Date {
  const days = range === "7D" ? 7 : range === "30D" ? 30 : range === "3M" ? 90 : 365;
  return new Date(Date.now() - days * 86_400_000);
}

export const analyticsRepository = {
  async getOverview(userId: string, range: AnalyticsRange = "30D") {
    const since = rangeStart(range);

    const [
      totalDocuments,
      progressAgg,
      questionsAsked,
      quizAgg,
      userRow,
      flashcardsKnown,
      flashcardsTotal,
      audioCount,
      recentMessages,
    ] = await Promise.all([
      prisma.document.count({ where: { userId } }),
      prisma.readingProgress.findMany({
        where: { userId },
        select: { readingSeconds: true, pagesRead: true, completedChapters: true, progressPercent: true },
      }),
      prisma.message.count({
        where: {
          role: "USER",
          createdAt: { gte: since },
          conversation: { userId },
        },
      }),
      prisma.quizAttempt.aggregate({
        where: { userId, completedAt: { not: null } },
        _count: { id: true },
        _avg: { percentage: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { learningStreak: true },
      }),
      prisma.flashcard.count({ where: { userId, status: "KNOWN" } }),
      prisma.flashcard.count({ where: { userId } }),
      prisma.audioAsset.count({ where: { userId, status: "READY" } }),
      prisma.message.findMany({
        where: { role: "USER", conversation: { userId } },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: {
          id: true,
          content: true,
          createdAt: true,
          conversation: {
            select: {
              documentId: true,
              document: { select: { title: true } },
            },
          },
        },
      }),
    ]);

    const totalReadingSeconds = progressAgg.reduce(
      (sum, r) => sum + r.readingSeconds,
      0
    );
    const totalPagesRead = progressAgg.reduce(
      (sum, r) => sum + r.pagesRead.length,
      0
    );
    const completedChapters = progressAgg.reduce(
      (sum, r) => sum + r.completedChapters,
      0
    );
    const overallProgressPercent =
      progressAgg.length > 0
        ? Math.round(
            progressAgg.reduce((sum, r) => sum + r.progressPercent, 0) /
              progressAgg.length
          )
        : 0;

    return {
      range,
      totalDocuments,
      totalReadingSeconds,
      totalPagesRead,
      completedChapters,
      overallProgressPercent,
      questionsAsked,
      quizzesCompleted: quizAgg._count.id ?? 0,
      averageQuizScore: Math.round(quizAgg._avg.percentage ?? 0),
      learningStreak: userRow?.learningStreak ?? 0,
      flashcardsKnown,
      flashcardsTotal,
      audioCount,
      recentActivity: recentMessages.map((m) => ({
        id: m.id,
        documentId: m.conversation.documentId,
        documentTitle: m.conversation.document.title,
        summary: `Asked: ${m.content.slice(0, 60)}${m.content.length > 60 ? "…" : ""}`,
        createdAt: m.createdAt,
      })),
    };
  },

  async getActivity(userId: string, range: AnalyticsRange = "30D") {
    const since = rangeStart(range);
    const bucketCount = range === "7D" ? 7 : range === "30D" ? 6 : range === "3M" ? 6 : 6;
    const spanMs = Date.now() - since.getTime();
    const stepMs = spanMs / bucketCount;

    const [messages, attempts, examAttempts, researchSessions, progress] =
      await Promise.all([
        prisma.message.findMany({
          where: { role: "USER", createdAt: { gte: since }, conversation: { userId } },
          select: { createdAt: true },
        }),
        prisma.quizAttempt.findMany({
          where: { userId, startedAt: { gte: since } },
          select: { startedAt: true, percentage: true },
        }),
        prisma.examAttempt.findMany({
          where: { userId, startedAt: { gte: since }, status: "EVALUATED" },
          select: { startedAt: true, percentage: true },
        }),
        prisma.researchSession.findMany({
          where: { userId, createdAt: { gte: since } },
          select: { createdAt: true },
        }),
        prisma.readingProgress.findMany({
          where: { userId, lastReadAt: { gte: since } },
          select: { lastReadAt: true, progressPercent: true },
        }),
      ]);

    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const start = new Date(since.getTime() + i * stepMs);
      const end = new Date(since.getTime() + (i + 1) * stepMs);
      const label = start.toLocaleDateString("en-IN", {
        month: "short",
        day: "numeric",
      });
      const msgCount = messages.filter(
        (m) => m.createdAt >= start && m.createdAt <= end
      ).length;
      const attemptSlice = attempts.filter(
        (a) => a.startedAt >= start && a.startedAt <= end
      );
      const examSlice = examAttempts.filter(
        (e) => e.startedAt >= start && e.startedAt <= end
      );
      const researchCount = researchSessions.filter(
        (r) => r.createdAt >= start && r.createdAt <= end
      ).length;
      const progSlice = progress.filter(
        (p) => p.lastReadAt >= start && p.lastReadAt <= end
      );
      const allScores = [
        ...attemptSlice.map((a) => a.percentage),
        ...examSlice.map((e) => e.percentage),
      ];
      const score =
        allScores.length > 0
          ? Math.round(allScores.reduce((s, v) => s + v, 0) / allScores.length)
          : progSlice.length > 0
            ? Math.round(
                progSlice.reduce((s, p) => s + p.progressPercent, 0) /
                  progSlice.length
              )
            : 0;

      return {
        label,
        questions: msgCount,
        quizzes: attemptSlice.length,
        exams: examSlice.length,
        research: researchCount,
        progress: score,
      };
    });

    return { range, buckets };
  },

  async getFullBreakdown(userId: string, range: AnalyticsRange = "30D") {
    const since = rangeStart(range);
    const now = new Date();

    const [
      overview,
      readyDocuments,
      bookmarksCount,
      conversationsCount,
      savedAnswersCount,
      summariesCount,
      audioRows,
      quizzesCreated,
      quizBest,
      flashcardsRows,
      flashcardReviewsCount,
      examsRows,
      examAttemptsRows,
      researchRows,
      savedResearchCount,
      researchSourcesRows,
      chatLangGroups,
      summaryLangGroups,
      quizLangGroups,
      examLangGroups,
      researchLangGroups,
    ] = await Promise.all([
      this.getOverview(userId, range),
      prisma.document.count({ where: { userId, status: "COMPLETED" } }),
      prisma.bookmark.count({ where: { userId } }),
      prisma.conversation.count({ where: { userId } }),
      prisma.message.count({ where: { isSaved: true, conversation: { userId } } }),
      prisma.summary.count({ where: { userId } }),
      prisma.audioAsset.findMany({
        where: { userId, status: "READY" },
        select: { durationSeconds: true, language: true },
      }),
      prisma.quiz.count({ where: { userId } }),
      prisma.quizAttempt.aggregate({
        where: { userId, completedAt: { not: null } },
        _max: { percentage: true },
      }),
      prisma.flashcard.findMany({
        where: { userId },
        select: { status: true, nextReviewAt: true },
      }),
      prisma.flashcardReview.count({
        where: { flashcard: { userId }, reviewedAt: { gte: since } },
      }),
      prisma.exam.findMany({
        where: { userId },
        select: { id: true, mode: true },
      }),
      prisma.examAttempt.findMany({
        where: { userId },
        orderBy: { startedAt: "desc" },
        select: {
          id: true,
          status: true,
          marksObtained: true,
          totalMarks: true,
          percentage: true,
          timeTakenSeconds: true,
          improvementNotes: true,
          startedAt: true,
          exam: {
            select: {
              id: true,
              title: true,
              subject: true,
              mode: true,
              language: true,
              documentIds: true,
            },
          },
        },
        take: 40,
      }),
      prisma.researchSession.findMany({
        where: { userId },
        select: { mode: true, isSaved: true },
      }),
      prisma.savedResearch.count({ where: { userId } }),
      prisma.researchSource.findMany({
        where: { session: { userId } },
        select: { sourceKind: true },
      }),
      prisma.message.groupBy({
        by: ["language"],
        where: { conversation: { userId } },
        _count: { id: true },
      }),
      prisma.summary.groupBy({
        by: ["language"],
        where: { userId },
        _count: { id: true },
      }),
      prisma.quiz.groupBy({
        by: ["language"],
        where: { userId },
        _count: { id: true },
      }),
      prisma.exam.groupBy({
        by: ["language"],
        where: { userId },
        _count: { id: true },
      }),
      prisma.researchSession.groupBy({
        by: ["language"],
        where: { userId },
        _count: { id: true },
      }),
    ]);

    // Audio breakdown
    const audioTotalSeconds = audioRows.reduce((s, r) => s + r.durationSeconds, 0);
    const audioByLanguage = { EN_IN: 0, BN_IN: 0, HI_IN: 0 };
    for (const a of audioRows) {
      audioByLanguage[a.language] += 1;
    }

    // Flashcards SM-2 breakdown
    let fcKnown = 0;
    let fcLearning = 0;
    let fcRevision = 0;
    let fcNew = 0;
    let fcDueNow = 0;
    for (const fc of flashcardsRows) {
      if (fc.status === "KNOWN") fcKnown++;
      else if (fc.status === "LEARNING") fcLearning++;
      else if (fc.status === "REVISION") fcRevision++;
      else fcNew++;
      if (!fc.nextReviewAt || fc.nextReviewAt <= now) fcDueNow++;
    }
    const fcTotal = flashcardsRows.length;
    const fcMastery = fcTotal > 0 ? Math.round((fcKnown / fcTotal) * 100) : 0;

    // Mock Exams breakdown
    const evaluatedExams = examAttemptsRows.filter((a) => a.status === "EVALUATED");
    const avgExamScore =
      evaluatedExams.length > 0
        ? Math.round(
            evaluatedExams.reduce((s, a) => s + a.percentage, 0) /
              evaluatedExams.length
          )
        : 0;
    const bestExamScore =
      evaluatedExams.length > 0
        ? Math.max(...evaluatedExams.map((a) => a.percentage))
        : 0;
    const examByMode = { WRITTEN: 0, AUDIO_VIVA: 0, MIXED: 0 };
    for (const ex of examsRows) {
      examByMode[ex.mode] += 1;
    }
    const weakTopicCount = new Map<string, number>();
    const weakDocSet = new Set<string>();
    for (const att of evaluatedExams) {
      const notes = att.improvementNotes as { weakTopics?: string[] } | null;
      if (Array.isArray(notes?.weakTopics)) {
        for (const t of notes.weakTopics) {
          weakTopicCount.set(t, (weakTopicCount.get(t) ?? 0) + 1);
          for (const dId of att.exam.documentIds) weakDocSet.add(dId);
        }
      }
    }
    const weakTopics = Array.from(weakTopicCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([topic, count]) => ({ topic, count }));

    // Web Research breakdown
    const researchByMode: Record<string, number> = {
      QUICK: 0,
      DEEP: 0,
      COMPARE: 0,
      BEGINNER: 0,
      WITH_DOCUMENTS: 0,
    };
    for (const rs of researchRows) {
      researchByMode[rs.mode] = (researchByMode[rs.mode] ?? 0) + 1;
    }
    const docSourcesCount = researchSourcesRows.filter(
      (s) => s.sourceKind === "DOCUMENT"
    ).length;
    const webSourcesCount = researchSourcesRows.filter(
      (s) => s.sourceKind === "WEB"
    ).length;

    // Unified Language usage across all AI sections
    const languageUsage = { EN_IN: 0, BN_IN: 0, HI_IN: 0 };
    const addLang = (rows: Array<{ language: "EN_IN" | "BN_IN" | "HI_IN"; _count: { id: number } }>) => {
      for (const r of rows) languageUsage[r.language] += r._count.id;
    };
    addLang(chatLangGroups);
    addLang(summaryLangGroups);
    addLang(quizLangGroups);
    addLang(examLangGroups);
    addLang(researchLangGroups);
    languageUsage.EN_IN += audioByLanguage.EN_IN;
    languageUsage.BN_IN += audioByLanguage.BN_IN;
    languageUsage.HI_IN += audioByLanguage.HI_IN;

    // Real deterministic performance coaching insights
    const insights: Array<{
      tone: "primary" | "teal" | "orange";
      title: string;
      description: string;
      href: string;
      cta: string;
    }> = [];

    if (weakTopics.length > 0) {
      insights.push({
        tone: "orange",
        title: `Focus on ${weakTopics[0].topic}`,
        description: `Flagged in ${weakTopics[0].count} evaluated exam${weakTopics[0].count === 1 ? "" : "s"}. Target it with a focused practice test.`,
        href: `/dashboard/exams?weakTopics=${encodeURIComponent(weakTopics.slice(0, 3).map((w) => w.topic).join(","))}&docs=${encodeURIComponent(Array.from(weakDocSet).join(","))}`,
        cta: "Practice Weak Topics",
      });
    }
    if (fcDueNow > 0) {
      insights.push({
        tone: "primary",
        title: `${fcDueNow} flashcard${fcDueNow === 1 ? "" : "s"} due for review`,
        description: `You have mastered ${fcMastery}% of your deck (${fcKnown}/${fcTotal}). Quick spaced-repetition keeps retention sharp.`,
        href: "/dashboard/flashcards",
        cta: "Review Deck",
      });
    }
    if (overview.quizzesCompleted > 0 || evaluatedExams.length > 0) {
      const combinedScore =
        overview.quizzesCompleted > 0 && evaluatedExams.length > 0
          ? Math.round((overview.averageQuizScore + avgExamScore) / 2)
          : evaluatedExams.length > 0
            ? avgExamScore
            : overview.averageQuizScore;
      insights.push({
        tone: combinedScore >= 75 ? "teal" : "orange",
        title:
          combinedScore >= 75
            ? `Strong accuracy at ${combinedScore}%`
            : `Assessment average is ${combinedScore}%`,
        description:
          combinedScore >= 75
            ? "Ready to challenge yourself with a Hard Audio/Viva Mock Exam."
            : "Listen to chapter audio summaries and review explanations to lift your average.",
        href: combinedScore >= 75 ? "/dashboard/exams" : "/dashboard/audio",
        cta: combinedScore >= 75 ? "Try Hard Viva" : "Open Audio Learning",
      });
    }
    if (overview.totalDocuments === 0) {
      insights.push({
        tone: "primary",
        title: "Upload your first PDF to unlock analytics",
        description:
          "Reading time, AI Q&A, quizzes, mock exams, and web comparisons will all populate live here.",
        href: "/dashboard/library",
        cta: "Upload PDF",
      });
    }

    return {
      range,
      overview,
      reading: {
        totalDocuments: overview.totalDocuments,
        readyDocuments,
        totalPagesRead: overview.totalPagesRead,
        totalReadingSeconds: overview.totalReadingSeconds,
        completedChapters: overview.completedChapters,
        bookmarksCount,
        overallProgressPercent: overview.overallProgressPercent,
      },
      chatAndSummaries: {
        questionsAsked: overview.questionsAsked,
        conversationsCount,
        savedAnswersCount,
        summariesCount,
      },
      audio: {
        audioCount: audioRows.length,
        totalSeconds: audioTotalSeconds,
        byLanguage: audioByLanguage,
      },
      quizzes: {
        quizzesCreated,
        completedCount: overview.quizzesCompleted,
        averageScore: overview.averageQuizScore,
        bestScore: Math.round(quizBest._max.percentage ?? 0),
      },
      flashcards: {
        total: fcTotal,
        known: fcKnown,
        learning: fcLearning,
        revision: fcRevision,
        newCount: fcNew,
        dueNow: fcDueNow,
        reviewsInRange: flashcardReviewsCount,
        masteryPercent: fcMastery,
      },
      exams: {
        examsCreated: examsRows.length,
        attemptsTotal: examAttemptsRows.length,
        evaluatedCount: evaluatedExams.length,
        averageScore: avgExamScore,
        bestScore: bestExamScore,
        byMode: examByMode,
        weakTopics,
        recentAttempts: examAttemptsRows.slice(0, 6),
      },
      research: {
        sessionsCount: researchRows.length,
        savedCount: savedResearchCount,
        totalSources: researchSourcesRows.length,
        documentSourcesCount: docSourcesCount,
        webSourcesCount,
        byMode: researchByMode,
      },
      languageUsage,
      insights,
    };
  },

  async getDocumentsBreakdown(userId: string) {
    const docs = await prisma.document.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        readingProgress: {
          where: { userId },
          select: { progressPercent: true, pagesRead: true, readingSeconds: true, currentPage: true },
        },
        _count: { select: { pages: true, conversations: true, quizzes: true, flashcards: true } },
      },
      take: 20,
    });

    const totalPages = Math.max(
      1,
      docs.reduce((sum, d) => sum + Math.max(1, d.pageCount), 0)
    );

    const distribution = docs.slice(0, 4).map((d) => ({
      id: d.id,
      title: d.title,
      sharePercent: Math.round((Math.max(1, d.pageCount) / totalPages) * 100),
      progressPercent: Math.round(d.readingProgress[0]?.progressPercent ?? 0),
      pagesRead: d.readingProgress[0]?.pagesRead.length ?? 0,
      pageCount: d.pageCount,
      readingSeconds: d.readingProgress[0]?.readingSeconds ?? 0,
      status: d.status,
    }));

    return { documents: docs, distribution };
  },
};
