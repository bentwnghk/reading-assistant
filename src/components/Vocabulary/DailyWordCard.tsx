"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useVocabularyStore } from "@/store/vocabulary";
import { useSettingStore } from "@/store/setting";
import { useDailyWordStore, contentKey, imageStoreKey } from "@/store/dailyWord";
import { useDailyWordContent } from "@/hooks/useDailyWordContent";
import {
  computeStreak,
  dayKeyOf,
  diffDays,
  milestoneReached,
  parseDayKey,
  pickDailyWord,
  shiftDayKey,
} from "@/utils/dailyWord";
import { speakWord, unlockAudio, stopSpeaking } from "@/utils/tts";
import { parseError } from "@/utils/error";
import { cn } from "@/utils/style";

const MAX_AHEAD = 30;
const MAX_BACK = 365;
/**
 * Today's page must have been on screen this long before closing the dialog
 * asks "did you learn it?" — an accidental open/close must not nag.
 */
const VIEWED_DWELL_MS = 3000;
const NO_ASSIST = {
  autoComplete: "off",
  autoCorrect: "off",
  autoCapitalize: "off",
  spellCheck: false,
} as const;

type DayKind = "today" | "past" | "future";
type Translate = ReturnType<typeof useTranslation>["t"];

/**
 * Marks a day learned, then celebrates. Shared by the dialog CTA, the
 * close-confirm and the card's "Mark as learned" button so all three give
 * the same streak toast / confetti / milestone. Rejects when the store rolled
 * its optimistic update back (it has already toasted the error).
 */
async function completeDay(
  t: Translate,
  todayKey: string,
  dayKey: string,
  word: string,
  kind: DayKind
): Promise<void> {
  const onTime = kind === "today";
  await useDailyWordStore.getState().learn(dayKey, word, onTime);
  const newStreak = computeStreak(
    Object.entries(useDailyWordStore.getState().days)
      .filter(([, v]) => v.learnedAt && v.onTime)
      .map(([k]) => k),
    todayKey
  ).current;
  const milestone = onTime ? milestoneReached(newStreak) : null;
  confetti({
    particleCount: milestone ? 220 : 90,
    spread: milestone ? 110 : 70,
    origin: { y: 0.65 },
    disableForReducedMotion: true,
  });
  if (milestone) {
    toast.success(t("vocabulary.dailyWord.milestone", { count: milestone }), { duration: 6000 });
  } else if (onTime) {
    toast.success(t("vocabulary.dailyWord.streakToast", { count: newStreak }));
  } else if (kind === "future") {
    toast.success(t("vocabulary.dailyWord.aheadToast"));
  } else {
    toast.success(t("vocabulary.dailyWord.catchUpToast"));
  }
}

/**
 * True when the browser honours `@page { size: A4 landscape }` — Chromium
 * since 15, Firefox since 95. Safari 18.2+ applies the paper size but still
 * ignores the landscape/portrait keywords (WebKit bug 63575), and every iOS
 * browser is WebKit, so those get the jsPDF fallback instead. There is no JS
 * API for the print dialog; `@page` is the only way to pre-select orientation.
 */
function browserAutoSetsOrientation(): boolean {
  const uaData = (navigator as { userAgentData?: { brands?: { brand: string }[] } })
    .userAgentData;
  if (uaData?.brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge|Opera/i.test(b.brand))) {
    return true;
  }
  const ua = navigator.userAgent;
  // Desktop Chromium UAs carry "Chrome/" (also covers Samsung/Brave/Edge);
  // iOS Chrome/Firefox use CriOS/FxiOS and correctly fall through to false.
  return /Chrom(e|ium)\//.test(ua) || /Firefox\//.test(ua);
}

