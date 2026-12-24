"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Circle,
  Download,
  LoaderCircle,
  Printer,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import PrewritingSetup from "@/components/LanguageCheck/Prewriting/PrewritingSetup";
import PrewritingSheet from "@/components/LanguageCheck/Prewriting/PrewritingSheet";
import { SegmentedTabs } from "@/components/LanguageCheck/shared";
import usePrewriting from "@/hooks/usePrewriting";
import { usePrintLightTheme } from "@/hooks/usePrintLightTheme";
import { cancelPrewritingRun, usePrewritingStore, type PrewritingRun } from "@/store/prewriting";
import { parseError } from "@/utils/error";
import {
  PREWRITING_MODEL_TOPICS,
  PREWRITING_SECTIONS,
  PREWRITING_SUPPORT_LEVELS,
  defaultSettingsFor,
  taskChanged,
  type PrewritingSection,
  type PrewritingSettings,
} from "@/utils/prewriting";
import { exportPrewritingDocx } from "@/utils/prewritingExport";

const LIBRARY_URL = "/writing-assessment?tab=topics";

function Progress({ run, onCancel }: { run: PrewritingRun; onCancel: () => void }) {
  const { t } = useTranslation();
  const steps = [
    { key: "analysis", done: run.analysed, active: !run.analysed },
    ...PREWRITING_SECTIONS.map((s) => {
      const done = run.finished.includes(s);
      return { key: s, done, active: run.analysed && !done };
    }),
  ];
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-lg border bg-card p-6" role="status">
      <div>
        <p className="font-semibold">{t("languageCheck.prewriting.generating")}</p>
        <p className="text-sm text-muted-foreground">{t("languageCheck.prewriting.generatingHint")}</p>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            {s.done ? (
              <Check className="h-4 w-4 text-green-600 dark:text-green-400" />
            ) : s.active ? (
              <LoaderCircle className="h-4 w-4 animate-spin text-primary" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground/40" />
            )}
            {t(`languageCheck.prewriting.sections.${s.key}`)}
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" className="self-start" onClick={onCancel}>
        {t("languageCheck.cancel")}
      </Button>
    </div>
  );
}

function Notice({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 print:hidden">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">{text}</span>
      {children}
    </div>
  );
}

