import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, cleanup, fireEvent, within } from "@testing-library/react";
import { toast } from "sonner";
import SessionsTab from "./SessionsTab";
import { useHistoryStore, setAuthState, type ReadingHistory } from "@/store/history";
import { useReadingStore } from "@/store/reading";
import { useSettingStore } from "@/store/setting";

// Regression tests for the Learning Journey Sessions tab title rename: the
// inline pencil in the Name column must PUT { docTitle } for signed-in
// users, keep the open session's reading-store title in sync (or the next
// auto-save writes the old title back), and stay local-only for guests.

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    status: "authenticated",
    data: { user: { id: "user-1", role: "student" } },
  }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), message: vi.fn() },
}));

// Stacked dialogs are exercised in their own suites — keep the tree light.
vi.mock("@/components/Dashboard/ShareSessionDialog", () => ({ default: () => null }));
vi.mock("@/components/Assignments/CreateAssignmentDialog", () => ({ default: () => null }));

/** PUT /api/sessions/:id captures (title rename). */
const renameRequests: { id: string; body: unknown }[] = [];
/** When true, the sessions PUT answers 500. */
let renameFails = false;
/** DELETE /api/sessions/:id captures (every attempt, success or not). */
const deleteRequests: string[] = [];
/** When true, the sessions DELETE answers 500. */
let deleteFails = false;

const FIXTURES: ReadingHistory[] = [
  {
    id: "s1",
    docTitle: "Alice reading",
    extractedText: "Some extracted text one",
    createdAt: 1000,
    updatedAt: 2000,
  },
  {
    id: "s2",
    docTitle: "",
    extractedText: "Some extracted text two",
    createdAt: 3000,
  },
] as unknown as ReadingHistory[];

function makeHistoryEntry(partial: Record<string, unknown>): ReadingHistory {
  return partial as unknown as ReadingHistory;
}

beforeEach(() => {
  cleanup();
  setAuthState(true, "user-1");
  renameRequests.length = 0;
  renameFails = false;
  deleteRequests.length = 0;
  deleteFails = false;
  useHistoryStore.setState({ history: FIXTURES.map((f) => makeHistoryEntry({ ...f })) });
  useReadingStore.setState({ id: undefined, docTitle: "", extractedText: "" });
  useSettingStore.setState({ lastOpenedSessionId: "" });
  global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname.startsWith("/api/sessions/") && init?.method === "PUT") {
      const id = url.pathname.split("/").pop() as string;
      const body = JSON.parse(String(init.body)) as unknown;
      if (renameFails) {
        return { ok: false, status: 500, json: async () => ({ error: "boom" }) } as Response;
      }
      renameRequests.push({ id, body });
      return { ok: true, status: 200, json: async () => ({ success: true }) } as Response;
    }
    if (url.pathname.startsWith("/api/sessions/") && init?.method === "DELETE") {
      const id = url.pathname.split("/").pop() as string;
      deleteRequests.push(id);
      if (deleteFails) {
        return { ok: false, status: 500, json: async () => ({ error: "boom" }) } as Response;
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) } as Response;
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as unknown as typeof fetch;
});

/** The rename (pencil) button inside the row titled `title`. */
function renameButtonForRow(title: string): HTMLButtonElement {
  const row = screen.getByText(title).closest("tr");
  if (!row) throw new Error(`row ${title} not found`);
  const button = within(row).getByRole("button", { name: "history.rename" });
  return button as HTMLButtonElement;
}

async function startRename(title: string): Promise<HTMLInputElement> {
  // Capture the row BEFORE the click — starting the rename replaces the
  // title span with the input, so getByText(title) would no longer match.
  const row = screen.getByText(title).closest("tr");
  if (!row) throw new Error(`row ${title} not found`);
  fireEvent.click(renameButtonForRow(title));
  return await waitFor(() => {
    const input = row.querySelector(
      'input[aria-label="history.rename"]',
    ) as HTMLInputElement | null;
    expect(input).not.toBeNull();
    return input as HTMLInputElement;
  });
}

