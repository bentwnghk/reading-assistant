"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, LoaderCircle } from "lucide-react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import {
  DEFAULT_CATEGORY_STYLE,
  isExpressionCategory,
  LANGUAGE_CHECK_CATEGORY_STYLES,
  type CategoryStyle,
  type LanguageCheckCategory,
} from "@/constants/languageCheck";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/utils/style";
import { diffChanges } from "@/utils/languageCheck";
import type { ExplanationLanguage } from "@/store/languageCheck";

/** English / 繁體中文 switch for the explanation language (workspace, staff detail, lessons). */
export function ExplanationLanguageToggle({
  language,
  onChange,
  className,
}: {
  language: ExplanationLanguage;
  onChange: (language: ExplanationLanguage) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm",
        className,
      )}
    >
      <span className={language === "en" ? "font-semibold" : "text-muted-foreground"}>
        English
      </span>
      <Switch
        checked={language === "zh"}
        onCheckedChange={(c) => onChange(c ? "zh" : "en")}
        aria-label={t("languageCheck.results.explanationLanguage")}
      />
      <span className={language === "zh" ? "font-semibold" : "text-muted-foreground"}>
        繁體中文
      </span>
    </div>
  );
}

const OPEN_DELAY = 120;
const CLOSE_DELAY = 180;

/**
 * Metadata line for the Corrections & Explanations card: correction /
 * suggestion counts, dropped-count and edited-transcript warnings, and the
 * re-check spinner. Rendered inside the card below the header (workspace,
 * staff essay dialog). The checking model is NOT shown here — the staff
 * dialog header already carries it next to the created date.
 */
export function ResultsSummary({
  essay,
  checking,
  className,
}: {
  essay: LanguageCheckEssay;
  checking: boolean;
  /** Extra classes for the wrapping line (e.g. `justify-center` in the empty card). */
  className?: string;
}) {
  const { t } = useTranslation();
  const suggestionTotal = essay.corrections.filter((e) =>
    isExpressionCategory(e.category),
  ).length;
  const errorTotal = essay.corrections.length - suggestionTotal;
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground",
        className,
      )}
    >
      {checking && <LoaderCircle className="h-4 w-4 animate-spin" />}
      <span className="font-medium text-foreground">
        {t("languageCheck.results.errorsFound", { count: errorTotal })}
        {suggestionTotal > 0 &&
          ` · ${t("languageCheck.results.suggestionsFound", { count: suggestionTotal })}`}
      </span>
      {essay.droppedCount > 0 && (
        <span className="text-amber-700 dark:text-amber-400">
          {t("languageCheck.check.dropped", { count: essay.droppedCount })}
        </span>
      )}
      {essay.transcript !== essay.checkedText && (
        <span className="text-amber-700 dark:text-amber-400">
          {t("languageCheck.review.changedSince")}
        </span>
      )}
    </p>
  );
}

/**
 * Shared interaction shell for the inline study highlights (the error chips
 * on Corrections & Explanations and the useful-language marks on Enhanced
 * Essays). Mouse: hover-intent opens the popover above the span, leaving
 * either closes it. Touch / keyboard: tap, Enter or Space toggles. The
 * popover never steals focus, so hovering over text does not scroll the page.
 *
 * On the stacked (<lg) layout with touch/pen input, tapping the highlight
 * only opens the popover — the notes live below the essay there, so an
 * immediate jump would scroll the text being read off-screen. Tapping the
 * popover then performs the `onSelect` jump (and closes it).
 */
