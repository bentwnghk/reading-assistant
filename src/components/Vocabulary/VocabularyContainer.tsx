"use client";
import { useEffect, useState, useMemo, useCallback, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSession } from "next-auth/react";
import {
  BookMarked,
  Table,
  Layers,
  Combine,
  ClipboardList,
  SpellCheck,
  LoaderCircle,
  BookOpen,
  Brain,
  Clock,
  CheckCircle2,
  History,
  Share2,
  ListPlus,
  HelpCircle,
  Eye,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import HelpDialog from "./HelpDialog";
import { useVocabularyStore } from "@/store/vocabulary";
import { isDueForReview } from "@/utils/srs";
import { cn } from "@/utils/style";
import VocabularyTable from "./VocabularyTable";
import AutoSelectPanel from "./AutoSelectPanel";
import ExportPanel from "./ExportPanel";
import ShareVocabularyDialog from "./ShareVocabularyDialog";
import AddToReviewListDialog from "./AddToReviewListDialog";
import DeleteWordsDialog from "./DeleteWordsDialog";
import ReviewListsTab from "./ReviewListsTab";
import StudyPlanDialog from "./StudyPlanDialog";
import StudentViewFilters from "./StudentViewFilters";
import DailyWordCard from "./DailyWordCard";

type TabType = "table" | "flashcard" | "quiz" | "spelling" | "lists" | "history" | "phrases";

const VocabularyFlashcard = dynamic(
  () => import("@/components/ReadingAssistant/VocabularyFlashcard")
);
const VocabularyQuiz = dynamic(
  () => import("@/components/ReadingAssistant/VocabularyQuiz")
);
const VocabularySpelling = dynamic(
  () => import("@/components/ReadingAssistant/VocabularySpelling")
);
const ReviewHistory = dynamic(() => import("./ReviewHistory"));
const PhrasesTab = dynamic(() => import("./PhrasesTab"));

const toEntry = (w: { word: string; syllabification?: string; partOfSpeech: string; englishDefinition: string; chineseDefinition: string; example?: string; exampleZh?: string }): GlossaryEntry => ({
  word: w.word,
  syllabification: w.syllabification || undefined,
  partOfSpeech: w.partOfSpeech,
  englishDefinition: w.englishDefinition,
  chineseDefinition: w.chineseDefinition,
  example: w.example || undefined,
  exampleZh: w.exampleZh || undefined,
});

/**
 * Dominant type across a (possibly mixed) review list; ties default to
 * "word". Drives the landing tab and the entryType recorded for review
 * sessions started from review lists.
 */
function dominantEntryTypeIsPhrase(words: ReviewListWord[]): boolean {
  const phraseCount = words.filter(
    (w) =>
      (w.entryType ?? (w.word.trim().includes(" ") ? "phrase" : "word")) ===
      "phrase"
  ).length;
  return phraseCount > words.length - phraseCount;
}

interface VocabularyContainerProps {
  /** Rendered at the right of the page header (the analytics view switch on /vocabulary). */
  headerSlot?: ReactNode;
}

function VocabularyContainer({ headerSlot }: VocabularyContainerProps) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const isTeacherOrAbove =
    session?.user?.role === "teacher" ||
    session?.user?.role === "admin" ||
    session?.user?.role === "super-admin";
  const {
    words,
    stats,
    reviewQueue,
    selectedWordIds,
    viewingUserId,
    viewingUserName,
    fetchVocabulary,
    startReview,
    autoSelectForReview,
    clearSelection,
    loadReviewListIntoQueue,
    acceptedReviewListWords,
    setAcceptedReviewListWords,
    filterMastery,
    filterSource,
    setSearchQuery,
    setFilterRating,
    setFilterMastery,
    setFilterSource,
  } = useVocabularyStore();
  const [activeTab, setActiveTab] = useState<TabType>("table");
  const [shareOpen, setShareOpen] = useState(false);
  const [addToListOpen, setAddToListOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const currentReviewMode = useRef<VocabularyReviewMode>("flashcard");
  const currentEntryType = useRef<"word" | "phrase">("word");
  const prevViewingUserIdRef = useRef<string | null>(viewingUserId);
  const searchParams = useSearchParams();
  const router = useRouter();

  const isStudentView = !!viewingUserId;
  const viewKey = viewingUserId ?? "self";

  useEffect(() => {
    // Remount fetch: restore whichever view (self or student) was active,
    // so the student view survives SPA navigation (store-level state).
    const { viewingUserId: currentId, viewingUserName: currentName } =
      useVocabularyStore.getState();
    fetchVocabulary(currentId ?? null, currentName ?? undefined);
  }, [fetchVocabulary]);

  useEffect(() => {
    // Reset UI state only when entering/leaving student view (change
    // detection, so plain SPA remounts don't clear self-view filters).
    if (prevViewingUserIdRef.current !== viewingUserId) {
      prevViewingUserIdRef.current = viewingUserId;
      const store = useVocabularyStore.getState();
      store.setSearchQuery("");
      store.setFilterRating("all");
      store.setFilterMastery("all");
      store.setFilterSource("all");
      setActiveTab("table");
    }
  }, [viewingUserId]);

  useEffect(() => {
    if (!acceptedReviewListWords || acceptedReviewListWords.length === 0) return;
    if (useVocabularyStore.getState().isLoading) return;
    const w = acceptedReviewListWords;
    setAcceptedReviewListWords(null);
    // Never merge a just-accepted review list into a student's read-only view
    if (useVocabularyStore.getState().viewingUserId) return;
    loadReviewListIntoQueue(w);
    const isPhrase = dominantEntryTypeIsPhrase(w);
    currentEntryType.current = isPhrase ? "phrase" : "word";
    setActiveTab(isPhrase ? "phrases" : "table");
  }, [acceptedReviewListWords, words, loadReviewListIntoQueue, setAcceptedReviewListWords]);

  useEffect(() => {
    if (searchParams.get("openReviewListShare") === "1") {
      useVocabularyStore.getState().setShowReviewListShareDialog(true);
      router.replace("/vocabulary", { scroll: false });
    }
  }, [searchParams, router]);

  const reviewQueueGlossary = useMemo(() => reviewQueue.map(toEntry), [reviewQueue]);

  const selectedWordsGlossary = useMemo(
    () => words.filter((w) => selectedWordIds.has(w.id)).map(toEntry),
    [words, selectedWordIds]
  );

  const reviewGlossary = reviewQueue.length > 0 ? reviewQueueGlossary : selectedWordsGlossary;

  const reviewRatings = useMemo(() => {
    const sourceWords =
      reviewQueue.length > 0
        ? reviewQueue
        : words.filter((w) => selectedWordIds.has(w.id));
    const ratings: Record<string, GlossaryRating> = {};
    for (const w of sourceWords) {
      if (w.rating) ratings[w.word] = w.rating;
    }
    return ratings;
  }, [reviewQueue, words, selectedWordIds]);

  const phraseStats = useMemo(() => {
    const phrases = words.filter((w) => w.entryType === "phrase");
    return {
      totalWords: phrases.length,
      ownWords: phrases.filter((w) => w.source === "own").length,
      manualWords: phrases.filter((w) => w.source === "manual").length,
      teacherWords: phrases.filter((w) => w.source === "teacher").length,
      studentWords: phrases.filter((w) => w.source === "student").length,
      dueForReview: phrases.filter(isDueForReview).length,
      mastered: phrases.filter((w) => w.masteryLevel === 5).length,
      newWords: phrases.filter(
        (w) => w.masteryLevel === 0 && w.reviewCount === 0,
      ).length,
    };
  }, [words]);

  /**
   * Real user_vocabulary rows behind the current tab's selection. Shared
   * between the Words and Phrases tabs (selection is cleared on tab switch
   * when it holds the other type). Review-list queue entries carry
   * client-only "review-list-*" ids with no DB row, so they are excluded —
   * deleting them would be a silent no-op.
   */
  const deletableIds = useMemo(
    () =>
      words
        .filter(
          (w) =>
            selectedWordIds.has(w.id) &&
            !w.id.startsWith("review-list-") &&
            (activeTab === "phrases"
              ? w.entryType === "phrase"
              : w.entryType !== "phrase")
        )
        .map((w) => w.id),
    [words, selectedWordIds, activeTab]
  );

  const isPhraseContext =
    activeTab === "phrases" ||
    (currentEntryType.current === "phrase" &&
      (activeTab === "flashcard" ||
        activeTab === "quiz" ||
        activeTab === "spelling"));
  const displayStats = isPhraseContext ? phraseStats : stats;

  const handleStartReview = useCallback(() => {
    startReview();
    currentReviewMode.current = "flashcard";
    currentEntryType.current = activeTab === "phrases" ? "phrase" : "word";
    setActiveTab("flashcard");
  }, [startReview, activeTab]);

  const handleStartPlan = useCallback(
    (
      strategy: VocabularySelectionStrategy,
      count: number,
      mode: "flashcard" | "quiz" | "spelling"
    ) => {
      setFilterRating("all");
      setFilterMastery("all");
      setFilterSource("all");
      setSearchQuery("");
      autoSelectForReview(count, strategy);
      startReview();
      currentReviewMode.current = mode;
      currentEntryType.current = "word";
      setActiveTab(mode);
    },
    [
      autoSelectForReview,
      startReview,
      setFilterRating,
      setFilterMastery,
      setFilterSource,
      setSearchQuery,
    ]
  );

  const handleTabChange = useCallback(
    (tab: TabType) => {
      if (tab === "table" || tab === "phrases") {
        const targetEntryType: "word" | "phrase" =
          tab === "phrases" ? "phrase" : "word";
        const store = useVocabularyStore.getState();
        const hasOtherTypeSelected = store.words.some(
          (w) =>
            store.selectedWordIds.has(w.id) &&
            (w.entryType ?? "word") !== targetEntryType
        );
        if (hasOtherTypeSelected) {
          store.setSelectedWordIds(new Set());
        }
      }
      if (tab === "table") currentEntryType.current = "word";
      if (tab === "phrases") currentEntryType.current = "phrase";
      if (tab === "history" || tab === "lists" || tab === "phrases") {
        setActiveTab(tab);
        return;
      }
      if (tab !== "table" && selectedWordIds.size === 0 && reviewQueue.length === 0) {
        return;
      }
      if (tab === "flashcard" || tab === "quiz" || tab === "spelling") {
        currentReviewMode.current = tab;
      }
      setActiveTab(tab);
    },
    [selectedWordIds, reviewQueue]
  );

  const handleCardFilter = useCallback(
    (opts: {
      mastery?: "all" | "due" | "new" | "mastered";
      source?: VocabularySourceFilter;
    }) => {
      setSearchQuery("");
      setFilterRating("all");
      setFilterMastery(opts.mastery ?? "all");
      setFilterSource(opts.source ?? "all");
      setActiveTab(isPhraseContext ? "phrases" : "table");
    },
    [setSearchQuery, setFilterRating, setFilterMastery, setFilterSource, isPhraseContext]
  );

  const handleReviewComplete = useCallback(
    (results: { word: string; correct: boolean; rating?: SRSAction; attempts?: number }[], ratingCounts?: VocabularyRatingCounts) => {
      if (results.length === 0) return;
      const store = useVocabularyStore.getState();
      const entryType = currentEntryType.current;
      const reviewResults: VocabularyReviewResult[] = results.map((r) => {
        const w = store.words.find(
          (vw) => vw.word.toLowerCase() === r.word.toLowerCase()
        );
        // Store values are only a fallback — the server enriches masteryAfter
        // from user_vocabulary when the review session is recorded (words
        // outside the store, e.g. review-list queue entries, send 0).
        return {
          word: r.word,
          correct: r.correct,
          masteryBefore: w?.masteryLevel ?? 0,
          masteryAfter: w?.masteryLevel ?? 0,
          rating: r.rating,
          attempts: r.attempts,
        };
      });
      fetch("/api/vocabulary/review-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: currentReviewMode.current,
          results: reviewResults,
          ratingCounts,
          entryType,
        }),
      }).catch((err) => console.error("Failed to save review session:", err));
    },
    [],
  );

  const handleReviewList = useCallback(
    async (listId: string) => {
      try {
        const res = await fetch(`/api/review-lists/${listId}`);
        if (!res.ok) return;
        const data = await res.json();
      if (data.words?.length > 0) {
        loadReviewListIntoQueue(data.words);
        const isPhrase = dominantEntryTypeIsPhrase(
          data.words as ReviewListWord[]
        );
        currentEntryType.current = isPhrase ? "phrase" : "word";
        setActiveTab(isPhrase ? "phrases" : "table");
      }
      } catch (err) {
        console.error("Failed to load review list:", err);
      }
    },
    [loadReviewListIntoQueue]
  );

  const tabs: { key: TabType; label: string; icon: React.ReactNode }[] = [
    { key: "table", label: t("vocabulary.tabWords"), icon: <Table className="h-4 w-4" /> },
    { key: "phrases", label: t("vocabulary.tabPhrases"), icon: <Combine className="h-4 w-4" /> },
    { key: "flashcard", label: t("vocabulary.tabFlashcard"), icon: <Layers className="h-4 w-4" /> },
    { key: "spelling", label: t("vocabulary.tabSpelling"), icon: <SpellCheck className="h-4 w-4" /> },
    { key: "quiz", label: t("vocabulary.tabQuiz"), icon: <ClipboardList className="h-4 w-4" /> },
    { key: "lists", label: t("vocabulary.tabLists"), icon: <ListPlus className="h-4 w-4" /> },
    { key: "history", label: t("vocabulary.tabHistory"), icon: <History className="h-4 w-4" /> },
  ];

  const visibleTabs = isStudentView
    ? tabs.filter(
        (tab) =>
          tab.key === "table" ||
          tab.key === "phrases" ||
          tab.key === "lists" ||
          tab.key === "history"
      )
    : tabs;

  const isLoading = useVocabularyStore((s) => s.isLoading);

  const handleWordAction = useCallback(
    (word: string, action: "again" | "hard" | "good" | "easy") => {
      const store = useVocabularyStore.getState();
      const srs = store.recordSRSAction(word, action);
      const review = store.updateWordReview(
        word,
        action === "again" || action === "hard" ? false : true
      );
      // Returned so the flashcard's completion can await the SRS PATCHes
      // (updateWordReview commits the new mastery level) before recording
      // the review session.
      return Promise.all([srs, review]);
    },
    []
  );

  const handleWordResult = useCallback((word: string, correct: boolean) => {
    const store = useVocabularyStore.getState();
    // Return the promise (SRS outcome) so the spelling games' result screens
    // can surface the "leveled up / next review" card.
    return store.updateWordReview(word, correct);
  }, []);

  return (
    <div className="py-4">
      <div className="mb-6 flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold flex items-center gap-2">
              <BookMarked className="h-5 w-5 text-indigo-500" />
              {t("vocabulary.title")}
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => setShowHelp(true)}
                title={t("vocabulary.help.title")}
              >
                <HelpCircle className="h-4 w-4 text-muted-foreground" />
              </Button>
            </h1>
          </div>
          {headerSlot}
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("vocabulary.subtitle")}
        </p>
      </div>

      {isTeacherOrAbove && (
        <StudentViewFilters
          role={
            (session?.user?.role as "teacher" | "admin" | "super-admin") ??
            "teacher"
          }
        />
      )}

      {isStudentView && (
        <div className="flex items-center gap-2 mb-4 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
          <Eye className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-sm font-medium text-amber-700 dark:text-amber-300 truncate">
            {t("vocabulary.studentView.banner", {
              name: viewingUserName || viewingUserId,
            })}
          </span>
          <div className="flex-1" />
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs shrink-0"
            onClick={() => fetchVocabulary(null)}
          >
            {t("vocabulary.studentView.backToMine")}
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <LoaderCircle className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : words.length === 0 ? (
        isStudentView ? (
          <div className="text-center py-20">
            <BookOpen className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
            <h2 className="text-lg font-medium mb-2">
              {t("vocabulary.studentView.emptyTitle")}
            </h2>
            <p className="text-muted-foreground mb-4">
              {t("vocabulary.studentView.emptyDesc")}
            </p>
          </div>
        ) : (
        <div className="text-center py-20">
          <BookOpen className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
          <h2 className="text-lg font-medium mb-2">
            {t("vocabulary.emptyTitle")}
          </h2>
          <p className="text-muted-foreground mb-4">
            {t("vocabulary.emptyDesc")}
          </p>
          <Link href="/">
            <Button>{t("vocabulary.startReading")}</Button>
          </Link>
        </div>
        )
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
            {!isStudentView && <DailyWordCard />}
            <div className={cn(
              "bg-card border rounded-lg p-3 transition-all",
              filterMastery === "all" && filterSource === "all" && "ring-2 ring-primary/40"
            )}>
              <button
                type="button"
                onClick={() => handleCardFilter({})}
                title={t("vocabulary.stats.clickToFilter")}
                className="text-left w-full cursor-pointer hover:bg-accent/50 rounded-md transition-colors"
              >
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <BookMarked className="h-4 w-4" />
                  {t(
                    isPhraseContext
                      ? "vocabulary.stats.totalPhrase"
                      : "vocabulary.stats.total"
                  )}
                </div>
                <div className="text-2xl font-bold">{displayStats.totalWords}</div>
              </button>
              <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => handleCardFilter({ source: "own" })}
                  title={t(
                    isPhraseContext
                      ? "vocabulary.stats.ownHintPhrase"
                      : "vocabulary.stats.ownHint"
                  )}
                  className={cn(
                    "cursor-pointer hover:text-foreground transition-colors",
                    filterSource === "own" && "text-foreground font-medium underline underline-offset-2"
                  )}
                >
                  {t("vocabulary.stats.own")}: {displayStats.ownWords}
                </button>
                <button
                  type="button"
                  onClick={() => handleCardFilter({ source: "manual" })}
                  title={t(
                    isPhraseContext
                      ? "vocabulary.stats.manualHintPhrase"
                      : "vocabulary.stats.manualHint"
                  )}
                  className={cn(
                    "cursor-pointer hover:text-foreground transition-colors",
                    filterSource === "manual" && "text-foreground font-medium underline underline-offset-2"
                  )}
                >
                  {t("vocabulary.stats.manual")}: {displayStats.manualWords}
                </button>
                <button
                  type="button"
                  onClick={() => handleCardFilter({ source: "teacher" })}
                  title={t(
                    isPhraseContext
                      ? "vocabulary.stats.teacherHintPhrase"
                      : "vocabulary.stats.teacherHint"
                  )}
                  className={cn(
                    "cursor-pointer hover:text-foreground transition-colors",
                    filterSource === "teacher" && "text-foreground font-medium underline underline-offset-2"
                  )}
                >
                  {t("vocabulary.stats.teacher")}: {displayStats.teacherWords}
                </button>
                <button
                  type="button"
                  onClick={() => handleCardFilter({ source: "student" })}
                  title={t(
                    isPhraseContext
                      ? "vocabulary.stats.studentHintPhrase"
                      : "vocabulary.stats.studentHint"
                  )}
                  className={cn(
                    "cursor-pointer hover:text-foreground transition-colors",
                    filterSource === "student" && "text-foreground font-medium underline underline-offset-2"
                  )}
                >
                  {t("vocabulary.stats.student")}: {displayStats.studentWords}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCardFilter({ mastery: "due" })}
              title={t("vocabulary.stats.clickToFilter")}
              className={cn(
                "bg-card border rounded-lg p-3 text-left cursor-pointer hover:bg-accent/50 hover:shadow-md active:scale-[0.98] transition-all",
                filterMastery === "due" && "ring-2 ring-orange-400"
              )}
            >
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Clock className="h-4 w-4 text-orange-500" />
                {t("vocabulary.stats.due")}
              </div>
              <div className="text-2xl font-bold text-orange-500">
                {displayStats.dueForReview}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleCardFilter({ mastery: "mastered" })}
              title={t("vocabulary.stats.clickToFilter")}
              className={cn(
                "bg-card border rounded-lg p-3 text-left cursor-pointer hover:bg-accent/50 hover:shadow-md active:scale-[0.98] transition-all",
                filterMastery === "mastered" && "ring-2 ring-green-400"
              )}
            >
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                {t("vocabulary.stats.mastered")}
              </div>
              <div className="text-2xl font-bold text-green-500">
                {displayStats.mastered}
              </div>
            </button>
            <button
              type="button"
              onClick={() => handleCardFilter({ mastery: "new" })}
              title={t("vocabulary.stats.clickToFilter")}
              className={cn(
                "bg-card border rounded-lg p-3 text-left cursor-pointer hover:bg-accent/50 hover:shadow-md active:scale-[0.98] transition-all",
                filterMastery === "new" && "ring-2 ring-blue-400"
              )}
            >
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                <Brain className="h-4 w-4 text-blue-500" />
                {t(
                  isPhraseContext
                    ? "vocabulary.stats.newPhrase"
                    : "vocabulary.stats.new"
                )}
              </div>
              <div className="text-2xl font-bold text-blue-500">
                {displayStats.newWords}
              </div>
            </button>
          </div>

          {(activeTab === "table" || activeTab === "phrases") && (
            <>
              <div className="flex items-center gap-2 mb-4">
                {!isStudentView && (
                  <AutoSelectPanel entryType={activeTab === "phrases" ? "phrase" : "word"} />
                )}
                <div className="flex-1" />
                <div className="flex items-center gap-2 flex-wrap justify-end">
                <ExportPanel entryType={activeTab === "phrases" ? "phrase" : "word"} />
                </div>
              </div>
              {!isStudentView && selectedWordIds.size > 0 && (
                <div className="flex items-center gap-3 mb-4 p-3 bg-primary/5 border border-primary/20 rounded-lg flex-wrap">
                  <span className="text-sm font-medium">
                    {t(
                      activeTab === "phrases"
                        ? "vocabulary.selectedPhrasesCount"
                        : "vocabulary.selectedCount",
                      {
                        count: selectedWordIds.size,
                      }
                    )}
                  </span>
                  <div className="flex-1" />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAddToListOpen(true)}
                  >
                    <ListPlus className="h-4 w-4 mr-1" />
                    {t("vocabulary.reviewLists.addToList")}
                  </Button>
                  {isTeacherOrAbove && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShareOpen(true)}
                    >
                      <Share2 className="h-4 w-4 mr-1" />
                      {t("vocabulary.share.button")}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={handleStartReview}
                    className="shadow-[0_0_10px_2px_rgba(56,189,248,0.5)] dark:shadow-[0_0_10px_2px_rgba(125,211,252,0.6)] hover:shadow-[0_0_14px_4px_rgba(56,189,248,0.6)] dark:hover:shadow-[0_0_14px_4px_rgba(125,211,252,0.7)]"
                  >
                    {t("vocabulary.startReview")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearSelection}
                  >
                    {t("vocabulary.clearSelection")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 dark:text-red-400 dark:hover:text-red-300"
                    disabled={deletableIds.length === 0}
                    title={
                      deletableIds.length === 0
                        ? t("vocabulary.deleteDialog.nothingDeletable")
                        : undefined
                    }
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-1" />
                    {t("vocabulary.deleteSelected")}
                  </Button>
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap gap-1 mb-4 border-b">
            {visibleTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => handleTabChange(tab.key)}
                disabled={
                  tab.key !== "table" &&
                  tab.key !== "history" &&
                  tab.key !== "lists" &&
                  tab.key !== "phrases" &&
                  selectedWordIds.size === 0 &&
                  reviewQueue.length === 0
                }
                className={cn(
                  "flex items-center gap-2 px-3 py-2 sm:px-4 text-sm font-medium transition-colors",
                  "border-b-2 -mb-px",
                  activeTab === tab.key
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                  tab.key !== "table" &&
                    tab.key !== "history" &&
                    tab.key !== "lists" &&
                    tab.key !== "phrases" &&
                    selectedWordIds.size === 0 &&
                    reviewQueue.length === 0 &&
                    "opacity-40 cursor-not-allowed"
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {activeTab === "table" && <VocabularyTable key={viewKey} />}
          {activeTab === "phrases" && <PhrasesTab key={viewKey} />}
          {activeTab === "flashcard" && (
            <VocabularyFlashcard
              glossary={reviewGlossary}
              mergedRatings={reviewRatings}
              onWordAction={handleWordAction}
              onComplete={handleReviewComplete}
              disableSessionGlossary
            />
          )}
          {activeTab === "quiz" && (
            <VocabularyQuiz
              glossary={reviewGlossary}
              mergedRatings={reviewRatings}
              onWordResult={handleWordResult}
              onComplete={handleReviewComplete}
              disableSessionGlossary
            />
          )}
          {activeTab === "spelling" && (
            <VocabularySpelling
              glossary={reviewGlossary}
              mergedRatings={reviewRatings}
              onWordResult={handleWordResult}
              onComplete={handleReviewComplete}
              disableSessionGlossary
            />
          )}
          {activeTab === "history" && (
            <ReviewHistory key={viewKey} userId={viewingUserId} />
          )}
          {activeTab === "lists" && (
            <ReviewListsTab
              key={viewKey}
              userId={viewingUserId}
              onReviewList={handleReviewList}
            />
          )}
          <ShareVocabularyDialog
            open={shareOpen}
            onOpenChange={setShareOpen}
            selectedWordIds={selectedWordIds}
            wordCount={selectedWordIds.size}
            entryType={activeTab === "phrases" ? "phrase" : "word"}
          />
          <AddToReviewListDialog
            open={addToListOpen}
            onOpenChange={setAddToListOpen}
          />
          <DeleteWordsDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            ids={deletableIds}
            entryType={activeTab === "phrases" ? "phrase" : "word"}
          />
          {!isStudentView && <StudyPlanDialog onStartPlan={handleStartPlan} />}

          <HelpDialog
            open={showHelp}
            onOpenChange={setShowHelp}
            isTeacherOrAbove={isTeacherOrAbove}
          />
        </>
      )}
    </div>
  );
}

export default VocabularyContainer;
