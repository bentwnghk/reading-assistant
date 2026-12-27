"use client";
import { useTranslation } from "react-i18next";
import { cn } from "@/utils/style";
import { isExpressionCategory } from "@/constants/languageCheck";
import {
  AlternativesList,
  categoryStyle,
  explanationFor,
  HighlightPopover,
  useCategoryLabel,
} from "@/components/LanguageCheck/shared";
import type { ExplanationLanguage } from "@/store/languageCheck";

interface ErrorSpanProps {
  error: LanguageCheckError;
  number: number;
  text: string;
  language: ExplanationLanguage;
  active: boolean;
  onSelect: (id: string) => void;
}

/**
 * Inline highlight with an interactive popover card, via the shared
 * `HighlightPopover` shell (hover-intent / tap / keyboard; on the stacked
 * layout the tap-to-jump is deferred to the popover itself).
 */
export default function ErrorSpan({
  error,
  number,
  text,
  language,
  active,
  onSelect,
}: ErrorSpanProps) {
  const { t } = useTranslation();
  const label = useCategoryLabel()(error.category);
  const style = categoryStyle(error.category);

  const explanation = explanationFor(error, language);
  const isSuggestion = isExpressionCategory(error.category);

  return (
    <HighlightPopover
      id={`lc-err-${error.id}`}
      ariaLabel={`${label} (${number})`}
      active={active}
      onSelect={() => onSelect(error.id)}
      className={cn(
        "rounded-md border border-black/10 px-1 dark:border-white/10",
        style.highlight,
      )}
      popoverChildren={
        <>
          <p className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
            {label}{" "}
            <span className="font-semibold text-indigo-400">({number})</span>
          </p>
          <div className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <span className="font-medium text-muted-foreground">
              {t(
                isSuggestion
                  ? "languageCheck.results.suggestionLabel"
                  : "languageCheck.results.correctionLabel",
              )}
            </span>{" "}
            {error.correction ? (
              <span className="font-semibold text-green-700 dark:text-green-400">
                {error.correction}
              </span>
            ) : (
              <span className="italic text-muted-foreground">
                {t("languageCheck.results.delete")}
              </span>
            )}
          </div>
          <AlternativesList alternatives={error.alternatives} className="mt-2" />
          <p className="mt-2 text-sm leading-relaxed">
            {explanation || t("languageCheck.results.noExplanation")}
          </p>
        </>
      }
    >
      {text}
      <sup className="ml-0.5 text-[0.6em] font-semibold opacity-80">
        ({number})
      </sup>
    </HighlightPopover>
  );
}
