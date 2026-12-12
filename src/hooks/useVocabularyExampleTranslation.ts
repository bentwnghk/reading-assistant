"use client";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { generateText } from "ai";
import useModelProvider from "@/hooks/useAiProvider";
import { useSettingStore } from "@/store/setting";
import { useVocabularyStore } from "@/store/vocabulary";
import { translateGlossaryExamplePrompt } from "@/constants/readingPrompts";
import { sanitizeExampleTranslation } from "@/utils/text";
import { parseError } from "@/utils/error";

/** Parallel AI calls used by the translate-all batch. */
const TRANSLATE_CONCURRENCY = 4;

/**
 * Cross-component guard: the Words and Phrases tables (and a re-mounted table
 * after a tab switch) must never run two batches at once. The reactive
 * spinner is component-local state; this module flag covers correctness —
 * an in-flight batch keeps writing to the vocabulary store even after its
 * table unmounts (same class as the reading page's per-row evaluation state).
 */
let batchActive = false;

export interface ExampleTranslationEntry {
  word: string;
  example: string;
  exampleZh?: string;
}

/**
 * On-demand Traditional Chinese translation of example sentences for the
 * /vocabulary Words and Phrases tables. Translations are persisted to
 * user_vocabulary.example_zh via the vocabulary store (optimistic local
 * update + PATCH /api/vocabulary/word), so they survive navigation and
 * reloads. Only view state (which rows are collapsed, which single row is
 * generating) is component-local.
 */
export function useVocabularyExampleTranslation() {
  const { t } = useTranslation();
  const { createModelProvider } = useModelProvider();
  const sentenceAnalysisModel = useSettingStore((s) => s.sentenceAnalysisModel);
  const [translatingWord, setTranslatingWord] = useState<string | null>(null);
  const [isBatchTranslating, setIsBatchTranslating] = useState(false);
  const [hiddenWords, setHiddenWords] = useState<Set<string>>(new Set());

  // Languages icon on one row: first click generates + persists the
  // translation; further clicks toggle visibility (no re-billing).
  const translateOne = useCallback(
    async (word: string, example: string) => {
      const store = useVocabularyStore.getState();
      if (store.viewingUserId) return;
      const existing = store.words.find((w) => w.word.toLowerCase() === word.toLowerCase());
      if (existing?.exampleZh) {
        setHiddenWords((prev) => {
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
      if (translatingWord || batchActive) return;
      setTranslatingWord(word);
      try {
        const provider = await createModelProvider(sentenceAnalysisModel);
        const result = await generateText({
          model: provider,
          prompt: translateGlossaryExamplePrompt(word, example),
        });
        const translation = sanitizeExampleTranslation(result.text);
        if (translation) {
          await useVocabularyStore.getState().setWordExampleZh(word, translation);
          setHiddenWords((prev) => {
            const next = new Set(prev);
            next.delete(word);
            return next;
          });
        }
      } catch (error) {
        toast.error(parseError(error));
      } finally {
        setTranslatingWord(null);
      }
    },
    [translatingWord, sentenceAnalysisModel, createModelProvider],
  );

  // Translate every entry still missing a translation. Small concurrency
  // pool; each result lands in the store as it completes, so the table fills
  // in progressively and completed translations survive navigation.
  const translateAll = useCallback(
    async (entries: ExampleTranslationEntry[]) => {
      if (batchActive) return;
      if (useVocabularyStore.getState().viewingUserId) return;
      const pending = entries.filter((e) => e.example && !e.exampleZh);
      if (pending.length === 0) return;

      batchActive = true;
      setIsBatchTranslating(true);
      let cursor = 0;
      let failed = 0;
      const worker = async () => {
        while (cursor < pending.length && batchActive) {
          const entry = pending[cursor++];
          try {
            const provider = await createModelProvider(sentenceAnalysisModel);
            const result = await generateText({
              model: provider,
              prompt: translateGlossaryExamplePrompt(entry.word, entry.example),
            });
            const translation = sanitizeExampleTranslation(result.text);
            if (translation) {
              const ok = await useVocabularyStore.getState().setWordExampleZh(entry.word, translation);
              if (!ok) failed += 1;
            }
          } catch {
            failed += 1;
          }
        }
      };
      try {
        await Promise.all(
          Array.from({ length: Math.min(TRANSLATE_CONCURRENCY, pending.length) }, () => worker())
        );
        if (failed > 0) {
          toast.warning(t("reading.glossary.translateExamplesFailed", { count: failed }));
        }
      } finally {
        batchActive = false;
        setIsBatchTranslating(false);
      }
    },
    [sentenceAnalysisModel, createModelProvider, t],
  );

  // Header icon in all-translated mode: toggles every translation's
  // visibility in the table (hide all when any is visible, show all when
  // all are hidden). Pure view state — never re-bills an AI call.
  const toggleAll = useCallback(
    (entries: ExampleTranslationEntry[]) => {
      const translated = entries.filter((e) => e.exampleZh);
      if (translated.length === 0) return;
      const allHidden = translated.every((e) => hiddenWords.has(e.word));
      setHiddenWords(allHidden ? new Set<string>() : new Set(translated.map((e) => e.word)));
    },
    [hiddenWords],
  );

  return { translateOne, translateAll, toggleAll, translatingWord, isBatchTranslating, hiddenWords };
}
