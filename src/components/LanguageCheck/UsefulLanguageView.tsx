"use client";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import {
  USEFUL_LANGUAGE_CATEGORIES,
  USEFUL_LANGUAGE_STYLES,
  type UsefulLanguageCategory,
} from "@/constants/languageCheck";
import { useLanguageCheckStore } from "@/store/languageCheck";
import {
  anchorUsefulLanguage,
  usefulLanguageSegments,
  type AnchoredUsefulLanguage,
} from "@/utils/usefulLanguage";
import AddToReviewListDialog from "@/components/Vocabulary/AddToReviewListDialog";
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
  const [hidden, setHidden] = useState<ReadonlySet<UsefulLanguageCategory>>(new Set());
  const [active, setActive] = useState<number | null>(null);
  const [popup, setPopup] = useState<number | null>(null);
  const [listOpen, setListOpen] = useState(false);

  const all = useMemo(() => anchorUsefulLanguage(text, items), [text, items]);
  // Numbers come from the full list so they stay stable while filtering.
  const shown = all.filter((a) => !hidden.has(a.item.category));
  const segments = usefulLanguageSegments(text, shown);

  // Words and phrases of the whole version, deduplicated for a review list.
  const reviewWords = useMemo(() => {
    const seen = new Set<string>();
    return all
      .filter((a) => USEFUL_LANGUAGE_STYLES[a.item.category].layer === "lexical")
      .flatMap(({ item }) => {
        const word = (item.headword || item.phrase).replace(/\s+/g, " ").trim().toLowerCase();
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
            entryType: (word.includes(" ") ? "phrase" : "word") as "word" | "phrase",
          },
        ];
      });
  }, [all]);

  const meaningOf = (i: UsefulLanguageItem) =>
    (language === "zh" ? i.meaningZh : i.meaning) || i.meaning;
  const tipOf = (i: UsefulLanguageItem) => (language === "zh" ? i.tipZh : i.tip) || i.tip;

  function toggle(category: UsefulLanguageCategory) {
    setPopup(null);
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(category)) next.add(category);
      return next;
    });
  }

  function scrollTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function selectMark(a: AnchoredUsefulLanguage) {
    setActive(a.number);
    // Stacked layout: the notes are below the essay, so jumping straight there
    // would lose the reader's place. Show a short popup first.
    if (window.matchMedia("(min-width: 1024px)").matches) {
      scrollTo(`${idPrefix}-note-${a.number}`);
    } else {
      setPopup(a.number);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t("languageCheck.useful.legend")}
        className="flex flex-wrap items-center gap-1.5"
      >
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
                  on ? USEFUL_LANGUAGE_STYLES[category].dot : "border border-muted-foreground/60",
                )}
              />
              <span className={cn(!on && "line-through")}>
                {t(`languageCheck.useful.categories.${category}`)}
              </span>
              <span className="font-semibold tabular-nums text-muted-foreground">{count}</span>
            </button>
          );
        })}
        <span className="text-xs text-muted-foreground">{t("languageCheck.useful.hint")}</span>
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
        <div className={cn("min-w-0 rounded-xl border bg-card p-5 sm:p-8", PANE)}>
          <p className="whitespace-pre-wrap break-words text-lg leading-[2.4rem]" lang="en">
            {segments.map((seg, i) => {
              const primary = seg.lexical ?? seg.structural;
              if (!primary) return <span key={i}>{seg.text}</span>;
              const isActive =
                active !== null &&
                (seg.lexical?.number === active || seg.structural?.number === active);
              const first = segments.findIndex(
                (s) => (s.lexical ?? s.structural)?.number === primary.number,
              );
              return (
                <Popover
                  key={i}
                  open={popup === primary.number && first === i}
                  onOpenChange={(open) => !open && setPopup(null)}
                >
                  <PopoverAnchor asChild>
                    <span
                      className={cn(
                        seg.structural &&
                          cn(
                            "box-decoration-clone pb-0.5",
                            USEFUL_LANGUAGE_STYLES[seg.structural.item.category].mark,
                          ),
                      )}
                    >
                      <span
                        id={first === i ? `${idPrefix}-mark-${primary.number}` : undefined}
                        role="button"
                        tabIndex={0}
                        data-useful={primary.item.category}
                        onClick={() => selectMark(primary)}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          selectMark(primary);
                        }}
                        className={cn(
                          "cursor-pointer box-decoration-clone rounded-sm py-0.5",
                          seg.lexical && USEFUL_LANGUAGE_STYLES[seg.lexical.item.category].mark,
                          isActive && "ring-2 ring-primary",
                        )}
                      >
                        {seg.text}
                      </span>
                      {seg.ending.map((a) => (
                        <sup key={a.number}>
                          <button
                            type="button"
                            onClick={() => selectMark(a)}
                            aria-label={`${t(`languageCheck.useful.categories.${a.item.category}`)} ${a.number}`}
                            className="ml-0.5 text-[0.65em] font-semibold text-muted-foreground hover:text-foreground"
                          >
                            {a.number}
                          </button>
                        </sup>
                      ))}
                    </span>
                  </PopoverAnchor>
                  {popup === primary.number && first === i && (
                    <PopoverContent
                      side="top"
                      collisionPadding={12}
                      onOpenAutoFocus={(e) => e.preventDefault()}
                      onCloseAutoFocus={(e) => e.preventDefault()}
                      className="z-[60] w-[min(20rem,calc(100vw-1.5rem))] space-y-2 text-sm"
                    >
                      <p className="font-semibold">{primary.item.phrase}</p>
                      <p>{meaningOf(primary.item)}</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setPopup(null);
                          scrollTo(`${idPrefix}-note-${primary.number}`);
                        }}
                      >
                        {t("languageCheck.useful.seeNote")}
                      </Button>
                    </PopoverContent>
                  )}
                </Popover>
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
                className={cn(
                  "shrink-0 rounded-xl border border-l-4 bg-card p-4 text-sm",
                  style.border,
                  active === a.number && "ring-2 ring-primary",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActive(a.number);
                    scrollTo(`${idPrefix}-mark-${a.number}`);
                  }}
                  className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className={cn("h-2.5 w-2.5 rounded-full", style.dot)} />
                    {a.number} · {t(`languageCheck.useful.categories.${a.item.category}`)}
                  </span>
                  <span className="mt-1 block break-words text-base font-semibold" lang="en">
                    {a.item.phrase}
                  </span>
                </button>
                <p className="mt-1 leading-relaxed">{meaningOf(a.item)}</p>
                {a.item.pattern && (
                  <NoteField label={t("languageCheck.useful.pattern")}>
                    <p className="rounded-md bg-muted px-2 py-1 font-medium" lang="en">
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

function NoteField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}
