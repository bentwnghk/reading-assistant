import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RAW, RAW_BRIEF, TASK } from "@/utils/prewriting.fixture";
import { usePrewritingStore } from "@/store/prewriting";

const replace = vi.fn();
let role = "teacher";
const session = () => ({ data: { user: { id: "u1", role } }, status: "authenticated" });
vi.mock("next-auth/react", () => ({ useSession: () => session() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  useSearchParams: () => new URLSearchParams("topic=t1"),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

/** Prompt → AI reply. */
let reply: (prompt: string, signal: AbortSignal) => Promise<string>;
vi.mock("@/hooks/useLanguageCheck", () => ({
  default: () => ({
    generate: (_m: string, _s: string, prompt: string, signal: AbortSignal) => reply(prompt, signal),
  }),
  isAbortError: (e: Error) => e.name === "AbortError",
  describeGenerationError: (e: Error) => e.message,
}));

import PrewritingContainer from "./PrewritingContainer";

const PARTS = ["pat", "structure", "language", "ideas", "plan"] as const;
const partOf = (prompt: string) => PARTS[Number(prompt.match(/Create PART (\d)/)?.[1] ?? 0) - 1];
const good = async (prompt: string) => JSON.stringify(partOf(prompt) ? RAW[partOf(prompt)] : RAW_BRIEF);

const puts: { expected: number | null }[] = [];
let putStatus = 200;

beforeEach(() => {
  role = "teacher";
  reply = good;
  puts.length = 0;
  putStatus = 200;
  usePrewritingStore.getState().reset();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (!String(url).includes("/worksheet")) return { ok: false, status: 404, json: async () => null };
    if (init?.method === "PUT") {
      puts.push(JSON.parse(String(init.body)));
      return { ok: putStatus === 200, status: putStatus, json: async () => ({ savedAt: 10 * puts.length }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ topic: { ...TASK, id: "t1", className: "S2 · English", questionImage: "" }, saved: null }),
    };
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const create = async () => fireEvent.click(await screen.findByText("languageCheck.prewriting.generate"));

describe("PrewritingContainer", () => {
  it("creates, saves and shows a worksheet; answers only in the teacher's version", async () => {
    render(<PrewritingContainer />);
    await create();
    await screen.findByText("Know the text type");
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].expected).toBeNull();
    expect(screen.queryByText(RAW.pat.purpose.explanation)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "languageCheck.prewriting.teacher" }));
    screen.getByText(RAW.pat.purpose.explanation);
  });

  it("retries a malformed reply once, then keeps the other sections and can redo the missing one", async () => {
    let planCalls = 0;
    reply = async (p) => (partOf(p) === "plan" ? (planCalls++, "{}") : good(p));
    render(<PrewritingContainer />);
    await create();
    const redo = await screen.findByText("languageCheck.prewriting.generateSection");
    expect(planCalls).toBe(2);
    screen.getByText("Know the text type");
    reply = good;
    await waitFor(() => expect(usePrewritingStore.getState().runs.t1).toBeUndefined());
    fireEvent.click(redo);
    await screen.findByText("Write your draft");
    await waitFor(() => expect(puts.map((p) => p.expected)).toEqual([null, 10]));
  });

  it("cancelling keeps nothing and returns to the setup", async () => {
    reply = (_p, signal) =>
      new Promise((_r, reject) =>
        signal.addEventListener("abort", () => reject(Object.assign(new Error("x"), { name: "AbortError" }))),
      );
    render(<PrewritingContainer />);
    await create();
    fireEvent.click(await screen.findByText("languageCheck.cancel"));
    await screen.findByText("languageCheck.prewriting.generate");
    expect(puts).toHaveLength(0);
  });

  it("keeps the worksheet on screen when a colleague saved first, and can replace theirs", async () => {
    putStatus = 409;
    render(<PrewritingContainer />);
    await create();
    const mine = await screen.findByText("languageCheck.prewriting.unsaved.keepMine");
    screen.getByText("Know the text type");
    putStatus = 200;
    await waitFor(() => expect(usePrewritingStore.getState().runs.t1).toBeUndefined());
    fireEvent.click(mine);
    await waitFor(() => expect(puts.map((p) => p.expected)).toEqual([null, 10]));
    await waitFor(() => expect(screen.queryByText("languageCheck.prewriting.unsaved.keepMine")).toBeNull());
  });

  it("sends students away", async () => {
    role = "student";
    render(<PrewritingContainer />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/writing-assessment"));
    expect(fetch).not.toHaveBeenCalled();
  });
});
