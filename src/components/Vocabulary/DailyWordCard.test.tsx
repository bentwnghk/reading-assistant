import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

/**
 * `t` backed by the REAL locale files, so a missing/typo'd key renders the raw
 * key and fails the assertions instead of passing silently.
 */
vi.mock("react-i18next", async () => {
  const { createInstance } = await import("i18next");
  const en = (await import("@/locales/en-US.json")).default;
  const zh = (await import("@/locales/zh-HK.json")).default;
  const i18n = createInstance();
  await i18n.init({
    lng: "en-US",
    fallbackLng: "en-US",
    resources: { "en-US": { translation: en }, "zh-HK": { translation: zh } },
    interpolation: { escapeValue: false },
  });
  return { useTranslation: () => ({ t: i18n.t, i18n }) };
});
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));
vi.mock("@/utils/tts", () => ({
  speakWord: vi.fn(),
  unlockAudio: vi.fn(async () => {}),
  stopSpeaking: vi.fn(),
}));
vi.mock("@/store/achievements", () => ({ showUnlockedAchievements: vi.fn() }));

/** The AI page: resolved with `null` unless a test seeds the store's content. */
const ensure = vi.fn(async (_word: { word: string }) => null);
vi.mock("@/hooks/useDailyWordContent", () => ({
  useDailyWordContent: () => ({
    ensure: (word: { word: string }) => ensure(word),
    error: null,
  }),
}));

/** Hoisted: the store mock factory runs while `./DailyWordCard` is imported. */
const { WORD } = vi.hoisted(() => ({
  WORD: {
    word: "serendipity",
    entryType: "word",
    syllabification: "ser·en·dip·i·ty",
    partOfSpeech: "noun",
    englishDefinition: "the occurrence of happy or beneficial events by chance",
    chineseDefinition: "意外發現珍奇事物的機緣",
    example: "Finding that book was pure serendipity.",
  },
}));

vi.mock("@/store/vocabulary", () => {
  const state = { words: [WORD], viewingUserId: null };
  const useVocabularyStore = Object.assign(
    (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state),
    { getState: () => state, setState: () => {} }
  );
  return { useVocabularyStore };
});

vi.mock("@/store/setting", () => {
  const state = {
    mode: "proxy",
    accessPassword: "test",
    ttsModel: "tts-1",
    ttsVoice: "alloy",
    ttsPlaybackRate: 1,
    openaicompatibleApiKey: "",
    openaicompatibleApiProxy: "",
    imageModel: "gpt-image-1",
  };
  const useSettingStore = Object.assign(() => state, { getState: () => state });
  return { useSettingStore };
});

import DailyWordCard from "./DailyWordCard";
import { useDailyWordStore } from "@/store/dailyWord";
import { dayKeyOf } from "@/utils/dailyWord";
import en from "@/locales/en-US.json";

const D = en.vocabulary.dailyWord;

/** A prepared calendar page — its presence is what counts as "read". */
const CONTENT = {
  mascot: "📖",
  mascotPrompt: "",
  partOfSpeech: "noun",
  meaningZh: "意外發現珍奇事物的機緣",
  example: "Finding that book was pure serendipity.",
  exampleZh: "找到那本書純屬機緣巧合。",
  quote: "Serendipity favours the prepared mind.",
  quoteZh: "機緣偏愛有準備的心。",
  scene: ["📚", "✨"],
  sceneCaption: "",
  scenePrompt: "",
  decode: ["seren + dipity"],
  family: [{ word: "serendipitous", pos: "adj", zh: "偶然的" }],
  associations: [{ word: "luck", pos: "noun", zh: "運氣" }],
  collocations: [{ phrase: "pure serendipity", zh: "純屬巧合" }],
};

const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  const ok = (data: unknown) => ({ ok: true, json: async () => data }) as unknown as Response;
  if (input.startsWith("/api/vocabulary/daily-word/image")) return ok({ image: "" });
  if (body.action === "pin") {
    return ok({ day: { word: body.word, learnedAt: null, onTime: false, note: "" } });
  }
  if (body.action === "learn") {
    return ok({
      day: { word: body.word, learnedAt: Date.now(), onTime: body.onTime, note: "" },
      newlyUnlocked: [],
      srs: null,
    });
  }
  if (body.action === "note") return ok({ success: true });
  return ok({ days: {} });
});

const posted = (action: string) =>
  fetchMock.mock.calls
    .map(([, init]) => (init?.body ? JSON.parse(String(init.body)) : {}))
    .filter((body) => body.action === action);

/** Opens the calendar page and waits for its action bar. */
async function openPage(actionBarText: string = D.learnBtn.today) {
  fireEvent.click(screen.getByTitle(D.cardHint));
  await screen.findByText(actionBarText);
}

/** Closes through the calendar dialog's built-in X. */
function clickClose() {
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
}

/** Today's page prepared + on screen long enough to count as read. */
async function openReadPage(actionBarText?: string) {
  useDailyWordStore.getState().setContent(WORD.word, CONTENT);
  render(<DailyWordCard />);
  await openPage(actionBarText);
  vi.setSystemTime(Date.now() + 3100);
}

