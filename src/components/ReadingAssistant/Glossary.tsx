"use client";
import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import { toast } from "sonner";
import { generateText } from "ai";
import { BookMarked, LoaderCircle, FileDown, FileSpreadsheet, ChevronDown, Table, Layers, ClipboardList, SpellCheck, ArrowUpDown, ExternalLink, Sword, Combine, Volume2, Info, Wand2, ListPlus, Languages } from "lucide-react";
import Link from "next/link";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table as DocxTable,
  TableRow as DocxTableRow,
  TableCell as DocxTableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  ShadingType,
  HeadingLevel,
  convertInchesToTwip,
  PageOrientation,
} from "docx";
import { saveAs } from "file-saver";
import ExcelJS from "exceljs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateTime } from "@/utils/formatDate";
import {
  Table as DataTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import GuideDialog from "@/components/Internal/GuideDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useReadingStore } from "@/store/reading";
import { useSettingStore } from "@/store/setting";
import { useVocabularyStore } from "@/store/vocabulary";
import { useBattleStore } from "@/store/battle";
import useReadingAssistant from "@/hooks/useReadingAssistant";
import useModelProvider from "@/hooks/useAiProvider";
import { parseError } from "@/utils/error";
import { translateGlossaryExamplePrompt } from "@/constants/readingPrompts";
import { sanitizeExampleTranslation } from "@/utils/text";
import { speakWord, stopSpeaking, unlockAudio } from "@/utils/tts";
import { MIN_GAME_WORDS } from "@/utils/vocabulary";

import { cn } from "@/utils/style";
import VocabularyFlashcard from "./VocabularyFlashcard";
import VocabularyQuiz from "./VocabularyQuiz";
import VocabularySpelling from "./VocabularySpelling";
import CreateReviewListDialog from "./CreateReviewListDialog";

type TabType = "table" | "phrases" | "flashcard" | "quiz" | "spelling";
type SortField = "word" | "partOfSpeech" | null;
type SortOrder = "asc" | "desc";

function isMultiWord(word: string): boolean {
  return word.trim().split(/\s+/).length > 1;
}

/** Parallel AI calls used by the "translate all examples" batch. */
const TRANSLATE_EXAMPLES_CONCURRENCY = 4;

function Glossary() {
  const { t } = useTranslation();
  const { extractedText, highlightedWords, glossary, setGlossaryExampleZh, setGenerating } = useReadingStore();
  const { activeGenerations, generateGlossary, suggestVocabulary } = useReadingAssistant();
  const {
    mode,
    accessPassword,
    ttsModel,
    ttsVoice,
    ttsPlaybackRate,
    openaicompatibleApiKey,
    openaicompatibleApiProxy,
    sentenceAnalysisModel,
  } = useSettingStore();
  const [activeTab, setActiveTab] = useState<TabType>("table");
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [reviewListOpen, setReviewListOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { createModelProvider } = useModelProvider();

  // On-demand Chinese translation of example sentences (Words/Phrases tables).
  // Translations live on the glossary entry (`exampleZh`) — persisted to the DB
  // via the store's syncToAPI (localStorage for anonymous users), so they
  // survive SPA navigation and page reloads. Only view state stays
  // component-local: which rows are collapsed, and which single row is
  // generating right now (granular per-row class, like evaluatingId).
  const [hiddenExampleWords, setHiddenExampleWords] = useState<Set<string>>(new Set());
  const [translatingExampleWord, setTranslatingExampleWord] = useState<string | null>(null);

  const handleSpeak = useCallback(
    async (word: string) => {
      if (!word) return;
      await unlockAudio();
      await speakWord({
        word,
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

  const shouldOpenBattle = useBattleStore((s) => s.shouldOpenBattle);

  useEffect(() => {
    if (shouldOpenBattle) {
      setActiveTab("spelling");
      document.getElementById("section-glossary")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [shouldOpenBattle]);

  const isGenerating = !!activeGenerations["glossary"];
  const isSuggesting = !!activeGenerations["vocabulary-suggest"];
  // Advisory (not a gate): spelling and quiz need MIN_GAME_WORDS glossary
  // entries, which requires at least that many highlighted words. Hidden once
  // a full-size glossary exists — the games themselves enforce the minimum.
  const belowGameMinimum =
    glossary.length < MIN_GAME_WORDS &&
    highlightedWords.length > 0 &&
    highlightedWords.length < MIN_GAME_WORDS;

  // Target-total semantics: the dropdown picks the desired TOTAL word count;
  // only the deficit is requested (excluding already-selected words in the
  // prompt), so e.g. 5 selected + target 10 → 5 more words.
  const [suggestTarget, setSuggestTarget] = useState(10);
  const suggestDeficit = Math.max(0, suggestTarget - highlightedWords.length);

  const handleSuggestMore = useCallback(async () => {
    if (suggestDeficit === 0) return;
    const added = await suggestVocabulary(suggestDeficit, highlightedWords);
    // Auto-regenerate to finish what the banner promised: suggestions that
    // actually landed + glossary still under the game minimum → refresh
    // definitions so the games unlock without a second manual step. Skipped
    // when nothing new was added (banner stays, no wasted AI call).
    // generateGlossary has its own double-run guard, spinner and toast.
    // Read the glossary from the store — the closure value is stale after
    // the await (e.g. a manual Regenerate during the suggest).
    if (added.length > 0 && useReadingStore.getState().glossary.length < MIN_GAME_WORDS) {
      await generateGlossary();
    }
  }, [suggestVocabulary, generateGlossary, suggestDeficit, highlightedWords]);

  const sortedGlossary = useMemo(() => {
    if (!sortField) return glossary;
    const sorted = [...glossary];
    sorted.sort((a, b) => {
      let comparison = 0;
      if (sortField === "word") {
        comparison = a.word.localeCompare(b.word);
      } else if (sortField === "partOfSpeech") {
        comparison = (a.partOfSpeech || "").localeCompare(b.partOfSpeech || "");
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });
    return sorted;
  }, [glossary, sortField, sortOrder]);

  const wordEntries = useMemo(
    () => sortedGlossary.filter((entry) => !isMultiWord(entry.word)),
    [sortedGlossary],
  );
  const phraseEntries = useMemo(
    () => sortedGlossary.filter((entry) => isMultiWord(entry.word)),
    [sortedGlossary],
  );

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  }, [sortField, sortOrder]);

  // Languages icon on an example sentence: first click generates the
  // Traditional Chinese translation via AI and persists it on the glossary
  // entry (store → DB); further clicks toggle visibility (no re-billing).
  // One single-row translation at a time, and never while "translate all" runs.
  const isTranslatingAll = !!activeGenerations["glossary-example-zh"];
  // Mirror a fresh translation into the /vocabulary word bank immediately, so
  // it shows on /vocabulary without waiting for the next glossary sync (the
  // sync upsert also carries exampleZh with a blank-never-clobbers rule; this
  // PATCH keeps the bank in lockstep right away). Fire-and-forget.
  const persistExampleZhToBank = useCallback((word: string, translation: string) => {
    fetch("/api/vocabulary/word", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word, exampleZh: translation }),
    }).catch(() => {});
  }, []);
  const handleTranslateExample = useCallback(
    async (word: string, example: string) => {
      if (useReadingStore.getState().glossary.find((g) => g.word === word)?.exampleZh) {
        setHiddenExampleWords((prev) => {
          const next = new Set(prev);
          if (next.has(word)) {
            next.delete(word);
          } else {
            next.add(word);
          }
          return next;
        });
        return;
      }
      if (translatingExampleWord || isTranslatingAll) return;
      setTranslatingExampleWord(word);
      try {
        const provider = await createModelProvider(sentenceAnalysisModel);
        const result = await generateText({
          model: provider,
          prompt: translateGlossaryExamplePrompt(word, example),
        });
        const translation = sanitizeExampleTranslation(result.text);
        if (translation) {
          setGlossaryExampleZh(word, translation);
          persistExampleZhToBank(word, translation);
          // Make sure the fresh translation is the visible one.
          setHiddenExampleWords((prev) => {
            const next = new Set(prev);
            next.delete(word);
            return next;
          });
        }
      } catch (error) {
        toast.error(parseError(error));
      } finally {
        setTranslatingExampleWord(null);
      }
    },
    [translatingExampleWord, isTranslatingAll, sentenceAnalysisModel, createModelProvider, setGlossaryExampleZh, persistExampleZhToBank],
  );

  // One-click translation of every example sentence that doesn't have a
  // translation yet (Words + Phrases entries — one click covers the whole
  // glossary). Small concurrency pool; each result is written to the store as
  // it lands, so the table fills in progressively and completed translations
  // persist. Loading state is store-level (`activeGenerations`) so the spinner
  // survives SPA navigation (§A); a session switch mid-batch aborts before
  // writing into another session's glossary (same guard as sentence analysis).
  const handleTranslateAllExamples = useCallback(async () => {
    if (useReadingStore.getState().activeGenerations["glossary-example-zh"]) return;
    const sessionId = useReadingStore.getState().id;
    const pending = useReadingStore
      .getState()
      .glossary.filter((e): e is GlossaryEntry & { example: string } => !!e.example && !e.exampleZh);
    if (pending.length === 0) return;

    setGenerating("glossary-example-zh", true);
    let cursor = 0;
    let failed = 0;
    const isStale = () => useReadingStore.getState().id !== sessionId;
    const worker = async () => {
      while (cursor < pending.length && !isStale()) {
        const entry = pending[cursor++];
        try {
          const provider = await createModelProvider(sentenceAnalysisModel);
          const result = await generateText({
            model: provider,
            prompt: translateGlossaryExamplePrompt(entry.word, entry.example),
          });
          if (isStale()) return;
          const translation = sanitizeExampleTranslation(result.text);
          if (translation) {
            setGlossaryExampleZh(entry.word, translation);
            persistExampleZhToBank(entry.word, translation);
          }
        } catch {
          failed += 1;
        }
      }
    };
    try {
      await Promise.all(
        Array.from({ length: Math.min(TRANSLATE_EXAMPLES_CONCURRENCY, pending.length) }, () => worker())
      );
      if (isStale()) {
        toast.warning(i18next.t("reading.generationCancelled"));
        return;
      }
      if (failed > 0) {
        toast.warning(t("reading.glossary.translateExamplesFailed", { count: failed }));
      }
    } finally {
      if (useReadingStore.getState().id === sessionId) {
        setGenerating("glossary-example-zh", false);
      }
    }
  }, [sentenceAnalysisModel, createModelProvider, setGlossaryExampleZh, persistExampleZhToBank, setGenerating, t]);

  // Examples still missing a translation are tracked per-table inside
  // renderGlossaryTable (the header icon toggles translate/toggle-all modes).

  // Shared by the flashcard, the spelling game and the vocabulary quiz —
  // PATCHes {word, correct} so the server advances mastery_level, review/
  // correct counts, last_reviewed_at and next_review_at from the
  // authoritative DB mastery. Includes wordData from the glossary entry so
  // the server can auto-insert the word (with definitions) when the glossary
  // sync never landed. Returns the word's SRS outcome so the games' result
  // screens can surface the "leveled up / next review" card.
  const handleWordResult = useCallback(
    async (word: string, correct: boolean): Promise<VocabularySrsOutcome | null> => {
      try {
        const entry = useReadingStore
          .getState()
          .glossary.find((g) => g.word.toLowerCase() === word.toLowerCase());
        const res = await fetch("/api/vocabulary/word", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            word,
            correct,
            wordData: entry && {
              syllabification: entry.syllabification || "",
              partOfSpeech: entry.partOfSpeech || "",
              englishDefinition: entry.englishDefinition || "",
              chineseDefinition: entry.chineseDefinition || "",
              example: entry.example || "",
              exampleZh: entry.exampleZh || "",
              source: "own",
              sharedBy: null,
            },
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { newMastery?: number; nextReviewAt?: number };
        if (typeof data.newMastery !== "number" || typeof data.nextReviewAt !== "number") {
          return null;
        }
        return { word, correct, newMastery: data.newMastery, nextReviewAt: data.nextReviewAt };
      } catch {
        return null;
      }
    },
    []
  );

  // Mirrors the /vocabulary page flashcard (VocabularyContainer.handleWordAction):
  // "again"/"hard" count as incorrect, "good"/"easy" as correct, so mastery and
  // last_reviewed_at advance here too — not just srs_counts/rating. Uses the
  // server-computed handleWordResult PATCH instead of store.updateWordReview
  // because the vocabulary store's words are only loaded on the /vocabulary page.
  const handleSRSAction = useCallback(
    (word: string, action: SRSAction) => {
      const store = useVocabularyStore.getState();
      const srs = store.recordSRSAction(word, action);
      const review = handleWordResult(word, action === "good" || action === "easy");
      // Returned so the flashcard's completion awaits both PATCHes before
      // recording the review session.
      return Promise.all([srs, review]);
    },
    [handleWordResult]
  );

  // Shared by the flashcard review, the vocabulary quiz and the spelling game —
  // persists the completed round to /api/vocabulary/review-sessions so it shows
  // up in the My Vocabulary History tab.
  const handleGameComplete = useCallback(
    (mode: VocabularyReviewMode) =>
      (
        results: { word: string; correct: boolean; rating?: SRSAction; attempts?: number }[],
        ratingCounts?: VocabularyRatingCounts
      ) => {
        if (results.length === 0) return;
        // masteryBefore/After are placeholders — this page has no client-side
        // mastery state for glossary words. The server enriches masteryAfter
        // from user_vocabulary when the review session is recorded.
        const reviewResults: VocabularyReviewResult[] = results.map((r) => ({
          word: r.word,
          correct: r.correct,
          masteryBefore: 0,
          masteryAfter: 0,
          rating: r.rating,
          attempts: r.attempts,
        }));
        // Attribute the round to the open session: when it is an assignment
        // working copy, the server resolves its assignment_id (from the
        // caller's own row) and dashboards keep the round with the assigning
        // teacher instead of every teacher the student belongs to.
        const readingSessionId = useReadingStore.getState().id || undefined;
        fetch("/api/vocabulary/review-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, results: reviewResults, ratingCounts, readingSessionId }),
        }).catch((_err) => {});
      },
    [],
  );

  const handleDownloadWord = useCallback(async () => {
    if (sortedGlossary.length === 0) return;

    const HEADER_SHADING = {
      type: ShadingType.CLEAR,
      fill: "2E74B5",
      color: "auto",
    } as const;
    const ALT_ROW_SHADING = {
      type: ShadingType.CLEAR,
      fill: "EAF2FB",
      color: "auto",
    } as const;
    const THIN_BORDER = { style: BorderStyle.SINGLE, size: 4, color: "C0C0C0" } as const;
    const CELL_BORDERS = {
      top: THIN_BORDER,
      bottom: THIN_BORDER,
      left: THIN_BORDER,
      right: THIN_BORDER,
    };

    try {
      const docTitle = useReadingStore.getState().docTitle || "Glossary";
      const generatedAt = formatDateTime(new Date());

      // The Chinese-example column appears once translations exist (all
      // examples translated via "Translate Examples" or per-row icons).
      const includeExampleZh = sortedGlossary.some((entry) => entry.exampleZh);
      const colHeaders = [
        t("reading.glossary.word"),
        t("reading.glossary.syllabification"),
        t("reading.glossary.partOfSpeech"),
        t("reading.glossary.englishDefinition"),
        t("reading.glossary.chineseDefinition"),
        t("reading.glossary.example"),
      ];
      if (includeExampleZh) colHeaders.push(t("reading.glossary.exampleZh"));

      const headerRow = new DocxTableRow({
        tableHeader: true,
        children: colHeaders.map(
          (header) =>
            new DocxTableCell({
              shading: HEADER_SHADING,
              borders: CELL_BORDERS,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: header, bold: true, color: "FFFFFF" }),
                  ],
                  spacing: { before: 60, after: 60 },
                }),
              ],
              width: { size: 100 / colHeaders.length, type: WidthType.PERCENTAGE },
            })
        ),
      });

      const dataRows = sortedGlossary.map((entry, rowIdx) => {
        const isAlt = rowIdx % 2 === 1;
        const cells = [
          entry.word,
          entry.syllabification || "",
          entry.partOfSpeech || "",
          entry.englishDefinition,
          entry.chineseDefinition,
          entry.example || "",
        ];
        if (includeExampleZh) cells.push(entry.exampleZh || "");
        return new DocxTableRow({
          children: cells.map(
            (cellText) =>
              new DocxTableCell({
                ...(isAlt ? { shading: ALT_ROW_SHADING } : {}),
                borders: CELL_BORDERS,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: cellText })],
                    spacing: { before: 60, after: 60 },
                  }),
                ],
                width: { size: 100 / cells.length, type: WidthType.PERCENTAGE },
              })
          ),
        });
      });

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                margin: {
                  top: convertInchesToTwip(1),
                  bottom: convertInchesToTwip(1),
                  left: convertInchesToTwip(1.1),
                  right: convertInchesToTwip(1.1),
                },
                size: { orientation: PageOrientation.PORTRAIT },
              },
            },
            children: [
              new Paragraph({
                text: docTitle.trim(),
                heading: HeadingLevel.TITLE,
                alignment: AlignmentType.CENTER,
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `Glossary - Generated by Mr.\uD83C\uDD96 ProReader on ${generatedAt}`,
                    italics: true,
                    color: "595959",
                  }),
                ],
                alignment: AlignmentType.CENTER,
                style: "Subtitle",
                spacing: { after: 320 },
              }),
              new DocxTable({
                rows: [headerRow, ...dataRows],
                width: { size: 100, type: WidthType.PERCENTAGE },
              }),
            ],
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const safeFileName = docTitle
        .replace(/[\\/:*?"<>|]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      saveAs(blob, `${safeFileName} - Glossary.docx`);
    } catch (error) {
      console.error("Failed to generate Word document:", error);
    }
  }, [sortedGlossary, t]);

  const handleDownloadExcel = useCallback(async () => {
    if (glossary.length === 0) return;

    try {
      const docTitle = useReadingStore.getState().docTitle || "Glossary";
      const generatedAt = formatDateTime(new Date());

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Mr.🆖 ProReader";
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet("Glossary", {
        properties: { tabColor: { argb: "2E74B5" } },
        pageSetup: {
          paperSize: 9,
          orientation: "landscape",
          fitToPage: true,
        },
        headerFooter: {
          oddHeader: `&C&B&14${docTitle}`,
          oddFooter: `&CGlossary generated by Mr.🆖 ProReader on ${generatedAt}  |  Page &P of &N`,
        },
      });

      // The Chinese-example column appears once translations exist (all
      // examples translated via "Translate Examples" or per-row icons).
      const includeExampleZh = glossary.some((entry) => entry.exampleZh);
      const colHeaders = [
        t("reading.glossary.word"),
        t("reading.glossary.syllabification"),
        t("reading.glossary.partOfSpeech"),
        t("reading.glossary.englishDefinition"),
        t("reading.glossary.chineseDefinition"),
        t("reading.glossary.example"),
      ];
      if (includeExampleZh) colHeaders.push(t("reading.glossary.exampleZh"));

      worksheet.columns = [
        { header: colHeaders[0], key: "word", width: 20 },
        { header: colHeaders[1], key: "syllabification", width: 18 },
        { header: colHeaders[2], key: "partOfSpeech", width: 14 },
        { header: colHeaders[3], key: "englishDefinition", width: 40 },
        { header: colHeaders[4], key: "chineseDefinition", width: 30 },
        { header: colHeaders[5], key: "example", width: 45 },
        ...(includeExampleZh
          ? [{ header: colHeaders[6], key: "exampleZh", width: 45 }]
          : []),
      ];

      glossary.forEach((entry) => {
        worksheet.addRow({
          word: entry.word,
          syllabification: entry.syllabification || "",
          partOfSpeech: entry.partOfSpeech || "",
          englishDefinition: entry.englishDefinition,
          chineseDefinition: entry.chineseDefinition,
          example: entry.example || "",
          ...(includeExampleZh ? { exampleZh: entry.exampleZh || "" } : {}),
        });
      });

      const headerRow = worksheet.getRow(1);
      headerRow.height = 28;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 12 };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "2E74B5" },
        };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = {
          top: { style: "thin", color: { argb: "C0C0C0" } },
          left: { style: "thin", color: { argb: "C0C0C0" } },
          bottom: { style: "thin", color: { argb: "C0C0C0" } },
          right: { style: "thin", color: { argb: "C0C0C0" } },
        };
      });

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        row.height = 24;
        row.eachCell((cell, colNumber) => {
          cell.alignment = { vertical: "middle", wrapText: true };
          cell.border = {
            top: { style: "thin", color: { argb: "C0C0C0" } },
            left: { style: "thin", color: { argb: "C0C0C0" } },
            bottom: { style: "thin", color: { argb: "C0C0C0" } },
            right: { style: "thin", color: { argb: "C0C0C0" } },
          };
          if (rowNumber % 2 === 0) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "EAF2FB" },
            };
          }
          if (colNumber === 5 || colNumber === 7) {
            cell.font = { name: "Microsoft JhengHei", size: 11 };
          } else {
            cell.font = { size: 11 };
          }
        });
      });

      worksheet.views = [{ state: "frozen", ySplit: 1 }];
      worksheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: worksheet.rowCount, column: includeExampleZh ? 7 : 6 },
      };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const safeFileName = docTitle
        .replace(/[\\/:*?"<>|]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      saveAs(blob, `${safeFileName} - Glossary.xlsx`);
    } catch (error) {
      console.error("Failed to generate Excel document:", error);
    }
  }, [glossary, t]);

  if (!extractedText) {
    return null;
  }

  const tabs: { key: TabType; label: string; icon: React.ReactNode }[] = [
    { key: "table", label: t("reading.glossary.tabWords"), icon: <Table className="h-4 w-4" /> },
    { key: "phrases", label: t("reading.glossary.tabPhrases"), icon: <Combine className="h-4 w-4" /> },
    { key: "flashcard", label: t("reading.glossary.tabFlashcard"), icon: <Layers className="h-4 w-4" /> },
    { key: "spelling", label: t("reading.glossary.tabSpelling"), icon: <SpellCheck className="h-4 w-4" /> },
    { key: "quiz", label: t("reading.glossary.tabQuiz"), icon: <ClipboardList className="h-4 w-4" /> },
  ];

  const renderContent = () => {
    if (highlightedWords.length === 0) {
      return (
        <div className="text-center py-8 text-muted-foreground">
          <BookMarked className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>{t("reading.glossary.noHighlightedWords")}</p>
        </div>
      );
    }

    if (glossary.length === 0) {
      return (
        <div className="text-center py-8 text-muted-foreground">
          <BookMarked className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>{t("reading.glossary.emptyTip", { count: highlightedWords.length })}</p>
        </div>
      );
    }

    const renderGlossaryTable = (entries: GlossaryEntry[], emptyKey: string) => {
      if (entries.length === 0) {
        return (
          <div className="text-center py-8 text-muted-foreground">
            <BookMarked className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>{t(emptyKey)}</p>
          </div>
        );
      }
      // Example column header icon, scoped to THIS table: click translates
      // pending examples (glossary-wide batch) or — once every example here is
      // translated — toggles all this table's translations show/hide.
      const tablePendingCount = entries.filter((e) => e.example && !e.exampleZh).length;
      const translatedEntries = entries.filter((e) => e.example && e.exampleZh);
      const anyTranslationVisible = translatedEntries.some((e) => !hiddenExampleWords.has(e.word));
      const toggleAllExampleTranslations = () => {
        if (translatedEntries.length === 0) return;
        const allHidden = translatedEntries.every((e) => hiddenExampleWords.has(e.word));
        // Scope the flip to THIS table's words: words and phrases share one
        // hidden-set, so replacing it wholesale would clobber the other
        // table's per-row hidden entries (its header state must survive).
        setHiddenExampleWords((prev) => {
          const next = new Set(prev);
          if (allHidden) {
            translatedEntries.forEach((e) => next.delete(e.word));
          } else {
            translatedEntries.forEach((e) => next.add(e.word));
          }
          return next;
        });
      };
      // Example cell with an on-demand Chinese translation toggle: the Languages
      // icon generates (then shows/hides) the translation below the sentence.
      // The translation itself comes from the persisted `exampleZh` entry field.
      const renderExampleCell = (entry: GlossaryEntry) => {
        if (!entry.example) return "-";
        const example = entry.example;
        const translation = entry.exampleZh;
        const isHidden = hiddenExampleWords.has(entry.word);
        const isTranslating = translatingExampleWord === entry.word;
        // Tooltip follows the row's own action — generate vs show/hide —
        // mirroring the header icon's state-dependent label (a plain
        // conditional on state already in scope: no extra computation).
        const rowActionLabel = translation
          ? t("reading.glossary.toggleExampleTranslation")
          : t("reading.glossary.translateExample");
        return (
          <div className="space-y-1">
            <div className="flex items-start gap-1">
              <span className="italic">{example}</span>
              <button
                type="button"
                onClick={() => handleTranslateExample(entry.word, example)}
                disabled={isTranslatingAll || (!!translatingExampleWord && !isTranslating)}
                className="shrink-0 rounded-md p-1 hover:bg-accent"
                aria-label={rowActionLabel}
                aria-pressed={!!translation && !isHidden}
                title={rowActionLabel}
              >
                {isTranslating ? (
                  <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" />
                ) : (
                  <Languages
                    className={cn(
                      "h-4 w-4",
                      translation && !isHidden ? "text-primary" : "text-muted-foreground"
                    )}
                  />
                )}
              </button>
            </div>
            {translation && !isHidden && (
              <p className="font-noto-sans-tc not-italic text-sm text-foreground/80">{translation}</p>
            )}
          </div>
        );
      };
      return (
        <div className="overflow-x-auto">
          <DataTable>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[120px]">
                  <Button variant="ghost" size="sm" onClick={() => handleSort("word")} className="-ml-3">
                    {activeTab === "phrases" ? t("reading.glossary.phrase") : t("reading.glossary.word")}
                    <ArrowUpDown className="ml-1 h-3 w-3" />
                  </Button>
                </TableHead>
                <TableHead className="w-[100px]">{t("reading.glossary.syllabification")}</TableHead>
                <TableHead className="w-[80px]">
                  <Button variant="ghost" size="sm" onClick={() => handleSort("partOfSpeech")} className="-ml-3">
                    {t("reading.glossary.partOfSpeech")}
                    <ArrowUpDown className="ml-1 h-3 w-3" />
                  </Button>
                </TableHead>
                <TableHead>{t("reading.glossary.englishDefinition")}</TableHead>
                <TableHead className="w-[200px]">{t("reading.glossary.chineseDefinition")}</TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    {t("reading.glossary.example")}
                    {(tablePendingCount > 0 || translatedEntries.length > 0 || isTranslatingAll) && (
                      <button
                        type="button"
                        onClick={() => (tablePendingCount > 0 ? handleTranslateAllExamples() : toggleAllExampleTranslations())}
                        disabled={isTranslatingAll}
                        className="rounded-md p-1 hover:bg-accent"
                        aria-label={tablePendingCount > 0 ? t("reading.glossary.translateExamples") : t("reading.glossary.toggleExampleTranslations")}
                        title={tablePendingCount > 0 ? t("reading.glossary.translateExamples") : t("reading.glossary.toggleExampleTranslations")}
                      >
                        {isTranslatingAll ? (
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow key={entry.word}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSpeak(entry.word)}
                        className="shrink-0 rounded-md p-1 hover:bg-accent"
                        aria-label={t("reading.glossary.listen", { word: entry.word })}
                      >
                        <Volume2 className="h-4 w-4 text-muted-foreground" />
                      </button>
                      <span>{entry.word}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{entry.syllabification || "-"}</TableCell>
                  <TableCell className="text-muted-foreground italic text-xs">{entry.partOfSpeech || "-"}</TableCell>
                  <TableCell>{entry.englishDefinition}</TableCell>
                  <TableCell className="font-noto-sans-tc">{entry.chineseDefinition}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {renderExampleCell(entry)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        </div>
      );
    };

    switch (activeTab) {
      case "phrases":
        return renderGlossaryTable(phraseEntries, "reading.glossary.phrasesEmpty");
      case "flashcard":
        return (
          <VocabularyFlashcard
            glossary={sortedGlossary}
            onWordAction={handleSRSAction}
            onComplete={handleGameComplete("flashcard")}
          />
        );
      case "quiz":
        return (
          <VocabularyQuiz
            glossary={sortedGlossary}
            onWordResult={handleWordResult}
            onComplete={handleGameComplete("quiz")}
          />
        );
      case "spelling":
        return (
          <VocabularySpelling
            glossary={sortedGlossary}
            onWordResult={handleWordResult}
            onComplete={handleGameComplete("spelling")}
          />
        );
      default:
        return renderGlossaryTable(wordEntries, "reading.glossary.wordsEmpty");
    }
  };

  return (
    <section className="p-4 border rounded-md mt-4">
      <div className="flex flex-wrap md:flex-nowrap items-center justify-between border-b pb-4 mb-4 gap-2">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <BookMarked className="h-5 w-5 text-muted-foreground" />
          {t("reading.glossary.title")}
          <GuideDialog
            titleKey="reading.glossary.help.title"
            introKey="reading.glossary.help.intro"
            itemsBaseKey="reading.glossary.help.items"
            items={[
              { key: "words", icon: Table, bgClass: "bg-primary/10", iconClass: "text-primary" },
              { key: "phrases", icon: Combine, bgClass: "bg-teal-500/10", iconClass: "text-teal-500" },
              { key: "reviewList", icon: ListPlus, bgClass: "bg-violet-500/10", iconClass: "text-violet-500" },
              { key: "flashcard", icon: Layers, bgClass: "bg-indigo-500/10", iconClass: "text-indigo-500" },
              { key: "spelling", icon: SpellCheck, bgClass: "bg-orange-500/10", iconClass: "text-orange-500" },
              { key: "quiz", icon: ClipboardList, bgClass: "bg-green-500/10", iconClass: "text-green-500" },
              { key: "multiplayer", icon: Sword, bgClass: "bg-fuchsia-500/10", iconClass: "text-fuchsia-500" },
            ]}
            stepsTitleKey="reading.glossary.help.stepsTitle"
            stepsKeys={[
              "reading.glossary.help.steps.s1",
              "reading.glossary.help.steps.s2",
              "reading.glossary.help.steps.s3",
              "reading.glossary.help.steps.s4",
            ]}
            tipTitleKey="reading.glossary.help.tipTitle"
            tipContentKey="reading.glossary.help.tipContent"
          />
        </h3>
        <div className="flex flex-wrap justify-end gap-2 ml-auto">
          {glossary.length > 0 && (
            <>
              <Button
                onClick={() => setReviewListOpen(true)}
                variant="secondary"
                size="sm"
              >
                <ListPlus className="h-4 w-4" />
                <span>{t("reading.glossary.addToReviewList")}</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm">
                    <FileDown className="h-4 w-4" />
                    <span className="hidden sm:inline">{t("reading.glossary.download")}</span>
                    <ChevronDown className="h-3 w-3 ml-1" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleDownloadWord()}>
                    <FileDown className="h-4 w-4 mr-1" />
                    {t("reading.glossary.downloadWord")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDownloadExcel()}>
                    <FileSpreadsheet className="h-4 w-4 mr-1" />
                    {t("reading.glossary.downloadExcel")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

            </>
          )}
          <Button
            onClick={() => generateGlossary()}
            disabled={isGenerating || highlightedWords.length === 0}
            size="sm"
            variant={glossary.length > 0 ? "secondary" : "default"}
          >
            {isGenerating ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                <span>{t("reading.glossary.generating")}</span>
              </>
            ) : glossary.length > 0 ? (
              <>
                <BookMarked className="h-4 w-4" />
                <span>{t("reading.glossary.regenerate")}</span>
              </>
            ) : (
              <>
                <BookMarked className="h-4 w-4" />
                <span>{t("reading.glossary.generate")}</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {belowGameMinimum && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 mb-4 text-sm">
          <Info className="h-4 w-4 shrink-0 text-amber-500" />
          <span className="flex-1 min-w-0">
            {t("reading.glossary.minWordsHint", {
              count: MIN_GAME_WORDS,
              selected: highlightedWords.length,
            })}
          </span>
          <Select
            value={String(suggestTarget)}
            onValueChange={(v) => setSuggestTarget(Number(v))}
            disabled={isSuggesting}
          >
            <SelectTrigger className="w-[80px] h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 30, 40, 50].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            onClick={handleSuggestMore}
            disabled={isSuggesting || suggestDeficit === 0}
          >
            {isSuggesting ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            <span>{t("reading.adaptedText.suggestButton")}</span>
          </Button>
        </div>
      )}

      {glossary.length > 0 && (
        <div className="flex flex-wrap gap-0 sm:gap-1 mb-4 border-b">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "flex items-center gap-1 sm:gap-2 px-1.5 sm:px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap",
                "border-b-2 -mb-px",
                activeTab === tab.key
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      )}

      {renderContent()}

      {glossary.length > 0 && (
        <div className="mt-4 pt-3 border-t">
          <Link href="/vocabulary">
            <Button variant="outline" size="sm" className="w-full">
              <ExternalLink className="h-4 w-4 mr-1" />
              {t("vocabulary.title")}
            </Button>
          </Link>
        </div>
      )}

      <CreateReviewListDialog
        open={reviewListOpen}
        onOpenChange={setReviewListOpen}
        words={wordEntries}
        phrases={phraseEntries}
      />
    </section>
  );
}

export default Glossary;
