"use client";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  USEFUL_LANGUAGE_CATEGORIES,
  USEFUL_LANGUAGE_STYLES,
  type UsefulLanguageCategory,
} from "@/constants/languageCheck";
import { useLanguageCheckStore } from "@/store/languageCheck";
import AddToReviewListDialog from "@/components/Vocabulary/AddToReviewListDialog";
import { HighlightPopover } from "@/components/LanguageCheck/shared";
import {
  anchorUsefulLanguage,
  usefulLanguageSegments,
} from "@/utils/usefulLanguage";
import { cn } from "@/utils/style";

interface UsefulLanguageViewProps {
  /** Prefix for element ids, unique per essay version. */
  idPrefix: string;
  text: string;
  items: UsefulLanguageItem[];
  /** Offer "Add to new review list" (only to the essay's owner). */
  canAddToList: boolean;
  /** Suggested name for that new review list. */
  listName: string;
}

const PANE = "lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto";

/** Enhanced essay with highlighted language (left) and study notes (right). */
export default function UsefulLanguageView({
  idPrefix,
  text,
  items,
  canAddToList,
  listName,
}: UsefulLanguageViewProps) {
  const { t } = useTranslation();
  const language = useLanguageCheckStore((s) => s.explanationLanguage);
  const [hidden, setHidden] = useState<ReadonlySet<UsefulLanguageCategory>>(
    new Set(),
  );
  const [active, setActive] = useState<number | null>(null);
  const [listOpen, setListOpen] = useState(false);

  const all = useMemo(() => anchorUsefulLanguage(text, items), [text, items]);
  // Numbers come from the full list so they stay stable while filtering.
  const shown = all.filter((a) => !hidden.has(a.item.category));
  const segments = usefulLanguageSegments(text, shown);

  // Words and phrases of the whole version, deduplicated for a review list.
  const reviewWords = useMemo(() => {
    const seen = new Set<string>();
    return all
      .filter(
        (a) => USEFUL_LANGUAGE_STYLES[a.item.category].layer === "lexical",
      )
      .flatMap(({ item }) => {
        const word = (item.headword || item.phrase)
          .replace(/\s+/g, " ")
          .trim()
          .toLowerCase();
        if (!word || seen.has(word)) return [];
        seen.add(word);
        return [
          {
            word,
            syllabification: item.syllabification,
            partOfSpeech: item.partOfSpeech,
            englishDefinition: item.meaning,
            chineseDefinition: item.meaningZh,
            example: item.example,
            entryType: (word.includes(" ") ? "phrase" : "word") as
              "word" | "phrase",
          },
        ];
      });
  }, [all]);

  const meaningOf = (i: UsefulLanguageItem) =>
    (language === "zh" ? i.meaningZh : i.meaning) || i.meaning;
  const tipOf = (i: UsefulLanguageItem) =>
    (language === "zh" ? i.tipZh : i.tip) || i.tip;

  function toggle(category: UsefulLanguageCategory) {
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(category)) next.add(category);
      return next;
    });
  }

  function scrollTo(id: string) {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /**
   * Every path that reaches here should scroll to the note card: on wide
   * layouts it is the highlight tap itself; on stacked (<lg) touch layouts
   * the shell defers the jump to the popover tap, which also lands here.
   */
  function selectNote(number: number) {
    setActive(number);
    scrollTo(`${idPrefix}-note-${number}`);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t("languageCheck.useful.legend")}
        className="flex flex-wrap items-center gap-1.5"
      >
        <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {t("languageCheck.useful.tierLabel")}
        </span>
        {USEFUL_LANGUAGE_CATEGORIES.map((category) => {
          const count = all.filter((a) => a.item.category === category).length;
          if (count === 0) return null;
          const on = !hidden.has(category);
          return (
            <button
              key={category}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(category)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on
                  ? "bg-card hover:bg-accent"
                  : "border-dashed text-muted-foreground hover:bg-accent/50",
              )}
            >
              <span
                className={cn(
                  "h-2.5 w-2.5 rounded-full",
                  on
                    ? USEFUL_LANGUAGE_STYLES[category].dot
                    : "border border-muted-foreground/60",
                )}
              />
              <span className={cn(!on && "line-through")}>
                {t(`languageCheck.useful.categories.${category}`)}
              </span>
              <span className="font-semibold tabular-nums text-muted-foreground">
                {count}
              </span>
            </button>
          );
        })}
        <span className="text-xs text-muted-foreground">
          {t("languageCheck.useful.hint")}
        </span>
        {canAddToList && reviewWords.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto h-8 gap-1.5"
            onClick={() => setListOpen(true)}
          >
            <ListPlus className="h-3.5 w-3.5" />
            {t("languageCheck.useful.addToList")}
          </Button>
        )}
      </div>
      <AddToReviewListDialog
        open={listOpen}
        onOpenChange={setListOpen}
        words={reviewWords}
        defaultName={listName}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div
          className={cn("min-w-0 rounded-xl border bg-card p-5 sm:p-8", PANE)}
        >
          <p
            className="whitespace-pre-wrap break-words text-lg leading-[2.4rem]"
            lang="en"
          >
            {segments.map((seg, i) => {
              const primary = seg.lexical ?? seg.structural;
              if (!primary) return <span key={i}>{seg.text}</span>;
              const first = segments.findIndex(
                (s) => (s.lexical ?? s.structural)?.number === primary.number,
              );
              const label = t(
                `languageCheck.useful.categories.${primary.item.category}`,
              );
              return (
                <HighlightPopover
                  key={i}
                  id={
                    first === i
                      ? `${idPrefix}-mark-${primary.number}`
                      : undefined
                  }
                  ariaLabel={`${label} (${primary.number})`}
                  active={active === primary.number}
                  onSelect={() => selectNote(primary.number)}
                  className={cn(
                    // The highlight style of whichever layer is on the
                    // outside (a lexical phrase nested in a pattern keeps
                    // its tint on an inner span below).
                    primary === seg.lexical
                      ? USEFUL_LANGUAGE_STYLES[primary.item.category].mark
                      : cn(
                          "pb-0.5",
                          USEFUL_LANGUAGE_STYLES[primary.item.category].mark,
                        ),
                  )}
                  popoverChildren={
                    <>
                      <p className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                        {label}{" "}
                        <span className="font-semibold text-indigo-400">
                          ({primary.number})
                        </span>
                      </p>
                      {(primary.item.partOfSpeech ||
                        primary.item.syllabification) && (
                        <p
                          className="mt-1.5 text-xs text-muted-foreground"
                          lang="en"
                        >
                          {[
                            primary.item.partOfSpeech,
                            primary.item.syllabification,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                      <p className="mt-2 text-sm leading-relaxed">
                        {meaningOf(primary.item)}
                      </p>
                      {primary.item.pattern && (
                        <div className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">
                          <span className="font-semibold" lang="en">
                            {primary.item.pattern}
                          </span>
                        </div>
                      )}
                      {tipOf(primary.item) && (
                        <p className="mt-2 text-sm leading-relaxed">
                          <span className="font-semibold">
                            {t("languageCheck.useful.tip")}:{" "}
                          </span>
                          {tipOf(primary.item)}
                        </p>
                      )}
                      {primary.item.example && (
                        <>
                          <p
                            className="mt-2 text-sm italic leading-relaxed"
                            lang="en"
                          >
                            {primary.item.example}
                          </p>
                          {language === "zh" && primary.item.exampleZh && (
                            <p className="text-sm leading-relaxed text-muted-foreground">
                              {primary.item.exampleZh}
                            </p>
                          )}
                        </>
                      )}
                    </>
                  }
                >
                  {seg.lexical && seg.structural ? (
                    <span
                      className={
                        USEFUL_LANGUAGE_STYLES[seg.lexical.item.category].mark
                      }
                    >
                      {seg.text}
                    </span>
                  ) : (
                    seg.text
                  )}
                  {seg.ending.map((a) => (
                    <sup
                      key={a.number}
                      className="ml-0.5 text-[0.6em] font-semibold opacity-80"
                    >
                      ({a.number})
                    </sup>
                  ))}
                </HighlightPopover>
              );
            })}
          </p>
        </div>

        <ol className={cn("flex min-w-0 flex-col gap-3 lg:pr-1", PANE)}>
          {shown.map((a) => {
            const style = USEFUL_LANGUAGE_STYLES[a.item.category];
            return (
              <li
                key={a.number}
                id={`${idPrefix}-note-${a.number}`}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setActive(a.number);
                  scrollTo(`${idPrefix}-mark-${a.number}`);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActive(a.number);
                    scrollTo(`${idPrefix}-mark-${a.number}`);
                  }
                }}
                className={cn(
                  "shrink-0 cursor-pointer rounded-xl border border-l-4 bg-card p-4 text-sm transition-all hover:shadow-md",
                  style.border,
                  active === a.number && "ring-2 ring-primary",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span
                    className={cn("h-2.5 w-2.5 rounded-full", style.dot)}
                  />
                  {a.number} ·{" "}
                  {t(`languageCheck.useful.categories.${a.item.category}`)}
                </span>
                <span
                  className="mt-1 block break-words text-base font-semibold"
                  lang="en"
                >
                  {a.item.phrase}
                </span>
                {(a.item.partOfSpeech || a.item.syllabification) && (
                  <p className="mt-1 text-xs text-muted-foreground" lang="en">
                    {[a.item.partOfSpeech, a.item.syllabification]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
                <p className="mt-1 leading-relaxed">{meaningOf(a.item)}</p>
                {a.item.pattern && (
                  <NoteField label={t("languageCheck.useful.pattern")}>
                    <p
                      className="rounded-md bg-muted px-2 py-1 font-medium"
                      lang="en"
                    >
                      {a.item.pattern}
                    </p>
                  </NoteField>
                )}
                {tipOf(a.item) && (
                  <NoteField label={t("languageCheck.useful.tip")}>
                    <p className="leading-relaxed">{tipOf(a.item)}</p>
                  </NoteField>
                )}
                {a.item.example && (
                  <NoteField label={t("languageCheck.useful.example")}>
                    <p className="italic leading-relaxed" lang="en">
                      {a.item.example}
                    </p>
                    {language === "zh" && a.item.exampleZh && (
                      <p className="leading-relaxed text-muted-foreground">
                        {a.item.exampleZh}
                      </p>
                    )}
                  </NoteField>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function NoteField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}