beforeEach(() => {
  // Only the clock is faked: the "page has been on screen for a while" check
  // reads Date.now(), while React / Radix / testing-library keep real timers.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  ensure.mockClear();
  useDailyWordStore.getState().reset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("DailyWordCard learn button", () => {
  it("keeps the learn button pinned outside the scrolling area", async () => {
    render(<DailyWordCard />);
    await openPage();
    // It used to be the last element of the scroll area — below the fold on
    // phones, where most users never found it.
    const cta = screen.getByRole("button", { name: D.learnBtn.today });
    expect(cta.closest(".scrollbar-hide")).toBeNull();
    expect(cta.closest(".shrink-0")).not.toBeNull();
  });

  it("marks the day from the card once the page has been read", async () => {
    await openReadPage();
    clickClose();
    await screen.findByText(D.confirm.title);
    fireEvent.click(screen.getByRole("button", { name: D.confirm.notYet }));
    await waitFor(() => expect(screen.queryByText(D.learnBtn.today)).toBeNull());

    expect(screen.getByText(D.viewedHint)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: D.markLearned }));
    await waitFor(() => expect(posted("learn")).toHaveLength(1));
    expect(posted("learn")[0]).toEqual({
      action: "learn",
      dayKey: dayKeyOf(new Date()),
      word: WORD.word,
      onTime: true,
    });
    await waitFor(() => expect(screen.getByText(D.doneToday)).toBeTruthy());
    expect(screen.queryByRole("button", { name: D.markLearned })).toBeNull();
  });
});

describe("DailyWordCard close confirmation", () => {
  it("asks instead of dismissing a day that was read but never marked", async () => {
    await openReadPage();
    clickClose();

    await screen.findByText(D.confirm.title);
    // The calendar page is still open behind the confirm.
    expect(screen.getByText(D.learnBtn.today)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: D.confirm.notYet }));
    await waitFor(() => expect(screen.queryByText(D.confirm.title)).toBeNull());
    expect(screen.queryByText(D.learnBtn.today)).toBeNull();
    expect(posted("learn")).toHaveLength(0);
  });

  it("marks the day when the learner confirms", async () => {
    await openReadPage();
    clickClose();
    await screen.findByText(D.confirm.title);

    fireEvent.click(screen.getByRole("button", { name: D.confirm.yes }));
    await waitFor(() => expect(posted("learn")).toHaveLength(1));
    expect(posted("learn")[0]).toMatchObject({ dayKey: dayKeyOf(new Date()), onTime: true });
    await waitFor(() => expect(screen.queryByText(D.confirm.title)).toBeNull());
    expect(screen.queryByText(D.learnBtn.today)).toBeNull();
    expect(screen.getByText(D.doneToday)).toBeTruthy();
  });

  it("does not ask when the page was never shown", async () => {
    render(<DailyWordCard />);
    await openPage();
    vi.setSystemTime(Date.now() + 3100);
    clickClose();

    await waitFor(() => expect(screen.queryByText(D.learnBtn.today)).toBeNull());
    expect(screen.queryByText(D.confirm.title)).toBeNull();
  });

  it("does not ask when the page was only on screen for a moment", async () => {
    useDailyWordStore.getState().setContent(WORD.word, CONTENT);
    render(<DailyWordCard />);
    await openPage();
    clickClose();

    await waitFor(() => expect(screen.queryByText(D.learnBtn.today)).toBeNull());
    expect(screen.queryByText(D.confirm.title)).toBeNull();
  });

  it("does not ask when the day is already learned", async () => {
    useDailyWordStore.setState({
      loaded: true,
      days: {
        [dayKeyOf(new Date())]: {
          word: WORD.word,
          learnedAt: Date.now(),
          onTime: true,
          note: "",
        },
      },
    });
    await openReadPage(D.learnedDone);
    clickClose();

    await waitFor(() => expect(screen.queryByText(D.learnedDone)).toBeNull());
    expect(screen.queryByText(D.confirm.title)).toBeNull();
  });
});

describe("DailyWordCard stacked confirm dialog (Rules §O)", () => {
  it("never lets an outside interaction close the calendar page while the confirm is open", async () => {
    await openReadPage();
    clickClose();
    await screen.findByText(D.confirm.title);

    // A tap/click outside both dialogs (e.g. on the backdrop) belongs to the
    // confirm on top — the calendar page underneath must survive it.
    fireEvent.pointerDown(document.body, { button: 0 });
    await waitFor(() => {
      expect(screen.getByText(D.learnBtn.today)).toBeTruthy();
    });
  });

  it("ignores outside interactions whose target was removed from the DOM mid-event", async () => {
    // Touch race regression (Rules §O): on touch, Radix defers a dialog's
    // outside-pointer check to the click that follows the tap, and a tap on
    // the confirm's X unmounts the confirm inside that same click — so the
    // calendar dialog sees an "outside" interaction whose target has already
    // been removed from the DOM. The race itself cannot be reproduced in jsdom
    // (event ordering differs), so the guard's branch is exercised directly:
    // the target is detached by a capture-phase listener mid-event.
    await openReadPage();

    const scratch = document.createElement("div");
    document.body.appendChild(scratch);
    document.addEventListener("pointerdown", () => scratch.remove(), {
      capture: true,
      once: true,
    });
    fireEvent.pointerDown(scratch, { button: 0 });

    await waitFor(() => {
      expect(screen.getByText(D.learnBtn.today)).toBeTruthy();
      expect(screen.queryByText(D.confirm.title)).toBeNull();
    });
  });
});
