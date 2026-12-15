"use client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Loader2, ArrowLeft, FileCheck2 } from "lucide-react";
import { generateText } from "ai";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useReadingStore, getAbortController, removeAbortController } from "@/store/reading";
import { useSettingStore } from "@/store/setting";
import useModelProvider from "@/hooks/useAiProvider";
import { sentenceWorksheetPrompt } from "@/constants/readingPrompts";
import { parseError } from "@/utils/error";
import { formatDateTime } from "@/utils/formatDate";
import {
  SENTENCE_WORKSHEET_FOCUSES,
  SENTENCE_WORKSHEET_LANGUAGES,
  parseFocusWorksheet,
} from "@/utils/sentenceWorksheet";
import { exportSentenceWorksheetDocx } from "@/utils/sentenceWorksheetExport";

interface Props {
  sentence: string;
  analysis: string;
  context: string;
  /** Previously generated worksheet saved on this sentence analysis (re-downloadable). */
  savedWorksheet?: SentenceAnalysisWorksheet | null;
  onBack: () => void;
}

const MAX_ATTEMPTS = 2;

export default function SentenceWorksheetPanel({ sentence, analysis, context, savedWorksheet, onBack }: Props) {
  const { t, i18n } = useTranslation();
  const { createModelProvider } = useModelProvider();
  const sentenceAnalysisModel = useSettingStore((s) => s.sentenceAnalysisModel);
  const studentAge = useReadingStore((s) => s.studentAge);
  const docTitle = useReadingStore((s) => s.docTitle);
  const isGenerating = useReadingStore((s) => !!s.activeGenerations["sentence-worksheet"]);
  const setGenerating = useReadingStore((s) => s.setGenerating);
  const setSentenceWorksheet = useReadingStore((s) => s.setSentenceWorksheet);

  const [focuses, setFocuses] = useState<SentenceWorksheetFocus[]>(["vocabulary", "grammar", "pragmatics"]);
  const [language, setLanguage] = useState<SentenceWorksheetLanguage>(
    i18n.language?.startsWith("en") ? "en" : "zh",
  );

  const toggle = (f: SentenceWorksheetFocus, on: boolean) =>
    setFocuses((prev) =>
      SENTENCE_WORKSHEET_FOCUSES.filter((x) => (x === f ? on : prev.includes(x))),
    );

  /** Re-downloads a previously generated worksheet — no AI call, works on any device. */
  const downloadSaved = async () => {
    if (!savedWorksheet) return;
    try {
      await exportSentenceWorksheetDocx({
        sentence,
        docTitle: docTitle || sentence.slice(0, 60),
        language: savedWorksheet.language,
        focuses: savedWorksheet.focuses,
      });
      toast.success(t("reading.sentenceWorksheet.done"));
    } catch (error) {
      toast.error(parseError(error));
    }
  };

  const generate = async () => {
    if (!focuses.length) return;
    if (useReadingStore.getState().activeGenerations["sentence-worksheet"]) return;

    setGenerating("sentence-worksheet", true);
    const sessionId = useReadingStore.getState().id;
    const ac = getAbortController("sentence-worksheet");
    const stale = () => useReadingStore.getState().id !== sessionId || ac.signal.aborted;

    try {
      const provider = await createModelProvider(sentenceAnalysisModel);
      const build = async (focus: SentenceWorksheetFocus): Promise<SentenceWorksheetFocusData> => {
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
          const result = await generateText({
            model: provider,
            prompt: sentenceWorksheetPrompt({ focus, language, age: studentAge, sentence, context, analysis }),
            abortSignal: ac.signal,
          });
          const parsed = parseFocusWorksheet(result.text, focus);
          if (parsed) return parsed;
          if (ac.signal.aborted) break;
        }
        throw new Error(t("reading.sentenceWorksheet.failedFocus", { focus: t(`reading.sentenceWorksheet.focus.${focus}`) }));
      };

      const worksheets = await Promise.all(focuses.map(build));
      if (stale()) {
        toast.warning(t("reading.generationCancelled"));
        return;
      }
      // Persist to the store (history + DB via the analyzed_sentences JSONB) BEFORE
      // downloading, so the worksheet survives even if the browser download is
      // interrupted — and so it is re-downloadable after sign-out or on another device.
      setSentenceWorksheet(sentence, { language, createdAt: Date.now(), focuses: worksheets });
      await exportSentenceWorksheetDocx({
        sentence,
        docTitle: docTitle || sentence.slice(0, 60),
        language,
        focuses: worksheets,
      });
      toast.success(t("reading.sentenceWorksheet.done"));
    } catch (error) {
      if (stale()) {
        toast.warning(t("reading.generationCancelled"));
        return;
      }
      toast.error(parseError(error));
    } finally {
      if (useReadingStore.getState().id === sessionId) setGenerating("sentence-worksheet", false);
      removeAbortController("sentence-worksheet");
    }
  };

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" className="-ml-2" onClick={onBack} disabled={isGenerating}>
        <ArrowLeft className="h-4 w-4" />
        {t("reading.sentenceWorksheet.back")}
      </Button>

      <div>
        <h4 className="text-base font-semibold">{t("reading.sentenceWorksheet.title")}</h4>
        <p className="text-sm text-muted-foreground mt-1">{t("reading.sentenceWorksheet.description")}</p>
        <p className="mt-3 rounded-md border-l-4 border-primary bg-muted/50 p-3 text-sm font-semibold">
          {sentence}
        </p>
      </div>

      {savedWorksheet && savedWorksheet.focuses.length > 0 && (
        <div className="rounded-md border p-3 space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <FileCheck2 className="h-4 w-4 text-primary" />
            {t("reading.sentenceWorksheet.saved")}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("reading.sentenceWorksheet.savedOn", { date: formatDateTime(new Date(savedWorksheet.createdAt)) })}
            {" · "}
            {t(`reading.sentenceWorksheet.language.${savedWorksheet.language}`)}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {savedWorksheet.focuses.map((f) => (
              <span
                key={f.focus}
                className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium"
              >
                {t(`reading.sentenceWorksheet.focus.${f.focus}`)}
              </span>
            ))}
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={downloadSaved}
            disabled={isGenerating}
          >
            <Download className="h-4 w-4" />
            {t("reading.sentenceWorksheet.downloadAgain")}
          </Button>
        </div>
      )}

      <fieldset className="space-y-2" disabled={isGenerating}>
        <legend className="text-sm font-medium">{t("reading.sentenceWorksheet.focusLabel")}</legend>
        {SENTENCE_WORKSHEET_FOCUSES.map((f) => (
          <div key={f} className="flex items-start gap-3 rounded-md border p-3">
            <Checkbox
              id={`ws-focus-${f}`}
              checked={focuses.includes(f)}
              onCheckedChange={(v) => toggle(f, v === true)}
              className="mt-0.5"
            />
            <Label htmlFor={`ws-focus-${f}`} className="flex-1 cursor-pointer space-y-0.5">
              <span className="block font-medium">{t(`reading.sentenceWorksheet.focus.${f}`)}</span>
              <span className="block text-xs font-normal text-muted-foreground">
                {t(`reading.sentenceWorksheet.focusHint.${f}`)}
              </span>
            </Label>
          </div>
        ))}
      </fieldset>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("reading.sentenceWorksheet.languageLabel")}</p>
        <RadioGroup
          value={language}
          onValueChange={(v) => setLanguage(v as SentenceWorksheetLanguage)}
          className="grid-cols-1 sm:grid-cols-3"
          disabled={isGenerating}
        >
          {SENTENCE_WORKSHEET_LANGUAGES.map((l) => (
            <div key={l} className="flex items-center gap-2 rounded-md border p-2.5">
              <RadioGroupItem value={l} id={`ws-lang-${l}`} />
              <Label htmlFor={`ws-lang-${l}`} className="cursor-pointer font-normal">
                {t(`reading.sentenceWorksheet.language.${l}`)}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <p className="text-xs text-muted-foreground">{t("reading.sentenceWorksheet.twoFiles")}</p>

      <Button className="w-full" onClick={generate} disabled={isGenerating || !focuses.length}>
        {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {isGenerating ? t("reading.sentenceWorksheet.generating") : t("reading.sentenceWorksheet.generate")}
      </Button>
      {isGenerating && (
        <p className="text-center text-xs text-muted-foreground">{t("reading.sentenceWorksheet.wait")}</p>
      )}
    </div>
  );
}
