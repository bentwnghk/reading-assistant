"use client";
import { useEffect, useMemo, useState } from "react";
import { useHistoryStore, type ReadingHistory } from "@/store/history";
import { computeDashboardMetrics, type DashboardMetrics } from "@/utils/dashboardMetrics";

export function useDashboardMetrics(): DashboardMetrics {
  const history = useHistoryStore((s) => s.history);
  const [reviewSessions, setReviewSessions] = useState<VocabularyReviewSession[]>([]);
  const [vocabularyWordCount, setVocabularyWordCount] = useState<number | undefined>(undefined);
  const [dailyWordDays, setDailyWordDays] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/vocabulary/review-sessions?limit=100")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        setReviewSessions(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        setReviewSessions([]);
      });

    fetch("/api/vocabulary/daily-word")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const days = data?.days;
        if (days && typeof days === "object") {
          setDailyWordDays(
            Object.entries(days)
              .filter(([, v]) => (v as { learnedAt?: number | null })?.learnedAt)
              .map(([k]) => k)
          );
        }
      })
      .catch(() => {
        setDailyWordDays([]);
      });

    fetch("/api/vocabulary?type=stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const total = data?.totalVocabulary ?? data?.totalWords;
        setVocabularyWordCount(typeof total === "number" ? total : undefined);
      })
      .catch(() => {
        setVocabularyWordCount(undefined);
      });
  }, []);

  return useMemo(
    () =>
      computeDashboardMetrics(
        history as ReadingHistory[],
        reviewSessions,
        vocabularyWordCount,
        dailyWordDays
      ),
    [history, reviewSessions, vocabularyWordCount, dailyWordDays],
  );
}