function useTodayKey(): string {
  const [key, setKey] = useState(() => dayKeyOf(new Date()));
  useEffect(() => {
    const tick = () => setKey(dayKeyOf(new Date()));
    const id = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return key;
}

function useDailyWordState() {
  const words = useVocabularyStore((s) => s.words);
  const todayKey = useTodayKey();
  const days = useDailyWordStore((s) => s.days);
  const load = useDailyWordStore((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  const candidates = useMemo(
    () => words.filter((w) => w.entryType !== "phrase" && !!w.word.trim()),
    [words]
  );

  /** Past days keep the word they were shown; everything else is computed. */
  const wordFor = (dayKey: string) => {
    const pinnedWord = days[dayKey]?.word;
    if (pinnedWord) {
      const hit = candidates.find((c) => c.word === pinnedWord);
      if (hit) return hit;
    }
    return pickDailyWord(candidates, dayKey);
  };

  const streak = useMemo(
    () =>
      computeStreak(
        Object.entries(days)
          .filter(([, v]) => v.learnedAt && v.onTime)
          .map(([k]) => k),
        todayKey
      ),
    [days, todayKey]
  );

  return { days, todayKey, candidates, wordFor, streak };
}

export function DailyWordCard() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { days, todayKey, candidates, wordFor, streak } = useDailyWordState();
  const todayWord = wordFor(todayKey);
  const pin = useDailyWordStore((s) => s.pin);
  const loaded = useDailyWordStore((s) => s.loaded);
  const viewedDay = useDailyWordStore((s) => s.viewedDay);

  // Pin only after the server's history has loaded, so another device's pick wins.
  useEffect(() => {
    if (loaded && todayWord && !days[todayKey]) pin(todayKey, todayWord.word);
  }, [loaded, todayWord, todayKey, days, pin]);

  if (candidates.length === 0 || !todayWord) return null;
  const done = !!days[todayKey]?.learnedAt;
  // The page was read but the day was never marked — closing the dialog is
  // where most users silently lose their streak, so keep the action on the
  // card too (it survives navigating away and back).
  const viewed = viewedDay === todayKey && !done;

  const markTodayLearned = async () => {
    try {
      await completeDay(t, todayKey, todayKey, todayWord.word, "today");
    } catch {
      // Rolled back + toasted by the store; the button stays for a retry.
    }
  };

  return (
    <>
      <div
        className={cn(
          "col-span-2 sm:col-span-1 relative overflow-hidden rounded-lg border p-3",
          "bg-gradient-to-br from-amber-50 to-emerald-50 dark:from-amber-950/30 dark:to-emerald-950/30",
          "border-amber-300/70 dark:border-amber-700/50 hover:shadow-md transition-all",
          !done && "ring-2 ring-amber-400/70"
        )}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={t("vocabulary.dailyWord.cardHint")}
          className="block w-full text-left cursor-pointer active:scale-[0.98] transition-transform"
        >
          <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground mb-1">
            <span className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-emerald-600" />
              {t("vocabulary.dailyWord.title")}
            </span>
            {streak.current > 0 && (
              <span className="flex items-center gap-0.5 text-xs font-semibold text-orange-500">
                <Flame className="h-3.5 w-3.5" />
                {streak.current}
              </span>
            )}
          </div>
          <div className="text-2xl font-bold truncate text-emerald-800 dark:text-emerald-300">
            {todayWord.word}
          </div>
          <div className="text-xs mt-0.5 flex items-center gap-1 text-muted-foreground">
            {done ? (
              <>
                <Check className="h-3.5 w-3.5 text-green-500" />
                {t("vocabulary.dailyWord.doneToday")}
              </>
            ) : viewed ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                {t("vocabulary.dailyWord.viewedHint")}
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                {t("vocabulary.dailyWord.tapToLearn")}
              </>
            )}
          </div>
        </button>
        {viewed && (
          <Button
            size="sm"
            onClick={markTodayLearned}
            className="mt-2 w-full bg-emerald-700 hover:bg-emerald-800 text-white"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {t("vocabulary.dailyWord.markLearned")}
          </Button>
        )}
      </div>
      {open && <DailyWordDialog open={open} onOpenChange={setOpen} />}
    </>
  );
}

function DailyWordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { days, todayKey, wordFor, streak } = useDailyWordState();
  const { ensure, error } = useDailyWordContent();
  const setNote = useDailyWordStore((s) => s.setNote);
  const pin = useDailyWordStore((s) => s.pin);
  const loaded = useDailyWordStore((s) => s.loaded);
  const markViewed = useDailyWordStore((s) => s.markViewed);
  const ensureImage = useDailyWordStore((s) => s.ensureImage);
  const images = useDailyWordStore((s) => s.images);
  const imageStatus = useDailyWordStore((s) => s.imageStatus);
  const { mode, accessPassword, ttsModel, ttsVoice, ttsPlaybackRate, openaicompatibleApiKey, openaicompatibleApiProxy } =
    useSettingStore();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  /** "Mark today's word as learned?" — shown when closing a read, unmarked day. */
  const [confirmOpen, setConfirmOpen] = useState(false);
  /** When today's page first came on screen (null = it hasn't yet). */
  const viewedAtRef = useRef<number | null>(null);
  const dayKey = shiftDayKey(todayKey, offset);
  const entry = wordFor(dayKey);
  const content = useDailyWordStore((s) =>
    entry ? s.content[contentKey(entry.word)] : undefined
  );
  const learned = days[dayKey]?.learnedAt ? days[dayKey] : undefined;
  const date = parseDayKey(dayKey);
  const locale = i18n.language || "en-US";
  const weekday = date.toLocaleDateString(locale, { weekday: "long" });
  const month = date.toLocaleDateString(locale, { month: "long" });
  const kind: DayKind = offset === 0 ? "today" : offset < 0 ? "past" : "future";
  const learnedCount = Object.values(days).filter((d) => d.learnedAt).length;

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!entry) return;
    if (loaded && offset <= 0 && !days[dayKey]) pin(dayKey, entry.word);
    if (content) return;
    let cancelled = false;
    setLoading(true);
    ensure(entry).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.word, retry, loaded]);

  // Today's page is on screen: remember it, so closing can ask whether it was
  // learned and the card can offer a direct "Mark as learned" afterwards.
  useEffect(() => {
    if (offset !== 0 || !content) return;
    if (viewedAtRef.current === null) viewedAtRef.current = Date.now();
    markViewed(todayKey);
  }, [offset, content, todayKey, markViewed]);

  // Warm tomorrow's page so "next" feels instant.
  useEffect(() => {
    if (!content || offset >= MAX_AHEAD) return;
    const next = wordFor(shiftDayKey(dayKey, 1));
    if (next) void ensure(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, dayKey]);

  // Real illustrations: generated once per word, then served from the DB.
  useEffect(() => {
    if (!entry || !content) return;
    void ensureImage(entry.word, "mascot");
    void ensureImage(entry.word, "scene");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.word, !!content]);

  useEffect(
    () => () => {
      stopSpeaking();
      void useDailyWordStore.getState().flushNotes();
    },
    []
  );

  const speak = async (text: string) => {
    await unlockAudio();
    await speakWord({
      word: text,
      model: ttsModel,
      voice: ttsVoice,
      speed: ttsPlaybackRate,
      mode,
      openaicompatibleApiKey,
      openaicompatibleApiProxy,
      accessPassword,
      audioRef,
      onError: (m) => toast.error(m),
    });
  };

  const handleLearned = async () => {
    if (!entry || learned) return;
    try {
      await completeDay(t, todayKey, dayKey, entry.word, kind);
    } catch {
      // Rolled back + toasted by the store; keep the CTA for a retry.
    }
  };

  /** X / ESC / backdrop: never drop a read-but-unmarked today on the floor. */
  const handleOpenChange = (next: boolean) => {
    if (next) {
      onOpenChange(true);
      return;
    }
    const readToday =
      offset === 0 &&
      !days[todayKey]?.learnedAt &&
      viewedAtRef.current !== null &&
      Date.now() - viewedAtRef.current >= VIEWED_DWELL_MS;
    if (readToday) {
      setConfirmOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const handleConfirmLearned = async () => {
    if (!entry) return;
    try {
      await completeDay(t, todayKey, todayKey, entry.word, "today");
    } catch {
      // Keep the confirm open: the learner said they learned it, so a failed
      // save must not silently turn into "Not yet".
      return;
    }
    setConfirmOpen(false);
    onOpenChange(false);
  };

  const handleConfirmNotYet = () => {
    setConfirmOpen(false);
    onOpenChange(false);
  };

  const startOfWeek = shiftDayKey(dayKey, -date.getDay());
  const strip = Array.from({ length: 7 }, (_, i) => shiftDayKey(startOfWeek, i));

  const go = (next: number) => {
    stopSpeaking();
    setOffset(Math.max(-MAX_BACK, Math.min(MAX_AHEAD, next)));
  };

  const renderSpread = (print: boolean) => {
    if (!entry) return null;
    return (
      <div
        className={cn(
          "rounded-xl border border-amber-300/60 bg-[#fbf5e4] grid overflow-hidden",
          print ? "grid-cols-2" : "dark:border-amber-800 dark:bg-stone-800 shadow-lg md:grid-cols-2"
        )}
      >
        {/* Front page */}
        <div
          className={cn(
            "border-amber-300/60 text-emerald-950",
            print ? "p-6 border-r" : "p-4 sm:p-6 md:border-r dark:border-amber-800 dark:text-emerald-100"
          )}
        >
          <div className="flex items-baseline justify-between text-sm font-serif">
            <span>{date.getFullYear()}</span>
            <span className="font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">{month}</span>
            <span>{weekday}</span>
          </div>
          <div className="relative flex items-end justify-center gap-3 mt-1">
            <div className={cn("font-black leading-none text-emerald-900", print ? "text-9xl" : "text-8xl sm:text-9xl dark:text-emerald-400")}>
              {date.getDate()}
            </div>
            <IllustrationSlot
              src={images[imageStoreKey(entry.word, "mascot")]}
              status={imageStatus[imageStoreKey(entry.word, "mascot")]}
              fallback={content?.mascot ?? "📖"}
              className={print ? "h-32 w-32 shrink-0" : "h-24 w-24 sm:h-32 sm:w-32 shrink-0"}
              emojiClassName={print ? "text-6xl" : "text-5xl sm:text-6xl"}
              print={print}
            />
          </div>

          <div className="mt-2 rounded-lg border-2 border-emerald-900/70 dark:border-emerald-500/60 p-3 text-center">
            <div className="flex items-center justify-center gap-2">
              <h2 className="text-4xl font-bold font-serif break-words">{entry.word}</h2>
              <button
                type="button"
                onClick={() => speak(entry.word)}
                aria-label={t("vocabulary.dailyWord.listen")}
                className="rounded-full p-1.5 hover:bg-emerald-900/10"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>
            <div className="text-sm italic mt-0.5">
              {entry.syllabification && <span className="mr-2 not-italic opacity-70">{entry.syllabification}</span>}
              <b>{content?.partOfSpeech || entry.partOfSpeech}</b>{" "}
              {content?.meaningZh || entry.chineseDefinition}
            </div>
            {entry.englishDefinition && (
              <div className="text-xs opacity-80 mt-1">{entry.englishDefinition}</div>
            )}
            {content && (
              <div className="mt-2 pt-2 border-t border-emerald-900/20 text-sm text-left">
                <button type="button" className="text-left" onClick={() => speak(content.example)}>
                  {content.example}
                </button>
                <div className="opacity-80">{content.exampleZh}</div>
              </div>
            )}
          </div>

          {content && content.collocations.length > 0 && (
            <PageBox title={t("vocabulary.dailyWord.expand")}>
              <ul className="text-sm divide-y divide-emerald-900/15">
                {content.collocations.map((c) => (
                  <li key={c.phrase} className="flex justify-between gap-2 py-0.5">
                    <button type="button" className="text-left hover:underline" onClick={() => speak(c.phrase)}>
                      • {c.phrase}
                    </button>
                    <span className="opacity-80 text-right">{c.zh}</span>
                  </li>
                ))}
              </ul>
            </PageBox>
          )}
        </div>

        {/* Back page */}
        <div
          className={cn(
            "space-y-3 text-emerald-950 border-amber-300/60",
            print ? "p-6" : "p-4 sm:p-6 dark:text-emerald-100 border-t md:border-t-0 dark:border-amber-800"
          )}
        >
          {content ? (
            <>
              <div className="rounded-lg border-2 border-emerald-900/70 dark:border-emerald-500/60 p-3">
                <div className="text-sm">{content.quoteZh}</div>
                <div className="text-sm italic font-serif mt-1 border-t border-emerald-900/20 pt-1">
                  <button type="button" className="text-left" onClick={() => speak(content.quote)}>
                    {content.quote}
                  </button>
                </div>
                <div className="mt-2 text-center">
                  <IllustrationSlot
                    src={images[imageStoreKey(entry.word, "scene")]}
                    status={imageStatus[imageStoreKey(entry.word, "scene")]}
                    fallback={content.scene.join(" ")}
                    className="w-full aspect-video"
                    emojiClassName="text-3xl tracking-widest"
                    print={print}
                    onRetry={() => {
                      useDailyWordStore.setState((st) => {
                        const imageStatus = { ...st.imageStatus };
                        delete imageStatus[imageStoreKey(entry.word, "scene")];
                        return { imageStatus };
                      });
                      void ensureImage(entry.word, "scene");
                    }}
                  />
                  {content.sceneCaption && (
                    <div className="text-xs opacity-70 mt-1">{content.sceneCaption}</div>
                  )}
                </div>
              </div>
              <div className={cn("grid gap-3", print ? "grid-cols-2" : "sm:grid-cols-2")}>
                {content.decode.length > 0 && (
                  <PageBox title={t("vocabulary.dailyWord.decode")}>
                    <ul className="text-xs space-y-1">
                      {content.decode.map((d) => (
                        <li key={d}>• {d}</li>
                      ))}
                    </ul>
                  </PageBox>
                )}
                <div className="space-y-3">
                  {content.family.length > 0 && (
                    <PageBox title={t("vocabulary.dailyWord.family")}>
                      <RelatedList items={content.family} onSpeak={speak} />
                    </PageBox>
                  )}
                  {content.associations.length > 0 && (
                    <PageBox title={t("vocabulary.dailyWord.associations")}>
                      <RelatedList items={content.associations} onSpeak={speak} />
                    </PageBox>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-sm text-muted-foreground">
              {loading ? (
                <>
                  <Loader2 className="h-6 w-6 mx-auto mb-2 animate-spin" />
                  {t("vocabulary.dailyWord.preparing")}
                </>
              ) : (
                <>
                  <p className="mb-3">{error ?? t("vocabulary.dailyWord.failed")}</p>
                  <Button variant="outline" size="sm" onClick={() => setRetry((n) => n + 1)}>
                    <RefreshCw className="h-4 w-4 mr-1" />
                    {t("vocabulary.dailyWord.retry")}
                  </Button>
                </>
              )}
            </div>
          )}
          <PageBox title={t("vocabulary.dailyWord.writeTitle")}>
            {print ? (
              <div className="min-h-[3.5rem] whitespace-pre-wrap break-words text-sm">
                {days[dayKey]?.note ?? ""}
              </div>
            ) : (
            <Textarea
              {...NO_ASSIST}
              {...({ writingsuggestions: "false" } as object)}
              value={days[dayKey]?.note ?? ""}
              onChange={(e) => setNote(dayKey, entry.word, e.target.value.slice(0, 500))}
              placeholder={t("vocabulary.dailyWord.writePlaceholder", { word: entry.word })}
              rows={2}
              className="bg-transparent text-sm"
            />
            )}
          </PageBox>
        </div>
      </div>
    );
  };

  const printRootRef = useRef<HTMLDivElement | null>(null);
  const [printReady, setPrintReady] = useState(false);
  useEffect(() => setPrintReady(true), []);

  useEffect(() => {
    const root = document.documentElement;
    const wasDark = { current: false };
    const fit = () => {
      const el = printRootRef.current;
      if (!el) return;
      const sheet = el.firstElementChild as HTMLElement | null;
      if (!sheet) return;
      sheet.style.zoom = "1";
      const mm = 96 / 25.4;
      const maxW = (297 - 16) * mm;
      const maxH = (210 - 16) * mm;
      const scale = Math.min(1, maxH / sheet.offsetHeight, maxW / sheet.offsetWidth);
      sheet.style.zoom = String(scale);
    };
    const before = () => {
      wasDark.current = root.classList.contains("dark");
      root.classList.remove("dark");
      fit();
    };
    const after = () => {
      document.getElementById("daily-word-page-style")?.remove();
      root.classList.remove("printing-daily-word");
      if (wasDark.current) root.classList.add("dark");
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const exportPdf = async () => {
    // Exact A4-landscape PDF for browsers that can't auto-set landscape
    // (Safari + every iOS browser): geometry is guaranteed by jsPDF, which
    // also fits the spread onto the single sheet, same as the print path.
    const sheet = printRootRef.current?.firstElementChild as HTMLElement | null;
    const spread = sheet?.firstElementChild as HTMLElement | null;
    if (!spread) return;
    setIsExportingPdf(true);
    try {
      const [{ toCanvas }, { jsPDF }] = await Promise.all([
        import("html-to-image"),
        import("jspdf"),
      ]);
      // html2canvas mis-positions text in WebKit; html-to-image lets the
      // browser itself lay out the text. The first pass warms fonts/images.
      const opts = { pixelRatio: 2, backgroundColor: "#f6efdc" };
      await toCanvas(spread, opts);
      const canvas = await toCanvas(spread, opts);
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const fit = Math.min(
        (pageW - margin * 2) / canvas.width,
        (pageH - margin * 2) / canvas.height
      );
      const imgW = canvas.width * fit;
      const imgH = canvas.height * fit;
      pdf.addImage(
        canvas.toDataURL("image/jpeg", 0.92),
        "JPEG",
        (pageW - imgW) / 2,
        (pageH - imgH) / 2,
        imgW,
        imgH
      );
      pdf.save(`daily-word-${dayKey}.pdf`);
    } catch (e) {
      toast.error(parseError(e));
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    stopSpeaking();
    if (!browserAutoSetsOrientation()) {
      void exportPdf();
      return;
    }
    // Unnamed @page, injected only while printing: some Chrome builds ignore
    // the named page and fall back to portrait, which stacked the spread.
    if (!document.getElementById("daily-word-page-style")) {
      const st = document.createElement("style");
      st.id = "daily-word-page-style";
      st.textContent = "@page{size:A4 landscape;margin:8mm}";
      document.head.appendChild(st);
    }
    document.documentElement.classList.add("printing-daily-word");
    window.print();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          className="daily-word-dialog max-w-4xl flex flex-col gap-0 overflow-hidden p-0 border-amber-200 dark:border-amber-900 bg-[#f6efdc] dark:bg-stone-900"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            // The "mark as learned?" confirm stacks on top: outside
            // interactions belong to it — and on touch the tap that closed it
            // can arrive here after its layer unmounted mid-event (Rules §O).
            if (confirmOpen) {
              e.preventDefault();
              return;
            }
            const target = e.detail.originalEvent.target as Node | null;
            if (target && !target.isConnected) e.preventDefault();
          }}
        >
          <DialogTitle className="sr-only">{t("vocabulary.dailyWord.title")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("vocabulary.dailyWord.cardHint")}
          </DialogDescription>

          {/* Only this area scrolls; the action bar below is always visible. */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide">
            <div className="px-4 pt-5 pb-2 sm:px-6">
              {/* pr reserves the corner for DialogContent's built-in close button
                  (absolute right-4 top-4) so the "next day" arrow clears it. */}
              <div className="flex items-center justify-between gap-2 pr-8">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => go(offset - 1)}
                  disabled={offset <= -MAX_BACK}
                  aria-label={t("vocabulary.dailyWord.prevDay")}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="flex-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
                  <span className="flex items-center gap-1 font-semibold text-orange-500">
                    <Flame className="h-4 w-4" />
                    {t("vocabulary.dailyWord.streak", { count: streak.current })}
                  </span>
                  <span className="text-muted-foreground">
                    {t("vocabulary.dailyWord.best", { count: streak.best })}
                  </span>
                  <span className="text-muted-foreground">
                    {t("vocabulary.dailyWord.total", { count: learnedCount })}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => go(offset + 1)}
                  disabled={offset >= MAX_AHEAD}
                  aria-label={t("vocabulary.dailyWord.nextDay")}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>

              <div className="mt-3 flex items-center justify-center gap-1.5">
                {strip.map((k) => {
                  const isLearned = !!days[k]?.learnedAt;
                  const o = diffDays(todayKey, k);
                  const disabled = o < -MAX_BACK || o > MAX_AHEAD;
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={disabled}
                      onClick={() => go(o)}
                      className={cn(
                        "flex flex-col items-center w-9 sm:w-11 rounded-md py-1 text-[11px] transition-colors disabled:opacity-40",
                        k === dayKey ? "bg-emerald-700 text-white" : "hover:bg-black/5 dark:hover:bg-white/10",
                        k === todayKey && k !== dayKey && "ring-1 ring-emerald-600"
                      )}
                    >
                      <span className="opacity-70">
                        {parseDayKey(k).toLocaleDateString(locale, { weekday: "narrow" })}
                      </span>
                      <span className="font-semibold">{parseDayKey(k).getDate()}</span>
                      <span className="h-3 flex items-center">
                        {isLearned ? (
                          <Check className={cn("h-3 w-3", k === dayKey ? "text-white" : "text-green-600")} />
                        ) : (
                          <span className="h-1 w-1 rounded-full bg-current opacity-30" />
                        )}
                      </span>
                    </button>
                  );
                })}
                {offset !== 0 && (
                  <Button variant="ghost" size="sm" onClick={() => go(0)} className="ml-1">
                    {t("vocabulary.dailyWord.backToToday")}
                  </Button>
                )}
              </div>
            </div>

            {!entry ? null : (
              <div className="px-3 pb-4 sm:px-6">{renderSpread(false)}</div>
            )}
          </div>

          {/* Sticky action bar. The CTA used to sit at the end of the scroll
              area — below the fold on phones, where most users never found it.
              One short row; the hint only takes a second line on narrow screens. */}
          {!entry ? null : (
            <div className="shrink-0 border-t border-amber-300/60 dark:border-amber-800 bg-[#f6efdc] dark:bg-stone-900 px-3 py-1.5 sm:px-6 sm:py-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrint}
                  disabled={!content || isExportingPdf}
                  aria-label={t("vocabulary.dailyWord.print")}
                  className="shrink-0 px-2 sm:px-3"
                >
                  {isExportingPdf ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">{t("vocabulary.dailyWord.print")}</span>
                </Button>
                {learned ? (
                  <div className="flex flex-1 items-center justify-end gap-1.5 text-sm font-semibold text-green-700 dark:text-green-400">
                    <Check className="h-4 w-4 shrink-0" />
                    {t("vocabulary.dailyWord.learnedDone")}
                    {!learned.onTime && (
                      <span className="text-xs font-normal opacity-80">
                        ({t("vocabulary.dailyWord.bonus")})
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <p className="hidden sm:block flex-1 min-w-0 truncate text-xs text-muted-foreground">
                      {t(`vocabulary.dailyWord.hint.${kind}`)}
                    </p>
                    <Button
                      size="sm"
                      onClick={handleLearned}
                      className="flex-1 sm:flex-none sm:px-4 bg-emerald-700 hover:bg-emerald-800 text-white transition-shadow duration-300 shadow-[0_0_10px_2px_rgba(52,211,153,0.5)] dark:shadow-[0_0_10px_2px_rgba(110,231,183,0.6)] hover:shadow-[0_0_14px_4px_rgba(52,211,153,0.6)] dark:hover:shadow-[0_0_14px_4px_rgba(110,231,183,0.7)]"
                    >
                      <Sparkles className="h-4 w-4" />
                      {t(`vocabulary.dailyWord.learnBtn.${kind}`)}
                    </Button>
                  </>
                )}
              </div>
              {!learned && (
                <p className="sm:hidden mt-1 text-[11px] leading-tight text-muted-foreground">
                  {t(`vocabulary.dailyWord.hint.${kind}`)}
                </p>
              )}
            </div>
          )}
        </DialogContent>
        {printReady &&
          entry &&
          createPortal(
            <div ref={printRootRef} className="daily-word-print-root" aria-hidden>
              <div className="daily-word-print-sheet">{renderSpread(true)}</div>
            </div>,
            document.body
          )}
      </Dialog>

      {/* Closing a day that was read but never marked is where the streak is
          silently lost — ask instead of dismissing. */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("vocabulary.dailyWord.confirm.title")}</DialogTitle>
            <DialogDescription>
              {t("vocabulary.dailyWord.confirm.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={handleConfirmNotYet}>
              {t("vocabulary.dailyWord.confirm.notYet")}
            </Button>
            <Button
              onClick={handleConfirmLearned}
              className="bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              {t("vocabulary.dailyWord.confirm.yes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function IllustrationSlot({
  src,
  status,
  fallback,
  className,
  emojiClassName,
  onRetry,
  print,
}: {
  src?: string;
  status?: "loading" | "failed";
  fallback: string;
  className?: string;
  emojiClassName?: string;
  onRetry?: () => void;
  print?: boolean;
}) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return (
      <div className={cn("relative overflow-hidden rounded-lg", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          onError={() => setBroken(true)}
          className={cn("h-full w-full object-contain", !print && "animate-in fade-in duration-500")}
        />
      </div>
    );
  }
  return (
    <div
      className={cn(
        "relative flex flex-col items-center justify-center rounded-lg select-none",
        status === "loading" && "animate-pulse bg-emerald-900/5",
        className
      )}
      aria-busy={status === "loading"}
    >
      <span className={emojiClassName} aria-hidden>
        {fallback}
      </span>
      {status === "loading" && (
        <span className="mt-1 text-[10px] opacity-60 flex items-center gap-1">
          <Loader2 className="h-3 w-3 animate-spin" />
          {t("vocabulary.dailyWord.drawing")}
        </span>
      )}
      {status === "failed" && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 text-[10px] underline opacity-70 hover:opacity-100"
        >
          {t("vocabulary.dailyWord.drawRetry")}
        </button>
      )}
    </div>
  );
}

function PageBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 first:mt-0 rounded-lg border border-emerald-900/50 dark:border-emerald-500/40 p-2.5">
      <div className="inline-block rounded-full bg-emerald-800 text-white text-xs font-semibold px-2.5 py-0.5 mb-1.5">
        {title}
      </div>
      {children}
    </div>
  );
}

function RelatedList({
  items,
  onSpeak,
}: {
  items: { word: string; pos: string; zh: string }[];
  onSpeak: (text: string) => void;
}) {
  return (
    <ul className="text-xs space-y-0.5">
      {items.map((r) => (
        <li key={r.word} className="flex justify-between gap-2">
          <button type="button" className="font-semibold hover:underline" onClick={() => onSpeak(r.word)}>
            {r.word}
          </button>
          <span className="opacity-80 text-right">
            <i>{r.pos}</i> {r.zh}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default DailyWordCard;
