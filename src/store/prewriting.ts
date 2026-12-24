import { create } from "zustand";
import type { PrewritingSection, PrewritingWorksheet } from "@/utils/prewriting";

/**
 * Pre-writing worksheets, one entry per topic. The database is the source of
 * truth (one shared worksheet per topic); this store is not persisted, but it
 * lives outside the page so a generation keeps running, and its result is
 * kept, while the teacher is on another page (AGENTS Architectural Rules §A).
 */

export interface PrewritingEntry {
  topic: LanguageCheckTopic;
  worksheet: PrewritingWorksheet | null;
  /** Revision of the saved row; null = nothing saved yet. */
  savedAt: number | null;
  savedBy: string;
  /** The worksheet in memory has not reached the server ("conflict" = a colleague saved first). */
  unsaved: false | "failed" | "conflict";
}

export interface PrewritingRun {
  /** Undefined = the whole worksheet; otherwise the one section being redone. */
  section?: PrewritingSection;
  /** The shared analysis is done and the sections are being written. */
  analysed: boolean;
  finished: PrewritingSection[];
}

interface PrewritingState {
  entries: Record<string, PrewritingEntry>;
  runs: Record<string, PrewritingRun>;
  setEntry: (topicId: string, entry: PrewritingEntry) => void;
  patchEntry: (topicId: string, patch: Partial<PrewritingEntry>) => void;
  setRun: (topicId: string, run: PrewritingRun | null) => void;
  finishSection: (topicId: string, section: PrewritingSection) => void;
  reset: () => void;
}

const controllers = new Map<string, AbortController>();

export function startPrewritingRun(topicId: string): AbortController {
  const controller = new AbortController();
  controllers.set(topicId, controller);
  return controller;
}

export function cancelPrewritingRun(topicId: string): void {
  controllers.get(topicId)?.abort();
}

/** No-op when the run was replaced meanwhile (reset, then a new run for the same topic). */
export function endPrewritingRun(topicId: string, controller: AbortController): void {
  if (controllers.get(topicId) !== controller) return;
  controllers.delete(topicId);
  usePrewritingStore.getState().setRun(topicId, null);
}

export const usePrewritingStore = create<PrewritingState>((set) => ({
  entries: {},
  runs: {},
  setEntry: (topicId, entry) => set((s) => ({ entries: { ...s.entries, [topicId]: entry } })),
  patchEntry: (topicId, patch) =>
    set((s) =>
      s.entries[topicId]
        ? { entries: { ...s.entries, [topicId]: { ...s.entries[topicId], ...patch } } }
        : {},
    ),
  setRun: (topicId, run) =>
    set((s) => {
      const runs = { ...s.runs };
      if (run) runs[topicId] = run;
      else delete runs[topicId];
      return { runs };
    }),
  finishSection: (topicId, section) =>
    set((s) => {
      const run = s.runs[topicId];
      return run
        ? { runs: { ...s.runs, [topicId]: { ...run, finished: [...run.finished, section] } } }
        : {};
    }),
  // Sign-out / account switch: nothing of one account may reach the next.
  reset: () => {
    for (const c of controllers.values()) c.abort();
    controllers.clear();
    set({ entries: {}, runs: {} });
  },
}));
