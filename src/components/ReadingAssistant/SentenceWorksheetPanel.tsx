"use client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Loader2, ArrowLeft } from "lucide-react";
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
import {
  SENTENCE_WORKSHEET_FOCUSES,
  SENTENCE_WORKSHEET_LANGUAGES,
  parseFocusWorksheet,
  type FocusWorksheet,
  type SentenceWorksheetFocus,
  type SentenceWorksheetLanguage,
} from "@/utils/sentenceWorksheet";
import { exportSentenceWorksheetDocx } from "@/utils/sentenceWorksheetExport";

interface Props {
  sentence: string;
  analysis: string;
  context: string;
  onBack: () => void;
}

const MAX_ATTEMPTS = 2;

export default function SentenceWorksheetPanel({ sentence, analysis, context, onBack }: Props) {
  const { t, i18n } = useTranslation();
  const { createModelProvider } = useModelProvider();
  const sentenceAnalysisModel = useSettingStore((s) => s.sentenceAnalysisModel);
  const studentAge = useReadingStore((s) => s.studentAge);
  const docTitle = useReadingStore((s) => s.docTitle);
  const isGenerating = useReadingStore((s) => !!s.activeGenerations["sentence-worksheet"]);
  const setGenerating = useReadingStore((s) => s.setGenerating);

  const [focuses, setFocuses] = useState<SentenceWorksheetFocus[]>(["vocabulary", "grammar", "pragmatics"]);
  const [language, setLanguage] = useState<SentenceWorksheetLanguage>(
    i18n.language?.startsWith("en") ? "en" : "zh",
  );

  const toggle = (f: SentenceWorksheetFocus, on: boolean) =>
    setFocuses((prev) =>
      SENTENCE_WORKSHEET_FOCUSES.filter((x) => (x === f ? on : prev.includes(x))),
    );

  const generate = async () => {
    if (!focuses.length) return;
    if (useReadingStore.getState().activeGenerations["sentence-worksheet"]) return;

    setGenerating("sentence-worksheet", true);
    const sessionId = useReadingStore.getState().id;
    const ac = getAbortController("sentence-worksheet");
    const stale = () => useReadingStore.getState().id !== sessionId || ac.signal.aborted;

    try {
      const provider = await createModelProvider(sentenceAnalysisModel);
      const build = async (focus: SentenceWorksheetFocus): Promise<FocusWorksheet> => {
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