describe("SessionsTab title rename", () => {
  it("renames a row in place via the sessions PUT endpoint", async () => {
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const input = await startRename("Alice reading");
    // The input is seeded from the stored docTitle, not the extracted-text
    // fallback — committing an untouched field must never snapshot the text.
    expect(input.value).toBe("Alice reading");
    fireEvent.change(input, { target: { value: "Alice retitled" } });
    fireEvent.keyDown(input, { key: "Enter" });
    // Enter blurs the input; fire blur explicitly too — commit is
    // idempotent, so a double fire must still PUT exactly once.
    fireEvent.blur(input);

    await waitFor(() => {
      expect(renameRequests).toEqual([
        { id: "s1", body: { docTitle: "Alice retitled" } },
      ]);
    });
    await waitFor(() => {
      expect(screen.getByText("Alice retitled")).toBeTruthy();
    });
  });

  it("Escape cancels the edit without a request", async () => {
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const input = await startRename("Alice reading");
    fireEvent.change(input, { target: { value: "Discarded" } });
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.blur(input);

    expect(renameRequests).toEqual([]);
    await waitFor(() => {
      expect(screen.getByText("Alice reading")).toBeTruthy();
    });
  });

  it("an unchanged or blank title is not sent", async () => {
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    // Unchanged value → no request.
    let input = await startRename("Alice reading");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(renameRequests).toEqual([]);

    // Blank value → no request (the title cannot be blanked).
    input = await startRename("Alice reading");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(renameRequests).toEqual([]);
    await waitFor(() => {
      expect(screen.getByText("Alice reading")).toBeTruthy();
    });
  });

  it("a failed server rename keeps the local title and toasts", async () => {
    renameFails = true;
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const input = await startRename("Alice reading");
    fireEvent.change(input, { target: { value: "Alice retitled" } });
    fireEvent.blur(input);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("history.renameError");
    });
    // Optimistic: the local (and next-synced) title stays renamed.
    expect(screen.getByText("Alice retitled")).toBeTruthy();
    expect(useHistoryStore.getState().history.find((h) => h.id === "s1")?.docTitle).toBe(
      "Alice retitled",
    );
    expect(renameRequests).toEqual([]);
  });

  it("renaming the open session syncs the reading store title", async () => {
    useReadingStore.setState({ id: "s1", extractedText: "Some extracted text one" });
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const input = await startRename("Alice reading");
    fireEvent.change(input, { target: { value: "Alice retitled" } });
    fireEvent.blur(input);

    await waitFor(() => {
      expect(useReadingStore.getState().docTitle).toBe("Alice retitled");
    });

    // A different (non-open) session must not touch the reading store.
    await waitFor(() => expect(screen.getByText("Some extracted text two")).toBeTruthy());
    const input2 = await startRename("Some extracted text two");
    fireEvent.change(input2, { target: { value: "Session two renamed" } });
    fireEvent.blur(input2);

    await waitFor(() => {
      expect(screen.getByText("Session two renamed")).toBeTruthy();
    });
    expect(useReadingStore.getState().docTitle).toBe("Alice retitled");
    expect(useReadingStore.getState().id).toBe("s1");
  });

  it("a guest rename updates locally without a request", async () => {
    setAuthState(false);
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const input = await startRename("Alice reading");
    fireEvent.change(input, { target: { value: "Alice retitled" } });
    fireEvent.blur(input);

    await waitFor(() => {
      expect(screen.getByText("Alice retitled")).toBeTruthy();
    });
    expect(renameRequests).toEqual([]);
    expect(useHistoryStore.getState().history.find((h) => h.id === "s1")?.docTitle).toBe(
      "Alice retitled",
    );
  });
});

// Regression tests for deleting sessions from the Sessions tab: deleting the
// session that is currently open in the reading store must clear the store
// (plus its "last opened" marker), so closing the dialog lands on a blank
// main page instead of the deleted session. Other rows must not touch it.
describe("SessionsTab delete", () => {
  it("deleting the open session clears the reading store and the last-opened marker", async () => {
    useReadingStore.setState({ id: "s1", docTitle: "Alice reading", extractedText: "Some extracted text one" });
    useSettingStore.setState({ lastOpenedSessionId: "s1" });
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const row = screen.getByText("Alice reading").closest("tr");
    if (!row) throw new Error("row Alice reading not found");
    fireEvent.click(within(row).getByTitle("history.delete"));

    await waitFor(() => expect(deleteRequests).toEqual(["s1"]));
    await waitFor(() => {
      expect(useHistoryStore.getState().history.some((h) => h.id === "s1")).toBe(false);
    });
    // The main page behind the dialog must go blank…
    expect(useReadingStore.getState().id).toBe("");
    expect(useReadingStore.getState().docTitle).toBe("");
    expect(useReadingStore.getState().extractedText).toBe("");
    // …and the deleted session must not come back as "last opened" on the
    // next page load.
    expect(useSettingStore.getState().lastOpenedSessionId).toBe("");
  });

  it("deleting a non-open session leaves the open session untouched", async () => {
    useReadingStore.setState({ id: "s1", docTitle: "Alice reading", extractedText: "Some extracted text one" });
    useSettingStore.setState({ lastOpenedSessionId: "s1" });
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Some extracted text two")).toBeTruthy());

    const row = screen.getByText("Some extracted text two").closest("tr");
    if (!row) throw new Error("row two not found");
    fireEvent.click(within(row).getByTitle("history.delete"));

    await waitFor(() => expect(deleteRequests).toEqual(["s2"]));
    await waitFor(() => {
      expect(useHistoryStore.getState().history.some((h) => h.id === "s2")).toBe(false);
    });
    expect(useReadingStore.getState().id).toBe("s1");
    expect(useReadingStore.getState().extractedText).toBe("Some extracted text one");
    expect(useSettingStore.getState().lastOpenedSessionId).toBe("s1");
  });

  it("a failed server delete keeps the row and the open session", async () => {
    deleteFails = true;
    useReadingStore.setState({ id: "s1", docTitle: "Alice reading", extractedText: "Some extracted text one" });
    useSettingStore.setState({ lastOpenedSessionId: "s1" });
    render(<SessionsTab onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Alice reading")).toBeTruthy());

    const row = screen.getByText("Alice reading").closest("tr");
    if (!row) throw new Error("row Alice reading not found");
    fireEvent.click(within(row).getByTitle("history.delete"));

    await waitFor(() => expect(deleteRequests).toEqual(["s1"]));
    // The server refused: nothing is removed locally and the reading store
    // keeps the session it is showing.
    expect(useHistoryStore.getState().history.some((h) => h.id === "s1")).toBe(true);
    expect(useReadingStore.getState().id).toBe("s1");
    expect(useReadingStore.getState().extractedText).toBe("Some extracted text one");
    expect(useSettingStore.getState().lastOpenedSessionId).toBe("s1");
  });
});
