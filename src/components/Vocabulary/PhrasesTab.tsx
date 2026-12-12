"use client";

import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Inbox,
  ArrowUpDown,
  Search,
  Filter,
  X,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  ListChecks,
  Volume2,
  Languages,
  LoaderCircle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { useVocabularyStore } from "@/store/vocabulary";
import { useSettingStore } from "@/store/setting";
import { useVocabularyExampleTranslation } from "@/hooks/useVocabularyExampleTranslation";
import { getMasteryColor, isDueForReview } from "@/utils/srs";
import { formatDateLong } from "@/utils/formatDate";
import { speakWord, stopSpeaking, unlockAudio } from "@/utils/tts";
import { cn } from "@/utils/style";

type SortField = "word" | "rating" | "mastery" | "lastReviewed" | "createdAt";
type SortOrder = "asc" | "desc";

const RATING_SORT: Record<string, number> = { hard: 3, medium: 2, easy: 1 };

export default function PhrasesTab() {
  const { t, i18n } = useTranslation();
  const {
    words,
    selectedWordIds,
    toggleWordSelection,
    searchQuery,
    setSearchQuery,
    filterRating,
    setFilterRating,
    filterMastery,
    setFilterMastery,
    filterSource,
    setFilterSource,
    activeReviewListWordIds,
    exitReviewList,
    viewingUserId,
    showPhrasesSelectedOnly,
    setShowPhrasesSelectedOnly,
  } = useVocabularyStore();
  const readOnly = !!viewingUserId;
  const {
    mode,
    accessPassword,
    ttsModel,
    ttsVoice,
    ttsPlaybackRate,
    openaicompatibleApiKey,
    openaicompatibleApiProxy,
  } = useSettingStore();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // On-demand Chinese translation of example sentences (persisted to
  // user_vocabulary.example_zh via the vocabulary store).
  const {
    translateOne,
    translateAll,
    toggleAll,
    translatingWord,
    isBatchTranslating,
    hiddenWords,
  } = useVocabularyExampleTranslation();

  const handleSpeak = useCallback(
    async (phrase: string) => {
      if (!phrase) return;
      await unlockAudio();
      await speakWord({
        word: phrase,
        model: ttsModel,
        voice: ttsVoice,
        speed: ttsPlaybackRate,
        mode,
        openaicompatibleApiKey,
        openaicompatibleApiProxy,
        accessPassword,
        audioRef,
        onError: (msg) => toast.error(msg),
      });
    },
    [ttsModel, ttsVoice, ttsPlaybackRate, mode, openaicompatibleApiKey, openaicompatibleApiProxy, accessPassword],
  );

  useEffect(() => () => stopSpeaking(), []);
  const [sortField, setSortField] = useState<SortField>("word");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState(1);
  const hasEverSelected = selectedWordIds.size > 0;
  const effectiveShowSelectedOnly = showPhrasesSelectedOnly && hasEverSelected;

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMastery, filterSource, filterRating, searchQuery, showPhrasesSelectedOnly]);

  const allPhrases = useMemo(
    () => words.filter((w) => w.entryType === "phrase"),
    [words],
  );

  const filteredPhrases = useMemo(() => {
    let result = activeReviewListWordIds
      ? allPhrases.filter((p) => activeReviewListWordIds.has(p.id))
      : allPhrases;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (p) =>
          p.word.toLowerCase().includes(q) ||
          p.englishDefinition.toLowerCase().includes(q) ||
          p.chineseDefinition.includes(searchQuery) ||
          p.partOfSpeech.toLowerCase().includes(q),
      );
    }

    if (filterRating !== "all") {
      result = result.filter((p) => p.rating === filterRating);
    }

    if (filterMastery === "due") {
      result = result.filter(isDueForReview);
    } else if (filterMastery === "new") {
      result = result.filter((p) => p.masteryLevel === 0 && p.reviewCount === 0);
    } else if (filterMastery === "mastered") {
      result = result.filter((p) => p.masteryLevel === 5);
    }

    if (filterSource !== "all") {
      result = result.filter((p) => p.source === filterSource);
    }

    if (effectiveShowSelectedOnly) {
      result = result.filter((p) => selectedWordIds.has(p.id));
    }

    result = [...result].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "word":
          cmp = a.word.localeCompare(b.word);
          break;
        case "rating":
          cmp =
            (RATING_SORT[a.rating || ""] || 0) -
            (RATING_SORT[b.rating || ""] || 0);
          break;
        case "mastery":
          cmp = a.masteryLevel - b.masteryLevel;
          break;
        case "lastReviewed":
          cmp = a.lastReviewedAt - b.lastReviewedAt;
          break;
        case "createdAt":
          cmp = a.createdAt - b.createdAt;
          break;
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });

    return result;
  }, [
    allPhrases,
    searchQuery,
    filterRating,
    filterMastery,
    filterSource,
    sortField,
    sortOrder,
    effectiveShowSelectedOnly,
    selectedWordIds,
    activeReviewListWordIds,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredPhrases.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pagedPhrases = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPhrases.slice(start, start + pageSize);
  }, [filteredPhrases, safePage, pageSize]);

  const resetPage = useCallback(() => setCurrentPage(1), []);

  const handleSort = useCallback(
    (field: SortField) => {
      if (sortField === field) {
        setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
      } else {
        setSortField(field);
        setSortOrder("asc");
      }
    },
    [sortField],
  );

  // Translate-all scope: this tab's entries (phrases), narrowed to the active
  // review list when one is being viewed.
  const translatablePhrases = useMemo(() => {
    const base = activeReviewListWordIds
      ? words.filter((w) => activeReviewListWordIds.has(w.id))
      : words.filter((w) => w.entryType === "phrase");
    return base.filter((w) => w.example);
  }, [words, activeReviewListWordIds]);
  const pendingExampleCount = translatablePhrases.filter((w) => !w.exampleZh).length;
  // Header icon tint: primary while any translation is visible, muted when
  // all are hidden (the icon doubles as the show/hide-all toggle once every
  // example is translated).
  const anyTranslationVisible = translatablePhrases.some(
    (w) => w.exampleZh && !hiddenWords.has(w.word),
  );

  // Example cell with an on-demand Chinese translation toggle (same UX as the
  // main-page glossary); translation comes from the persisted `exampleZh`.
  const renderExampleCell = (w: VocabularyWord) => {
    if (!w.example) return "-";
    const example = w.example;
    const isTranslating = translatingWord === w.word;
    const isHidden = hiddenWords.has(w.word);
    // Tooltip follows the row's own action — generate vs show/hide (state
    // already in scope, so this costs nothing).
    const rowActionLabel = w.exampleZh
      ? t("reading.glossary.toggleExampleTranslation")
      : t("reading.glossary.translateExample");
    return (
      <div className="space-y-1">
        <div className="flex items-start gap-1">
          <span className="italic">{example}</span>
          <button
            type="button"
            onClick={() => translateOne(w.word, example)}
            disabled={readOnly || isBatchTranslating || (!!translatingWord && !isTranslating)}
            className="shrink-0 rounded-md p-1 hover:bg-accent"
            aria-label={rowActionLabel}
            aria-pressed={!!w.exampleZh && !isHidden}
            title={rowActionLabel}
          >
            {isTranslating ? (
              <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : (
              <Languages
                className={cn(
                  "h-4 w-4",
                  w.exampleZh && !isHidden ? "text-primary" : "text-muted-foreground"
                )}
              />
            )}
          </button>
        </div>
        {w.exampleZh && !isHidden && (
          <p className="font-noto-sans-tc not-italic text-sm text-foreground/80">{w.exampleZh}</p>
        )}
      </div>
    );
  };

  const allSelected =
    pagedPhrases.length > 0 &&
    pagedPhrases.every((p) => selectedWordIds.has(p.id));

  const handleSelectAll = useCallback(() => {
    if (allSelected) {
      const idsToRemove = new Set(pagedPhrases.map((p) => p.id));
      const next = new Set(
        [...selectedWordIds].filter((id) => !idsToRemove.has(id)),
      );
      useVocabularyStore.getState().setSelectedWordIds(next);
    } else {
      const next = new Set([
        ...selectedWordIds,
        ...pagedPhrases.map((p) => p.id),
      ]);
      useVocabularyStore.getState().setSelectedWordIds(next);
    }
  }, [allSelected, pagedPhrases, selectedWordIds]);

  const getRatingLabel = (rating: GlossaryRating | null) => {
    if (!rating) return "-";
    return t(`vocabulary.ratings.${rating}`);
  };

  const getRatingDot = (rating: GlossaryRating | null) => {
    if (!rating) {
      return (
        <span className="w-2 h-2 rounded-full bg-gray-300 dark:bg-gray-600 inline-block" />
      );
    }
    const colors: Record<string, string> = {
      hard: "bg-red-500",
      medium: "bg-yellow-500",
      easy: "bg-green-500",
    };
    return (
      <span
        className={cn("w-2 h-2 rounded-full inline-block", colors[rating])}
      />
    );
  };

  const hasActiveFilters =
    filterRating !== "all" ||
    filterMastery !== "all" ||
    filterSource !== "all" ||
    searchQuery !== "";

  return (
    <div>
      {allPhrases.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Inbox className="h-12 w-12 mx-auto mb-3 opacity-40" />
          <p>{t("vocabulary.phrases.empty")}</p>
          <p className="text-xs mt-1">{t("vocabulary.phrases.emptyHint")}</p>
        </div>
      ) : (
        <>
          {activeReviewListWordIds && (
            <div className="flex items-center gap-2 mb-4 p-3 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-lg">
              <ListChecks className="h-4 w-4 text-indigo-500 shrink-0" />
              <span className="text-sm font-medium text-indigo-700 dark:text-indigo-300">
                {t("vocabulary.reviewLists.viewingList", { count: activeReviewListWordIds.size })}
              </span>
              <div className="flex-1" />
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={exitReviewList}
              >
                {t("vocabulary.reviewLists.backToMyVocab")}
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("vocabulary.phrases.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  resetPage();
                }}
                className="pl-9 h-9"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              <Button
                variant={filterRating !== "all" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  const ratings: Array<GlossaryRating | "all"> = [
                    "all",
                    "hard",
                    "medium",
                    "easy",
                  ];
                  const idx = ratings.indexOf(filterRating);
                  setFilterRating(ratings[(idx + 1) % ratings.length]);
                  resetPage();
                }}
                className="h-9"
              >
                <Filter className="h-3.5 w-3.5 mr-1" />
                {filterRating === "all"
                  ? t("vocabulary.allRatings")
                  : filterRating === "hard"
                    ? t("vocabulary.hardOnly")
                    : filterRating === "medium"
                      ? t("vocabulary.mediumOnly")
                      : t("vocabulary.easyOnly")}
              </Button>
              <Button
                variant={filterMastery !== "all" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  const options: Array<"all" | "due" | "new" | "mastered"> = [
                    "all",
                    "due",
                    "new",
                    "mastered",
                  ];
                  const idx = options.indexOf(filterMastery);
                  setFilterMastery(options[(idx + 1) % options.length]);
                  resetPage();
                }}
                className="h-9"
              >
                {filterMastery === "all"
                  ? t("vocabulary.allLevels")
                  : filterMastery === "due"
                    ? t("vocabulary.dueOnly")
                    : filterMastery === "new"
                      ? t("vocabulary.newOnly")
                      : t("vocabulary.masteredOnly")}
              </Button>
              <Button
                variant={filterSource !== "all" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  const options: VocabularySourceFilter[] = [
                    "all",
                    "own",
                    "manual",
                    "teacher",
                    "student",
                  ];
                  const idx = options.indexOf(filterSource);
                  setFilterSource(options[(idx + 1) % options.length]);
                  resetPage();
                }}
                className="h-9"
              >
                <UserCheck className="h-3.5 w-3.5 mr-1" />
                {filterSource === "all"
                  ? t("vocabulary.allSources")
                  : filterSource === "own"
                    ? t("vocabulary.ownOnly")
                    : filterSource === "manual"
                    ? t("vocabulary.manualOnly")
                    : filterSource === "teacher"
                      ? t("vocabulary.teacherOnly")
                      : t("vocabulary.studentOnly")}
              </Button>
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setFilterRating("all");
                    setFilterMastery("all");
                    setFilterSource("all");
                    resetPage();
                  }}
                  className="h-9"
                >
                  <X className="h-3.5 w-3.5 mr-1" />
                  {t("vocabulary.clearFilters")}
                </Button>
              )}
              {!readOnly && hasEverSelected && !effectiveShowSelectedOnly && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowPhrasesSelectedOnly(true);
                    resetPage();
                  }}
                  className="h-9 animate-pulse ring-2 ring-sky-400 dark:ring-sky-300 ring-offset-1 ring-offset-background shadow-[0_0_8px_1px_rgba(56,189,248,0.5)] dark:shadow-[0_0_8px_1px_rgba(125,211,252,0.6)]"
                >
                  <Eye className="h-3.5 w-3.5 mr-1" />
                  {t("vocabulary.showSelected")}
                </Button>
              )}
              {!readOnly && hasEverSelected && effectiveShowSelectedOnly && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setShowPhrasesSelectedOnly(false);
                    resetPage();
                  }}
                  className="h-9"
                >
                  <EyeOff className="h-3.5 w-3.5 mr-1" />
                  {t("vocabulary.showAll")}
                </Button>
              )}
            </div>
          </div>

          <div className="text-xs text-muted-foreground mb-2 flex items-center justify-between">
            <span>
              {activeReviewListWordIds
                ? t("vocabulary.reviewLists.listWords", { count: filteredPhrases.length })
                : t("vocabulary.phrases.showingPhrases", {
                    count: filteredPhrases.length,
                    total: allPhrases.length,
                  })}
            </span>
            <span>
              {t("vocabulary.pageInfo", { page: safePage, total: totalPages })}
            </span>
          </div>

          <div className="overflow-x-auto border rounded-md">
            <Table>
              <TableHeader>
                <TableRow>
                  {!readOnly && (
                    <TableHead className="w-[40px]">
                      <Checkbox
                        checked={allSelected}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                  )}
                  <TableHead className="w-[160px]">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSort("word")}
                      className="-ml-3"
                    >
                      {t("vocabulary.phrases.colPhrase")}
                      <ArrowUpDown className="ml-1 h-3 w-3" />
                    </Button>
                  </TableHead>
                  <TableHead className="w-[80px]">
                    {t("vocabulary.syllabification")}
                  </TableHead>
                  <TableHead className="w-[90px] hidden sm:table-cell">
                    {t("vocabulary.partOfSpeech")}
                  </TableHead>
                  <TableHead>{t("vocabulary.englishDefinition")}</TableHead>
                  <TableHead className="w-[180px] hidden md:table-cell">
                    {t("vocabulary.chineseDefinition")}
                  </TableHead>
                  <TableHead>
                <div className="flex items-center gap-1">
                  {t("vocabulary.example")}
                  {(translatablePhrases.length > 0 || isBatchTranslating) && (
                    <button
                      type="button"
                      onClick={() => (pendingExampleCount > 0 ? translateAll(translatablePhrases) : toggleAll(translatablePhrases))}
                      disabled={readOnly || isBatchTranslating}
                      className="rounded-md p-1 hover:bg-accent"
                      aria-label={pendingExampleCount > 0 ? t("reading.glossary.translateExamples") : t("reading.glossary.toggleExampleTranslations")}
                      title={pendingExampleCount > 0 ? t("reading.glossary.translateExamples") : t("reading.glossary.toggleExampleTranslations")}
                    >
                      {isBatchTranslating ? (
                        <LoaderCircle className="h-4 w-4 animate-spin text-primary" />
                      ) : (
                        <Languages
                          className={cn(
                            "h-4 w-4",
                            anyTranslationVisible ? "text-primary" : "text-muted-foreground hover:text-foreground"
                          )}
                        />
                      )}
                    </button>
                  )}
                </div>
              </TableHead>
                  <TableHead className="w-[80px]">
                    {t("vocabulary.source")}
                  </TableHead>
                  <TableHead className="w-[80px]">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSort("rating")}
                      className="-ml-3"
                    >
                      {t("vocabulary.rating")}
                      <ArrowUpDown className="ml-1 h-3 w-3" />
                    </Button>
                  </TableHead>
                  <TableHead className="w-[60px]">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSort("mastery")}
                      className="-ml-3"
                    >
                      {t("vocabulary.mastery")}
                      <ArrowUpDown className="ml-1 h-3 w-3" />
                    </Button>
                  </TableHead>
                  <TableHead className="w-[140px]">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSort("lastReviewed")}
                      className="-ml-3"
                    >
                      {t("vocabulary.lastReviewed")}
                      <ArrowUpDown className="ml-1 h-3 w-3" />
                    </Button>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedPhrases.map((p) => (
                  <TableRow
                    key={p.id}
                    className={cn(
                      "hover:bg-muted/30",
                      selectedWordIds.has(p.id) && "bg-primary/5",
                    )}
                  >
                    {!readOnly && (
                      <TableCell>
                        <Checkbox
                          checked={selectedWordIds.has(p.id)}
                          onCheckedChange={() => toggleWordSelection(p.id)}
                        />
                      </TableCell>
                    )}
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSpeak(p.word)}
                          className="shrink-0 rounded-md p-1 hover:bg-accent"
                          aria-label={t("vocabulary.phrases.listen", { phrase: p.word })}
                        >
                          <Volume2 className="h-4 w-4 text-muted-foreground" />
                        </button>
                        <span>{p.word}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {p.syllabification || "-"}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <span className="text-xs rounded-full bg-primary/10 text-primary px-2 py-0.5">
                        {p.partOfSpeech || "-"}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.englishDefinition}
                    </TableCell>
                    <TableCell className="font-noto-sans-tc text-muted-foreground hidden md:table-cell">
                      {p.chineseDefinition}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {renderExampleCell(p)}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-medium",
                          p.source === "teacher"
                            ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
                            : p.source === "manual"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                            : p.source === "student"
                              ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
                        )}
                      >
                        {t(`vocabulary.sourceLabels.${p.source}`)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {getRatingDot(p.rating)}
                        <span className="text-xs text-muted-foreground">
                          {getRatingLabel(p.rating)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-medium",
                          getMasteryColor(p.masteryLevel),
                        )}
                      >
                        {t(`vocabulary.masteryLevels.${p.masteryLevel}`)}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-normal leading-tight">
                      {p.lastReviewedAt
                        ? formatDateLong(p.lastReviewedAt, i18n.language)
                        : t("vocabulary.never")}
                    </TableCell>
                  </TableRow>
                ))}
                {pagedPhrases.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={readOnly ? 10 : 11}
                      className="text-center py-8 text-muted-foreground"
                    >
                      {t("vocabulary.phrases.noPhrasesMatch")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredPhrases.length > pageSize && (
            <div className="flex items-center justify-between mt-3">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">
                  {t("vocabulary.rowsPerPage")}:
                </span>
                {[25, 50, 75, 100].map((size) => (
                  <button
                    key={size}
                    onClick={() => {
                      setPageSize(size);
                      setCurrentPage(1);
                    }}
                    className={cn(
                      "px-2 py-0.5 text-xs rounded transition-colors",
                      pageSize === size
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => p - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => {
                    if (totalPages <= 7) return true;
                    if (p === 1 || p === totalPages) return true;
                    return Math.abs(p - safePage) <= 1;
                  })
                  .reduce<(number | "ellipsis")[]>(
                    (acc, p, i, arr) => {
                      if (i > 0 && p - (arr[i - 1] as number) > 1) {
                        acc.push("ellipsis");
                      }
                      acc.push(p);
                      return acc;
                    },
                    [],
                  )
                  .map((item, i) =>
                    item === "ellipsis" ? (
                      <span
                        key={`e${i}`}
                        className="text-xs text-muted-foreground px-1"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        onClick={() => setCurrentPage(item)}
                        className={cn(
                          "h-7 w-7 text-xs rounded transition-colors",
                          safePage === item
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted",
                        )}
                      >
                        {item}
                      </button>
                    ),
                  )}
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