export function HighlightPopover({
  id,
  ariaLabel,
  active,
  onSelect,
  className,
  children,
  popoverChildren,
}: {
  id?: string;
  ariaLabel: string;
  active: boolean;
  onSelect: () => void;
  /** Styling of the highlight itself (colour, underline, padding). */
  className?: string;
  children: React.ReactNode;
  popoverChildren: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerType = useRef<string>("mouse");

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const schedule = (next: boolean, delay: number) => {
    clearTimer();
    timer.current = setTimeout(() => setOpen(next), delay);
  };
  useEffect(() => clearTimer, []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <span
          ref={anchorRef}
          id={id}
          role="button"
          tabIndex={0}
          aria-label={ariaLabel}
          className={cn(
            "cursor-pointer box-decoration-clone rounded-sm py-0.5 transition-shadow",
            className,
            (active || open) && "ring-2 ring-primary ring-offset-1 ring-offset-background",
          )}
          onPointerDown={(e) => {
            pointerType.current = e.pointerType;
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") schedule(true, OPEN_DELAY);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") schedule(false, CLOSE_DELAY);
          }}
          onClick={() => {
            clearTimer();
            const isMouse = pointerType.current === "mouse";
            // Stacked (<lg) layout + touch/pen: jumping on tap would scroll
            // the whole page away from the word being read. Open the popover
            // only — the jump fires when the popover itself is tapped.
            const stackedTouch =
              !isMouse && !window.matchMedia("(min-width: 1024px)").matches;
            if (!stackedTouch) onSelect();
            setOpen((o) => (isMouse ? true : !o));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect();
              setOpen((o) => !o);
            }
          }}
        >
          {children}
        </span>
      </PopoverAnchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          side="top"
          align="center"
          sideOffset={8}
          collisionPadding={12}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            // Clicking the anchor itself must not dismiss-then-reopen.
            if (anchorRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") clearTimer();
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") schedule(false, CLOSE_DELAY);
          }}
          onPointerDown={(e) => {
            // Keep the ref accurate when the popover, not the span, is the
            // interaction target (hybrid devices: mouse open, finger tap).
            pointerType.current = e.pointerType;
          }}
          onClick={() => {
            // Deferred jump from the highlight tap on the stacked layout;
            // on wide layouts this just re-centers the note card.
            onSelect();
            if (pointerType.current !== "mouse") setOpen(false);
          }}
          className="z-[60] w-[min(26rem,calc(100vw-1.5rem))] rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        >
          {popoverChildren}
          <PopoverPrimitive.Arrow
            width={16}
            height={9}
            className="fill-popover stroke-border"
          />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </Popover>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  disabled?: boolean;
  title?: string;
}

/** Compact pill tab-switcher shared by every sub-view on /writing-assessment. */
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex gap-1 rounded-lg bg-muted p-1", className)}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-3 py-1 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            value === o.value
              ? "bg-background shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Status pill colours shared by the personal list and the staff log. */
export const STATUS_TONE: Record<"draft" | "transcribed" | "checked", string> = {
  draft: "bg-muted text-muted-foreground",
  transcribed: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  checked: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
};

export function categoryStyle(category: string): CategoryStyle {
  return (
    LANGUAGE_CHECK_CATEGORY_STYLES[category as LanguageCheckCategory] ??
    DEFAULT_CATEGORY_STYLE
  );
}

/** Localised category label (e.g. "Subject-verb agreement"). */
export function useCategoryLabel(): (category: string) => string {
  const { t } = useTranslation();
  return (category) =>
    t(`languageCheck.categories.${category}`, { defaultValue: category });
}

/** Explanation in the active language, falling back to the other one. */
export function explanationFor(
  error: LanguageCheckError,
  lang: ExplanationLanguage,
): string {
  const primary = lang === "zh" ? error.explanationZh : error.explanation;
  const secondary = lang === "zh" ? error.explanation : error.explanationZh;
  return primary.trim() || secondary.trim();
}

/** "Other ways to say it" chips for expression-tier suggestions. */
export function AlternativesList({
  alternatives,
  className,
}: {
  alternatives: string[] | undefined;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!alternatives || alternatives.length === 0) return null;
  return (
    <div className={className}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {t("languageCheck.results.alternatives")}
      </p>
      <ul className="mt-1 space-y-1">
        {alternatives.map((a) => (
          <li
            key={a}
            className="rounded-md border bg-muted/50 px-2 py-1 text-sm leading-snug"
          >
            {a}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Red-strikethrough → green chips, e.g. "of receiving" → "regarding". */
export function DiffChips({
  original,
  correction,
}: {
  original: string;
  correction: string;
}) {
  const { t } = useTranslation();
  const changes = diffChanges(original, correction);
  if (changes.length === 0) return null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      {changes.map((c, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1.5 text-sm">
          {c.removed ? (
            <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-700 line-through decoration-red-700/70 dark:bg-red-950 dark:text-red-300">
              {c.removed}
            </span>
          ) : (
            <span className="rounded bg-muted px-1.5 py-0.5 text-xs italic text-muted-foreground">
              {t("languageCheck.results.insert")}
            </span>
          )}
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          {c.added ? (
            <span className="rounded bg-green-100 px-1.5 py-0.5 font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
              {c.added}
            </span>
          ) : (
            <span className="rounded bg-muted px-1.5 py-0.5 text-xs italic text-muted-foreground">
              {t("languageCheck.results.delete")}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