/** Staff page: generate, preview, print and export a topic's pre-writing worksheet. */
export default function PrewritingContainer() {
  const { t } = useTranslation();
  const router = useRouter();
  const topicId = useSearchParams().get("topic");
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const isStaff = ["teacher", "admin", "super-admin"].includes(session?.user?.role ?? "");
  const { load, save, generateAll, regenerateSection } = usePrewriting();
  const entry = usePrewritingStore((s) => (topicId ? s.entries[topicId] : undefined));
  const run = usePrewritingStore((s) => (topicId ? s.runs[topicId] : undefined));

  const [version, setVersion] = useState<"student" | "teacher">("student");
  /** null = as chosen when the worksheet was generated. */
  const [chineseOverride, setChineseOverride] = useState<boolean | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [schoolName, setSchoolName] = useState<string>();
  const startedFor = useRef<string | null>(null);
  usePrintLightTheme();

  useEffect(() => {
    if (!userId) return;
    if (!isStaff || !topicId) {
      router.replace("/writing-assessment");
      return;
    }
    const key = `${userId}/${topicId}`;
    if (startedFor.current === key) return;
    startedFor.current = key;
    load(topicId).catch((error) => {
      toast.error(parseError(error));
      router.replace(LIBRARY_URL);
    });
    fetch("/api/subscription/school/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { schoolName?: unknown } | null) => {
        if (typeof b?.schoolName === "string" && b.schoolName) setSchoolName(b.schoolName);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, isStaff, topicId]);

  if (!topicId || !entry) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <LoaderCircle className="h-7 w-7 animate-spin text-primary" />
      </div>
    );
  }

  const { topic, worksheet, unsaved } = entry;
  const chinese = chineseOverride ?? worksheet?.settings.chinese ?? false;
  const generatingAll = !!run && !run.section;

  function start(settings: PrewritingSettings) {
    setSetupOpen(false);
    setChineseOverride(null);
    void generateAll(topicId!, settings);
  }

  async function download(which: "student" | "teacher") {
    if (!worksheet || exporting) return;
    setExporting(true);
    try {
      await exportPrewritingDocx({ worksheet, version: which, chinese, schoolName });
    } catch (error) {
      toast.error(parseError(error));
    } finally {
      setExporting(false);
    }
  }

  async function retrySave() {
    setSaving(true);
    await save(topicId!);
    setSaving(false);
  }

  function sectionActions(section: PrewritingSection) {
    if (!worksheet) return null;
    const { settings } = worksheet;
    const redo = (next: PrewritingSettings) => void regenerateSection(topicId!, section, next);
    const trigger = (menu: boolean) => (
      <Button
        variant="ghost"
        size="sm"
        className="text-slate-700 hover:bg-white/70 hover:text-slate-900"
        disabled={!!run}
        onClick={menu ? undefined : () => redo(settings)}
      >
        {run?.section === section ? (
          <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="mr-1.5 h-4 w-4" />
        )}
        {t("languageCheck.prewriting.redo")}
        {menu && <ChevronDown className="ml-1 h-3.5 w-3.5" />}
      </Button>
    );
    if (section === "pat") return trigger(false);
    const choices =
      section === "structure"
        ? PREWRITING_MODEL_TOPICS.map((modelTopic) => ({
            key: modelTopic,
            label: t(`languageCheck.prewriting.modelTopics.${modelTopic}`),
            current: settings.modelTopic === modelTopic,
            next: { ...settings, modelTopic },
          }))
        : PREWRITING_SUPPORT_LEVELS.map((level) => ({
            key: level,
            label: t(`languageCheck.prewriting.levels.${level}`),
            current: settings.support[section] === level,
            next: { ...settings, support: { ...settings.support, [section]: level } },
          }));
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger(true)}</DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            {t(`languageCheck.prewriting.${section === "structure" ? "modelTopic" : "support"}`)}
          </DropdownMenuLabel>
          {choices.map((c) => (
            <DropdownMenuItem key={c.key} onClick={() => redo(c.next)}>
              <Check className={c.current ? "mr-2 h-4 w-4" : "mr-2 h-4 w-4 opacity-0"} />
              {c.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-10 print:gap-0 print:pb-0">
      <div className="flex flex-col gap-2 print:hidden">
        <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={() => router.push(LIBRARY_URL)}>
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          {t("languageCheck.prewriting.back")}
        </Button>
        <h1 className="text-2xl font-bold">{t("languageCheck.prewriting.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {topic.title}
          {topic.className && ` · ${topic.className}`}
        </p>
      </div>

      {generatingAll ? (
        <Progress run={run} onCancel={() => cancelPrewritingRun(topicId)} />
      ) : !worksheet ? (
        <div className="mx-auto w-full max-w-xl rounded-lg border bg-card p-6">
          <p className="mb-5 text-sm text-muted-foreground">{t("languageCheck.prewriting.intro")}</p>
          <PrewritingSetup
            key={topicId}
            initial={defaultSettingsFor(topic)}
            submitLabel={t("languageCheck.prewriting.generate")}
            onSubmit={start}
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
            <SegmentedTabs
              value={version}
              onChange={setVersion}
              options={[
                { value: "student", label: t("languageCheck.prewriting.student") },
                { value: "teacher", label: t("languageCheck.prewriting.teacher") },
              ]}
              ariaLabel={t("languageCheck.prewriting.version")}
            />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={chinese} onCheckedChange={setChineseOverride} />
              {t("languageCheck.prewriting.chinese")}
            </label>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" disabled={!!run} onClick={() => setSetupOpen(true)}>
                <RefreshCw className="mr-1.5 h-4 w-4" />
                {t("languageCheck.prewriting.regenerate")}
              </Button>
              <Button variant="outline" size="sm" disabled={!!run} onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" />
                {t("languageCheck.prewriting.print")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" disabled={!!run || exporting}>
                    {exporting ? (
                      <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="mr-1.5 h-4 w-4" />
                    )}
                    {t("languageCheck.prewriting.word")}
                    <ChevronDown className="ml-1 h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => void download("student")}>
                    {t("languageCheck.prewriting.student")}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void download("teacher")}>
                    {t("languageCheck.prewriting.teacher")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {unsaved && (
            <Notice text={t(`languageCheck.prewriting.unsaved.${unsaved}`)}>
              {unsaved === "conflict" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving || !!run}
                  onClick={() => void load(topicId, true).catch((e) => toast.error(parseError(e)))}
                >
                  {t("languageCheck.prewriting.unsaved.loadTheirs")}
                </Button>
              )}
              <Button size="sm" variant="outline" disabled={saving || !!run} onClick={() => void retrySave()}>
                {t(`languageCheck.prewriting.unsaved.${unsaved === "conflict" ? "keepMine" : "retry"}`)}
              </Button>
            </Notice>
          )}
          {taskChanged(worksheet.task, topic) && <Notice text={t("languageCheck.prewriting.taskChanged")} />}

          <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
            <PrewritingSheet
              worksheet={worksheet}
              teacher={version === "teacher"}
              chinese={chinese}
              schoolName={schoolName}
              busySection={run?.section}
              renderActions={sectionActions}
              renderMissing={(section) => (
                <div className="flex flex-col items-center gap-3 border border-dashed border-slate-300 px-4 py-8 text-center">
                  <p>{t("languageCheck.prewriting.missing")}</p>
                  <Button
                    size="sm"
                    disabled={!!run}
                    onClick={() => void regenerateSection(topicId, section, worksheet.settings)}
                  >
                    <Sparkles className="mr-1.5 h-4 w-4" />
                    {t("languageCheck.prewriting.generateSection")}
                  </Button>
                </div>
              )}
            />
          </div>

          <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{t("languageCheck.prewriting.regenerate")}</DialogTitle>
                <DialogDescription>{t("languageCheck.prewriting.regenerateDesc")}</DialogDescription>
              </DialogHeader>
              <PrewritingSetup
                initial={{ ...worksheet.settings, chinese }}
                submitLabel={t("languageCheck.prewriting.regenerate")}
                onSubmit={start}
              />
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
