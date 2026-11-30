"use client";

import { useCallback, useRef } from "react";
import { generateText } from "ai";
import useModelProvider from "@/hooks/useAiProvider";
import { useSettingStore } from "@/store/setting";
import {
  generateManualVocabularyPrompt,
  checkManualTermsPrompt,
  getSystemPrompt,
} from "@/constants/readingPrompts";
import {
  MANUAL_VOCABULARY_AI_BATCH,
  MANUAL_VOCABULARY_SPELL_BATCH,
} from "@/constants/vocabularyManual";
import {
  parseManualVocabulary,
  parseSpellCheck,
  type ManualVocabularyEntry,
  type SpellCheckResult,
} from "@/utils/vocabularyManual";
import { stripJsonFences } from "@/utils/languageCheck";
import { fetchAppConfig } from "@/utils/app-config";

export interface ManualEnrichResult {
  entries: Map<string, ManualVocabularyEntry>;
  failed: string[];
}

/** AI-fills syllables, part of speech, EN/ZH definitions and an example for typed-in terms. */
export function useManualVocabulary() {
  // useModelProvider() returns a FRESH object on every render, so
  // `createModelProvider` is a new function each time. Capturing it in a
  // useCallback dependency would give enrich/checkTerms an unstable identity
  // too, and any effect listing them re-runs every render (React #185 — it
  // looped the Create Review List dialog). Both functions only need the
  // provider at CALL time, so read it through a ref and keep the identity
  // stable for the lifetime of the component.
  const { createModelProvider } = useModelProvider();
  const createModelProviderRef = useRef(createModelProvider);
  createModelProviderRef.current = createModelProvider;

  const enrich = useCallback(
    async (
      terms: string[],
      age: number,
      opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}
    ): Promise<ManualEnrichResult> => {
      const { glossaryModel } = useSettingStore.getState();
      const fallback = await fetchAppConfig()
        .then((c) => c.fallbackModel)
        .catch(() => undefined);

      const run = async (model: string, batch: string[]) => {
        const provider = await createModelProviderRef.current(model);
        const { text } = await generateText({
          model: provider,
          system: getSystemPrompt(),
          prompt: generateManualVocabularyPrompt(batch, age),
          abortSignal: opts.signal,
        });
        return parseManualVocabulary(stripJsonFences(text), batch);
      };

      const entries = new Map<string, ManualVocabularyEntry>();
      const failed: string[] = [];
      let done = 0;

      for (let i = 0; i < terms.length; i += MANUAL_VOCABULARY_AI_BATCH) {
        if (opts.signal?.aborted) break;
        const batch = terms.slice(i, i + MANUAL_VOCABULARY_AI_BATCH);
        let missing = batch;
        const attempt = async (model: string) => {
          const r = await run(model, missing);
          r.entries.forEach((v, k) => entries.set(k, v));
          missing = r.missing;
        };
        try {
          await attempt(glossaryModel);
        } catch (e) {
          if (opts.signal?.aborted) break;
          console.warn("Manual vocabulary model failed:", e);
        }
        if (missing.length > 0 && fallback && fallback !== glossaryModel && !opts.signal?.aborted) {
          try {
            await attempt(fallback);
          } catch (e) {
            console.warn("Manual vocabulary fallback failed:", e);
          }
        }
        failed.push(...missing);
        done += batch.length;
        opts.onProgress?.(done, terms.length);
      }
      return { entries, failed };
    },
    []
  );

  /**
   * Spell check for typed-in terms: which ones are probably not real English
   * (misspelled / non-English), and the likely intended spelling. Never
   * throws — a failed call resolves to "no problems found" so it cannot
   * block the learner. Debounced by the caller; `signal` cancels a superseded
   * check.
   */
  const checkTerms = useCallback(
    async (terms: string[], signal?: AbortSignal): Promise<SpellCheckResult> => {
      const empty: SpellCheckResult = { suspect: new Map() };
      if (terms.length === 0) return empty;
      const { glossaryModel } = useSettingStore.getState();
      const fallback = await fetchAppConfig()
        .then((c) => c.fallbackModel)
        .catch(() => undefined);

      const run = async (model: string, batch: string[]) => {
        const provider = await createModelProviderRef.current(model);
        const { text } = await generateText({
          model: provider,
          system: getSystemPrompt(),
          prompt: checkManualTermsPrompt(batch),
          abortSignal: signal,
        });
        return text;
      };

      const suspect = new Map<string, string>();
      for (let i = 0; i < terms.length; i += MANUAL_VOCABULARY_SPELL_BATCH) {
        if (signal?.aborted) return empty;
        const batch = terms.slice(i, i + MANUAL_VOCABULARY_SPELL_BATCH);
        let raw: string | null = null;
        try {
          raw = await run(glossaryModel, batch);
        } catch (e) {
          if (signal?.aborted) return empty;
          console.warn("Spell-check model failed:", e);
        }
        if (raw === null && fallback && fallback !== glossaryModel && !signal?.aborted) {
          try {
            raw = await run(fallback, batch);
          } catch (e) {
            console.warn("Spell-check fallback failed:", e);
          }
        }
        if (raw === null) continue;
        parseSpellCheck(stripJsonFences(raw), batch).suspect.forEach((v, k) =>
          suspect.set(k, v)
        );
      }
      if (signal?.aborted) return empty;
      return { suspect };
    },
    []
  );

  return { enrich, checkTerms };
}
