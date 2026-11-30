import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

// Typed from the real hook's exports so the mocks cannot drift from it.
type EnrichResult = { entries: Map<string, unknown>; failed: string[] };
type SpellCheckResult = { suspect: Map<string, string> };
const checkTerms = vi.fn(
  async (_terms: string[], _signal?: AbortSignal): Promise<SpellCheckResult> => ({
    suspect: new Map<string, string>(),
  })
);
const enrich = vi.fn(
  async (_terms: string[], _age: number): Promise<EnrichResult> => ({
    entries: new Map<string, unknown>(),
    failed: [],
  })
);

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("@/hooks/useManualVocabulary", () => ({
  // Fresh function identities on every render — mirrors the real hook, whose
  // useCallback deps change each render (useModelProvider returns a new object).
  useManualVocabulary: () => ({
    enrich: (terms: string[], age: number) => enrich(terms, age),
    checkTerms: (terms: string[], signal?: AbortSignal) => checkTerms(terms, signal),
  }),
}));
vi.mock("@/store/achievements", () => ({
  showUnlockedAchievements: vi.fn(),
}));
vi.mock("@/store/reading", () => ({
  useReadingStore: { getState: () => ({ studentAge: 13 }) },
}));

import CreateReviewListDialog from "./CreateReviewListDialog";

beforeEach(() => {
  checkTerms.mockClear();
  enrich.mockClear();
});
afterEach(cleanup);

/**
 * Regression test for React error #185 (maximum update depth).
 *
 * useModelProvider() returns a fresh object every render, so anything derived
 * from it (checkTerms / enrich) has an UNSTABLE identity. The spell-check
 * effect must therefore not list checkTerms in its dependency array, or every
 * render re-runs the effect → setSuspect → render → … forever. This test
 * deliberately returns a NEW function from the mocked hook on every render.
 */
describe("CreateReviewListDialog", () => {
  /**
   * This is the state the bug actually looped in. With an EMPTY list the
   * effect takes the early-return branch, which clears the suspect map; a
   * fresh Map on every run is always a state change, so combined with an
   * unstable dependency it re-rendered forever — the dialog's state on open.
   * React stops a render loop by throwing (#185), so "renders and settles"
   * is the assertion. The bounded render counter makes a silent loop visible
   * even where React does not throw.
   */
  it("opens with an empty list and settles (no update loop)", async () => {
    let renders = 0;
    const Probe = () => {
      renders++;
      return null;
    };
    render(
      <>
        <Probe />
        <CreateReviewListDialog open onOpenChange={vi.fn()} onCreated={vi.fn()} />
      </>
    );
    // Let any pending timers/effects flush.
    await new Promise((r) => setTimeout(r, 50));
    await waitFor(() =>
      expect(screen.getByText("vocabulary.reviewLists.create.emptyItems")).toBeTruthy()
    );
    expect(renders).toBeLessThan(25);
    expect(checkTerms).not.toHaveBeenCalled();
  });

  it("renders without an infinite update loop and checks spelling once per change", async () => {
    render(
      <CreateReviewListDialog open onOpenChange={vi.fn()} onCreated={vi.fn()} />
    );

    const input = screen.getByPlaceholderText("vocabulary.reviewLists.create.inputPlaceholder");
    fireEvent.change(input, { target: { value: "apple" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(checkTerms).toHaveBeenCalled());
    // Only one AI call for one term list — a re-running effect would fire
    // many (or blow the stack before getting here).
    const calls = checkTerms.mock.calls.length;
    expect(calls).toBe(1);
    expect(checkTerms.mock.calls[0][0]).toEqual(["apple"]);

    // Adding a second term triggers exactly one more check.
    fireEvent.change(input, { target: { value: "pear" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(checkTerms.mock.calls.length).toBe(2));
    expect(checkTerms.mock.calls[1][0]).toEqual(["apple", "pear"]);
  });
});
