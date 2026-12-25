"use client";

import i18next from "i18next";
import { toast } from "sonner";
import {
  prewritingBriefPrompt,
  prewritingSectionPrompt,
  prewritingSystemPrompt,
} from "@/constants/prewritingPrompts";
import useLanguageCheck, { describeGenerationError, isAbortError } from "@/hooks/useLanguageCheck";
import {
  endPrewritingRun,
  startPrewritingRun,
  usePrewritingStore,
  type PrewritingEntry,
} from "@/store/prewriting";
import { useSettingStore } from "@/store/setting";
import {
  PREWRITING_SECTIONS,
  extractJson,
  parseSection,
  prewritingBriefSchema,
  taskSnapshot,
  type PrewritingSection,
  type PrewritingSections,
  type PrewritingSettings,
  type PrewritingWorksheet,
} from "@/utils/prewriting";

const urlFor = (topicId: string) =>
  `/api/writing-assessment/topics/${encodeURIComponent(topicId)}/worksheet`;

const isInvalidOutput = (error: unknown) =>
  error instanceof SyntaxError || (error as Error)?.name === "ZodError";

function describe(error: unknown): string {
  return isInvalidOutput(error)
    ? i18next.t("languageCheck.check.parseError")
    : describeGenerationError(error);
}

/** Load, generate and save the pre-writing worksheet of a topic (staff). */
export default function usePrewriting() {
  const { generate } = useLanguageCheck();

  /** Fetch topic + saved worksheet; keeps unsaved or running work unless `force`d. */
  async function load(topicId: string, force = false): Promise<void> {
    const holdsWork = () => {
      const { entries, runs } = usePrewritingStore.getState();
      return !!runs[topicId] || (!force && !!entries[topicId]?.unsaved);
    };
    if (holdsWork()) return;
    const res = await fetch(urlFor(topicId));
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
    if (holdsWork()) return;
    usePrewritingStore.getState().setEntry(topicId, {
      topic: body.topic,
      worksheet: body.saved?.worksheet ?? null,
      savedAt: body.saved?.savedAt ?? null,
      savedBy: body.saved?.savedBy ?? "",
      unsaved: false,
    });
  }

  /** Save what is in the store. A failure is kept on the entry so the page can offer a retry. */
  async function save(topicId: string): Promise<void> {
    const entry = usePrewritingStore.getState().entries[topicId];
    if (!entry?.worksheet) return;
    const patch = (p: Partial<PrewritingEntry>) => {
      // A newer worksheet (or another account's session) must not be marked saved.
      if (usePrewritingStore.getState().entries[topicId]?.worksheet !== entry.worksheet) return;
      usePrewritingStore.getState().patchEntry(topicId, p);
    };
    try {
      const res = await fetch(urlFor(topicId), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ worksheet: entry.worksheet, expected: entry.savedAt }),
      });
      const body = await res.json().catch(() => null);
      if (res.status === 409) {
        // Remember the colleague's revision: saving again is then a deliberate overwrite.
        patch({ unsaved: "conflict", savedAt: body?.savedAt ?? null });
      } else if (!res.ok) {
        throw new Error(body?.error || `HTTP ${res.status}`);
      } else {
        patch({ unsaved: false, savedAt: body.savedAt, savedBy: "" });
      }
    } catch (error) {
      console.error("Failed to save pre-writing worksheet:", error);
      patch({ unsaved: "failed" });
    }
  }

  /** One AI call whose reply must parse; a malformed reply gets one more try. */
  async function ask<T>(
    prompt: string,
    parse: (json: unknown) => T,
    signal: AbortSignal,
    image?: string,
  ): Promise<T> {
    const { languageCheckModel } = useSettingStore.getState();
    for (let attempt = 0; ; attempt++) {
      const reply = await generate(languageCheckModel, prewritingSystemPrompt(), prompt, signal, image);
      try {
        return parse(extractJson(reply));
      } catch (error) {
        if (attempt > 0 || signal.aborted || !isInvalidOutput(error)) throw error;
      }
    }
  }

  /** Generate the whole worksheet, replacing the current one only once there is a new one. */
  async function generateAll(topicId: string, settings: PrewritingSettings): Promise<void> {
    const store = usePrewritingStore.getState();
    const topic = store.entries[topicId]?.topic;
    if (!topic || store.runs[topicId]) return;
    const controller = startPrewritingRun(topicId);
    const { signal } = controller;
    store.setRun(topicId, { analysed: false, finished: [] });
    try {
      const task = taskSnapshot(topic);
      const image = topic.questionImage || undefined;
      const args = { task, settings, hasImage: !!image };
      const brief = await ask(
        prewritingBriefPrompt(args),
        (json) => prewritingBriefSchema.parse(json),
        signal,
        image,
      );
      if (signal.aborted) return;
      store.setRun(topicId, { analysed: true, finished: [] });

      const results = await Promise.allSettled(
        PREWRITING_SECTIONS.map(async (section) => {
          const value = await ask(
            prewritingSectionPrompt(section, args, brief),
            (json) => parseSection(section, json, brief),
            signal,
            image,
          );
          if (!signal.aborted) usePrewritingStore.getState().finishSection(topicId, section);
          return value;
        }),
      );
      if (signal.aborted) return;
      const failed = results.find((r) => r.status === "rejected");
      if (results.every((r) => r.status === "rejected")) throw failed?.reason;

      const sections = Object.fromEntries(
        PREWRITING_SECTIONS.map((section, i) => {
          const r = results[i];
          return [section, r.status === "fulfilled" ? r.value : null];
        }),
      ) as PrewritingWorksheet["sections"];
      const { languageCheckModel } = useSettingStore.getState();
      usePrewritingStore.getState().patchEntry(topicId, {
        worksheet: { settings, task, brief, sections, model: languageCheckModel, generatedAt: Date.now() },
      });
      await save(topicId);
      if (signal.aborted) return;
      if (failed) toast.warning(i18next.t("languageCheck.prewriting.partial"));
      else toast.success(i18next.t("languageCheck.prewriting.done"));
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
        console.error("Pre-writing worksheet generation failed:", error);
        toast.error(describe(error));
      }
    } finally {
      endPrewritingRun(topicId, controller);
    }
  }

  /**
   * Redo one section, optionally with a different amount of help. It is built
   * from the worksheet's own task snapshot and analysis, so it still fits the
   * other sections; a failure leaves the current section as it is.
   */
  async function regenerateSection(
    topicId: string,
    section: PrewritingSection,
    settings: PrewritingSettings,
  ): Promise<void> {
    const store = usePrewritingStore.getState();
    const entry = store.entries[topicId];
    if (!entry?.worksheet || store.runs[topicId]) return;
    const { worksheet, topic } = entry;
    const controller = startPrewritingRun(topicId);
    const { signal } = controller;
    store.setRun(topicId, { section, analysed: true, finished: [] });
    try {
      const sameImage = topic.questionImage.length === worksheet.task.imageSize;
      const image = (sameImage && topic.questionImage) || undefined;
      const value = await ask(
        prewritingSectionPrompt(section, { task: worksheet.task, settings, hasImage: !!image }, worksheet.brief),
        (json) => parseSection(section, json, worksheet.brief) as PrewritingSections[PrewritingSection],
        signal,
        image,
      );
      if (signal.aborted) return;
      usePrewritingStore.getState().patchEntry(topicId, {
        worksheet: {
          ...worksheet,
          settings,
          sections: { ...worksheet.sections, [section]: value },
          model: useSettingStore.getState().languageCheckModel,
          generatedAt: Date.now(),
        },
      });
      await save(topicId);
      if (!signal.aborted) toast.success(i18next.t("languageCheck.prewriting.sectionDone"));
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) {
        console.error("Pre-writing section generation failed:", error);
        toast.error(describe(error));
      }
    } finally {
      endPrewritingRun(topicId, controller);
    }
  }

  return { load, save, generateAll, regenerateSection };
}
