"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useVocabularyStore } from "@/store/vocabulary";

type IncludeChoice = "words" | "phrases" | "both";

interface AddToReviewListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Words to put in the new list, e.g. analytics "most missed" rows or the
   * useful-language highlights. When omitted, the words selected in the
   * vocabulary table (store selection) are used instead.
   */
  words?: ReviewListWord[];
  /** Prefills the list-name input each time the dialog opens (the caller
   * recomputes it per open, so timestamps stay current). */
  defaultName?: string;
}

/**
 * Create Review List from an explicit set of words (same layout as the
 * Glossary dialog): an Include scope picker (words / phrases / both, with
 * counts) and a Preview whose rows can be removed one by one.
 */
export default function AddToReviewListDialog({
  open,
  onOpenChange,
  words,
  defaultName,
}: AddToReviewListDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [include, setInclude] = useState<IncludeChoice>("both");
  // Working set of previewed entries — the include scope's full contents,
  // minus whatever the user has removed with the per-row X buttons.
  const [entries, setEntries] = useState<ReviewListWord[]>([]);
  // The include scope's source list, snapshotted on open (counts for the
  // radios and the reset source when the scope changes).
  const [scope, setScope] = useState<ReviewListWord[]>([]);
  const [saving, setSaving] = useState(false);
  const { selectedWordIds, words: bankWords } = useVocabularyStore();

  // Explicit words win over the store selection. Kept in a ref so a caller
  // that rebuilds its array every render cannot reset the user's edits
  // mid-open — the snapshot is taken once, when the dialog opens.
  const latestWords = useRef(words);
  latestWords.current = words;
  const listWords: ReviewListWord[] =
    words ??
    bankWords
      .filter((w) => selectedWordIds.has(w.id))
      .map((w) => ({
        word: w.word,
        syllabification: w.syllabification,
        partOfSpeech: w.partOfSpeech,
        englishDefinition: w.englishDefinition,
        chineseDefinition: w.chineseDefinition,
        example: w.example,
        entryType: w.entryType,
      }));
  const latestListWords = useRef(listWords);
  latestListWords.current = listWords;

  const isPhrase = (w: ReviewListWord) => (w.entryType ?? "word") === "phrase";
  const scopeFor = (choice: IncludeChoice, from: ReviewListWord[]) =>
    choice === "words"
      ? from.filter((w) => !isPhrase(w))
      : choice === "phrases"
        ? from.filter(isPhrase)
        : from;

  // Reset on open: prefill the name with the caller's suggestion (e.g. the
  // analytics "Most missed words - <date time>" default) or clear any stale
  // text, and preselect whichever entry types actually exist.
  useEffect(() => {
    if (!open) return;
    const from = latestWords.current ?? latestListWords.current;
    setSaving(false);
    setScope(from);
    const initial: IncludeChoice =
      from.some(isPhrase) && from.some((w) => !isPhrase(w))
        ? "both"
        : from.some(isPhrase)
          ? "phrases"
          : "words";
    setInclude(initial);
    setEntries(scopeFor(initial, from));
    const suggested = defaultName?.trim();
    setName(suggested ? suggested.slice(0, 200) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultName]);

  // Switching scope starts from that scope's full contents — removals are
  // per-choice and do not carry across radio changes.
  const handleIncludeChange = (value: string) => {
    const choice = value as IncludeChoice;
    setInclude(choice);
    setEntries(scopeFor(choice, scope));
  };

  const handleRemoveEntry = (index: number) => {
    setEntries((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!name.trim() || entries.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/review-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), words: entries }),
      });
      if (res.status === 401) {
        toast.error(t("vocabulary.reviewLists.signInRequired"));
        return;
      }
      if (!res.ok) throw new Error("Failed");
      toast.success(
        t(
          include === "phrases"
            ? "vocabulary.reviewLists.createdPhrase"
            : include === "both"
              ? "vocabulary.reviewLists.createdItems"
              : "vocabulary.reviewLists.created",
          { count: entries.length }
        )
      );
      setName("");
      onOpenChange(false);
    } catch {
      toast.error(t("vocabulary.reviewLists.createError"));
    } finally {
      setSaving(false);
    }
  };

  const options: { value: IncludeChoice; count: number; labelKey: string }[] = [
    {
      value: "words",
      count: scope.filter((w) => !isPhrase(w)).length,
      labelKey: "vocabulary.reviewLists.includeWords",
    },
    {
      value: "phrases",
      count: scope.filter(isPhrase).length,
      labelKey: "vocabulary.reviewLists.includePhrases",
    },
    {
      value: "both",
      count: scope.length,
      labelKey: "vocabulary.reviewLists.includeBoth",
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{t("vocabulary.reviewLists.addTitle")}</DialogTitle>
          <DialogDescription>
            {t(
              include === "phrases"
                ? "vocabulary.reviewLists.addDescriptionPhrase"
                : "vocabulary.reviewLists.addDescription",
              { count: entries.length }
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 flex-1 min-h-0 overflow-y-auto px-1">
          <div>
            <label className="text-sm font-medium">
              {t("vocabulary.reviewLists.listName")}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("vocabulary.reviewLists.listNamePlaceholder")}
              className="mt-1"
              maxLength={200}
            />
          </div>

          <div>
            <Label className="text-sm font-medium">
              {t("vocabulary.reviewLists.includeLabel")}
            </Label>
            <RadioGroup
              value={include}
              onValueChange={handleIncludeChange}
              className="mt-2 gap-2"
            >
              {options.map((option) => (
                <div
                  key={option.value}
                  className="flex items-center space-x-2 rounded-md border px-3 py-2"
                >
                  <RadioGroupItem
                    value={option.value}
                    id={`addtolist-include-${option.value}`}
                    disabled={option.count === 0}
                  />
                  <Label
                    htmlFor={`addtolist-include-${option.value}`}
                    className="font-normal cursor-pointer flex-1"
                  >
                    {t(option.labelKey, { count: option.count })}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          <div className="flex flex-col min-h-0">
            <label className="text-sm font-medium text-muted-foreground mb-1">
              {t("vocabulary.reviewLists.preview")} ({entries.length})
            </label>
            <div className="border rounded-md overflow-hidden max-h-48 min-h-0 overflow-y-auto">
              <div className="divide-y">
                {entries.map((w, i) => (
                  <div
                    key={`${w.word}-${i}`}
                    className="flex items-center gap-2 text-sm py-2 px-3 hover:bg-muted min-w-0"
                  >
                    <span className="font-medium shrink-0">{w.word}</span>
                    <span className="text-muted-foreground truncate min-w-0 flex-1">
                      {w.chineseDefinition || w.englishDefinition}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                      title={t("vocabulary.reviewLists.removeItem")}
                      onClick={() => handleRemoveEntry(i)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
                {entries.length === 0 && (
                  <div className="text-center py-6 text-muted-foreground text-sm">
                    {t("vocabulary.reviewLists.previewEmpty")}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            {t("share.close")}
          </Button>
          <Button
            onClick={handleSave}
            disabled={!name.trim() || saving || entries.length === 0}
          >
            {saving
              ? t("vocabulary.reviewLists.saving")
              : t("vocabulary.reviewLists.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
