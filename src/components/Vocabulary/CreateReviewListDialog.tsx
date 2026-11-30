"use client";

import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Sparkles,
  LoaderCircle,
  X,
  Plus,
  ClipboardPaste,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ArrowLeft,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useVocabularyStore } from "@/store/vocabulary";
import { useReadingStore } from "@/store/reading";
import { showUnlockedAchievements } from "@/store/achievements";
import { useManualVocabulary } from "@/hooks/useManualVocabulary";
import { MANUAL_VOCABULARY_MAX_ITEMS } from "@/constants/vocabularyManual";
import { checkManualTerm, splitPastedTerms } from "@/utils/vocabularyManual";
import { parseError } from "@/utils/error";
import { cn } from "@/utils/style";

type Step = "enter" | "generating" | "review";

interface DraftItem extends ReviewListWord {
  entryType: "word" | "phrase";
  /** Already in the learner's bank — existing definitions are reused, no AI call. */
  inBank: boolean;
  /** AI could not produce an entry (learner can retry or fill in by hand). */
  failed: boolean;
}

interface CreateReviewListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

const EMPTY_FIELDS = {
  syllabification: "",
  partOfSpeech: "",
  englishDefinition: "",
  chineseDefinition: "",
  example: "",
};

export default function CreateReviewListDialog({
  open,
  onOpenChange,
  onCreated,
}: CreateReviewListDialogProps) {
  const { t } = useTranslation();
  const K = "vocabulary.reviewLists.create";
  const { enrich } = useManualVocabulary();
  const bank = useVocabularyStore((s) => s.words);

  const [step, setStep] = useState<Step>("enter");
  const [name, setName] = useState("");
  const [input, setInput] = useState("");
  const [terms, setTerms] = useState<string[]>([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [items, setItems] = useState<DraftItem[]>([]);
  const [saving, setSaving] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const bankByWord = new Map(bank.map((w) => [w.word.toLowerCase(), w]));

  const reset = () => {
    abortRef.current?.abort();
    setStep("enter");
    setName("");
    setInput("");
    setTerms([]);
    setPasteOpen(false);
    setPasteText("");
    setItems([]);
    setSaving(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      if (saving) return;
      reset();
    }
    onOpenChange(next);
  };

  const addTerms = (raws: string[]) => {
    const next = [...terms];
    const seen = new Set(next.map((x) => x.toLowerCase()));
    let dupes = 0;
    let rejected = 0;
    let full = false;
    for (const raw of raws) {
      if (!raw.trim()) continue;
      const check = checkManualTerm(raw);
      if (!check.ok) {
        rejected++;
        continue;
      }
      if (seen.has(check.term.toLowerCase())) {
        dupes++;
        continue;
      }
      if (next.length >= MANUAL_VOCABULARY_MAX_ITEMS) {
        full = true;
        break;
      }
      seen.add(check.term.toLowerCase());
      next.push(check.term);
    }
    setTerms(next);
    if (full) toast.error(t(`${K}.limitReached`, { max: MANUAL_VOCABULARY_MAX_ITEMS }));
    else if (rejected > 0) toast.error(t(`${K}.skippedInvalid`, { count: rejected }));
    else if (dupes > 0) toast.info(t(`${K}.skippedDuplicates`, { count: dupes }));
  };

  const commitInput = () => {
    if (!input.trim()) return;
    // A typed comma/semicolon separates items, like pressing Enter.
    addTerms(input.includes("\n") || /[,;，；、]/.test(input) ? splitPastedTerms(input) : [input]);
    setInput("");
    inputRef.current?.focus();
  };

  const handlePasteAdd = () => {
    addTerms(splitPastedTerms(pasteText));
    setPasteText("");
    setPasteOpen(false);
    inputRef.current?.focus();
  };

  const runGenerate = async (pending: string[], base: DraftItem[]) => {
    const ac = new AbortController();
    abortRef.current = ac;
    setProgress({ done: 0, total: pending.length });
    const age = Math.max(8, Math.min(18, useReadingStore.getState().studentAge || 13));
    try {
      const { entries, failed } = await enrich(pending, age, {
        signal: ac.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (ac.signal.aborted) return;
      const failedSet = new Set(failed);
      setItems(
        base.map((it) => {
          if (!pending.includes(it.word)) return it;
          const e = entries.get(it.word);
          return e
            ? {
                ...it,
                syllabification: e.syllabification,
                partOfSpeech: e.partOfSpeech || (it.entryType === "phrase" ? "phrase" : ""),
                englishDefinition: e.englishDefinition,
                chineseDefinition: e.chineseDefinition,
                example: e.example,
                failed: false,
              }
            : { ...it, failed: failedSet.has(it.word) };
        })
      );
      if (failed.length > 0) toast.error(t(`${K}.someFailed`, { count: failed.length }));
    } catch (e) {
      if (!ac.signal.aborted) {
        toast.error(parseError(e));
        setItems(base.map((it) => (pending.includes(it.word) ? { ...it, failed: true } : it)));
      }
    } finally {
      if (!ac.signal.aborted) setStep("review");
    }
  };

  const handleGenerate = () => {
    if (!name.trim() || terms.length === 0) return;
    const draft: DraftItem[] = terms.map((word) => {
      const existing = bankByWord.get(word.toLowerCase());
      const entryType = word.includes(" ") ? "phrase" : "word";
      const hasDefs = !!existing && !!(existing.englishDefinition || existing.chineseDefinition);
      return existing && hasDefs
        ? {
            word,
            entryType,
            syllabification: existing.syllabification,
            partOfSpeech: existing.partOfSpeech,
            englishDefinition: existing.englishDefinition,
            chineseDefinition: existing.chineseDefinition,
            example: existing.example,
            inBank: true,
            failed: false,
          }
        : { word, entryType, ...EMPTY_FIELDS, inBank: !!existing, failed: false };
    });
    setItems(draft);
    const pending = draft.filter((d) => !(d.inBank && d.englishDefinition)).map((d) => d.word);
    if (pending.length === 0) {
      setStep("review");
      return;
    }
    setStep("generating");
    void runGenerate(pending, draft);
  };

  const retryFailed = () => {
    const pending = items.filter((i) => i.failed).map((i) => i.word);
    if (pending.length === 0) return;
    setStep("generating");
    void runGenerate(pending, items);
  };

  const patchItem = (word: string, patch: Partial<DraftItem>) =>
    setItems((prev) => prev.map((i) => (i.word === word ? { ...i, ...patch } : i)));

  const removeItem = (word: string) => setItems((prev) => prev.filter((i) => i.word !== word));

  const handleSave = async () => {
    if (items.length === 0 || !name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vocabulary/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          words: items.map((i) => ({
            word: i.word,
            syllabification: i.syllabification,
            partOfSpeech: i.partOfSpeech,
            englishDefinition: i.englishDefinition,
            chineseDefinition: i.chineseDefinition,
            example: i.example,
          })),
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const added = (data.added?.words ?? 0) + (data.added?.phrases ?? 0);
      toast.success(t(`${K}.success`, { count: items.length, added }));
      showUnlockedAchievements(data.newlyUnlocked ?? []);
      await useVocabularyStore.getState().fetchVocabulary();
      onCreated();
      reset();
      onOpenChange(false);
    } catch {
      toast.error(t(`${K}.saveError`));
      setSaving(false);
    }
  };

  const failedCount = items.filter((i) => i.failed).length;
  const newCount = terms.filter((w) => !bankByWord.has(w.toLowerCase())).length;
  const inBankCount = terms.length - newCount;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl max-h-[88vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-500" />
            {t(`${K}.title`)}
          </DialogTitle>
          <DialogDescription>{t(`${K}.step.${step}`)}</DialogDescription>
        </DialogHeader>

        {step === "enter" && (
          <div className="space-y-4 flex-1 min-h-0 overflow-y-auto px-1">
            <div>
              <label className="text-sm font-medium">{t("vocabulary.reviewLists.listName")}</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t(`${K}.namePlaceholder`)}
                className="mt-1"
                maxLength={200}
              />
            </div>

            <div>
              <label className="text-sm font-medium">{t(`${K}.addLabel`)}</label>
              <div className="mt-1 flex gap-2">
                <Input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      commitInput();
                    }
                  }}
                  placeholder={t(`${K}.inputPlaceholder`)}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  maxLength={200}
                />
                <Button type="button" onClick={commitInput} disabled={!input.trim()}>
                  <Plus className="h-4 w-4 mr-1" />
                  {t(`${K}.add`)}
                </Button>
              </div>
              <div className="flex items-center justify-between mt-1.5">
                <p className="text-xs text-muted-foreground">{t(`${K}.hint`)}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs shrink-0"
                  onClick={() => setPasteOpen((o) => !o)}
                >
                  <ClipboardPaste className="h-3.5 w-3.5 mr-1" />
                  {t(`${K}.pasteToggle`)}
                </Button>
              </div>
              {pasteOpen && (
                <div className="mt-2 space-y-2 rounded-md border bg-muted/30 p-3">
                  <Textarea
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={t(`${K}.pastePlaceholder`)}
                    rows={4}
                    spellCheck={false}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPasteOpen(false)}>
                      {t("share.close")}
                    </Button>
                    <Button size="sm" onClick={handlePasteAdd} disabled={!pasteText.trim()}>
                      {t(`${K}.pasteAdd`)}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium text-muted-foreground">
                  {t(`${K}.yourItems`, { count: terms.length, max: MANUAL_VOCABULARY_MAX_ITEMS })}
                </span>
                {terms.length > 0 && (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-destructive"
                    onClick={() => setTerms([])}
                  >
                    {t(`${K}.clearAll`)}
                  </button>
                )}
              </div>
              {terms.length === 0 ? (
                <div className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
                  {t(`${K}.emptyItems`)}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 rounded-md border p-2 max-h-52 overflow-y-auto">
                  {terms.map((w) => {
                    const phrase = w.includes(" ");
                    const known = bankByWord.has(w.toLowerCase());
                    return (
                      <span
                        key={w}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border pl-3 pr-1 py-1 text-sm",
                          phrase
                            ? "border-cyan-500/40 bg-cyan-500/10"
                            : "border-emerald-500/40 bg-emerald-500/10"
                        )}
                        title={known ? t(`${K}.alreadyInBank`) : undefined}
                      >
                        {w}
                        {known && <CheckCircle2 className="h-3.5 w-3.5 text-muted-foreground" />}
                        <button
                          type="button"
                          aria-label={t("vocabulary.reviewLists.removeItem")}
                          className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-destructive"
                          onClick={() => setTerms((prev) => prev.filter((x) => x !== w))}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
              {inBankCount > 0 && (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted-foreground">
                  <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  {t(`${K}.bankNote`, { count: inBankCount })}
                </p>
              )}
            </div>
          </div>
        )}

        {step === "generating" && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-12 text-center">
            <LoaderCircle className="h-8 w-8 animate-spin text-emerald-500" />
            <p className="font-medium">{t(`${K}.generating`)}</p>
            <p className="text-sm text-muted-foreground">
              {t(`${K}.generatingProgress`, { done: progress.done, total: progress.total })}
            </p>
            <div className="h-1.5 w-56 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{
                  width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        )}

        {step === "review" && (
          <div className="space-y-3 flex-1 min-h-0 overflow-y-auto px-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium truncate">{name}</p>
              <span className="text-xs text-muted-foreground shrink-0">
                {t(`${K}.itemCount`, { count: items.length })}
              </span>
            </div>
            {failedCount > 0 && (
              <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                <span className="flex-1">{t(`${K}.someFailed`, { count: failedCount })}</span>
                <Button size="sm" variant="outline" onClick={retryFailed}>
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  {t(`${K}.retry`)}
                </Button>
              </div>
            )}
            <p className="text-xs text-muted-foreground">{t(`${K}.reviewHint`)}</p>
            {items.map((it) => (
              <div
                key={it.word}
                className={cn("rounded-lg border p-3 space-y-2", it.failed && "border-amber-500/50")}
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold break-words min-w-0">{it.word}</span>
                  <span
                    className={cn(
                      "shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded",
                      it.entryType === "phrase"
                        ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {t(
                      it.entryType === "phrase"
                        ? "vocabulary.reviewLists.typePhrase"
                        : "vocabulary.reviewLists.typeWord"
                    )}
                  </span>
                  {it.inBank && (
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {t(`${K}.alreadyInBank`)}
                    </span>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="ml-auto h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeItem(it.word)}
                    title={t("vocabulary.reviewLists.removeItem")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field
                    label={t("reading.glossary.syllabification")}
                    value={it.syllabification}
                    onChange={(v) => patchItem(it.word, { syllabification: v })}
                  />
                  <Field
                    label={t("reading.glossary.partOfSpeech")}
                    value={it.partOfSpeech}
                    onChange={(v) => patchItem(it.word, { partOfSpeech: v })}
                  />
                </div>
                <Field
                  label={t("reading.glossary.englishDefinition")}
                  value={it.englishDefinition}
                  onChange={(v) => patchItem(it.word, { englishDefinition: v })}
                  multiline
                />
                <Field
                  label={t("reading.glossary.chineseDefinition")}
                  value={it.chineseDefinition}
                  onChange={(v) => patchItem(it.word, { chineseDefinition: v })}
                  multiline
                />
                <Field
                  label={t("reading.glossary.example")}
                  value={it.example}
                  onChange={(v) => patchItem(it.word, { example: v })}
                  multiline
                />
              </div>
            ))}
            {items.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t("vocabulary.reviewLists.previewEmpty")}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          {step === "enter" && (
            <>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                {t("share.close")}
              </Button>
              <Button onClick={handleGenerate} disabled={!name.trim() || terms.length === 0}>
                <Sparkles className="h-4 w-4 mr-1" />
                {t(`${K}.generate`, { count: terms.length })}
              </Button>
            </>
          )}
          {step === "generating" && (
            <Button
              variant="outline"
              onClick={() => {
                abortRef.current?.abort();
                setStep("enter");
              }}
            >
              {t(`${K}.cancel`)}
            </Button>
          )}
          {step === "review" && (
            <>
              <Button variant="outline" onClick={() => setStep("enter")} disabled={saving}>
                <ArrowLeft className="h-4 w-4 mr-1" />
                {t(`${K}.back`)}
              </Button>
              <Button onClick={handleSave} disabled={saving || items.length === 0 || !name.trim()}>
                {saving ? t("vocabulary.reviewLists.saving") : t(`${K}.save`, { count: items.length })}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label className="text-[11px] font-medium text-muted-foreground">{label}</label>
      {multiline ? (
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={2}
          className="mt-0.5 min-h-0 text-sm"
          spellCheck={false}
        />
      ) : (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-0.5 h-8 text-sm"
          spellCheck={false}
        />
      )}
    </div>
  );
}
