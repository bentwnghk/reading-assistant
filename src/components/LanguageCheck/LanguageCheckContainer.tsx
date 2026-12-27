"use client";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Check,
  Download,
  GraduationCap,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  ScanText,
  SpellCheck,
  Square,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/utils/style";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import LanguageCheckHome from "@/components/LanguageCheck/LanguageCheckHome";
import LearnSetupDialog from "@/components/LanguageCheck/Learn/LearnSetupDialog";
import ExportDialog from "@/components/LanguageCheck/ExportDialog";
import PageStaging, { type StagedPage } from "@/components/LanguageCheck/PageStaging";
import ReviewStage from "@/components/LanguageCheck/ReviewStage";
import ResultsView from "@/components/LanguageCheck/ResultsView";
import AssessmentPanel from "@/components/LanguageCheck/AssessmentPanel";
import EnhancedEssayPanel from "@/components/LanguageCheck/EnhancedEssayPanel";
import ScanViewer from "@/components/LanguageCheck/ScanViewer";
import TopicPicker from "@/components/LanguageCheck/TopicPicker";
import EssayTaskCard from "@/components/LanguageCheck/EssayTaskCard";
import StudentCombobox from "@/components/LanguageCheck/StudentCombobox";
import { ClassCombobox } from "@/components/Internal/ClassCombobox";
import {
  ExplanationLanguageToggle,
  SegmentedTabs,
} from "@/components/LanguageCheck/shared";
import useLanguageCheck from "@/hooks/useLanguageCheck";
import {
  abortLanguageCheck,
  useLanguageCheckStore,
} from "@/store/languageCheck";
import { useSettingStore } from "@/store/setting";
import {
  LANGUAGE_CHECK_MAX_IMAGE_CHARS,
  LANGUAGE_CHECK_MAX_PAGES,
  LANGUAGE_CHECK_RETENTION_DAYS,
  LANGUAGE_CHECK_STAGING_MAX_SIDE,
  isExpressionCategory,
} from "@/constants/languageCheck";
import { downscaleImage, readFileAsDataURL } from "@/utils/image";
import { processPdfFile } from "@/utils/parser/pdfParser";
import { parseError } from "@/utils/error";

type View = "auto" | "review" | "results";

/**
 * Sentinel value of the staff student picker for "my own essay". Unlike the
 * filter bars (where null means "mine"), the upload picker must know the
 * difference between "deliberately mine" and "never picked" — a forgotten
 * pick must not silently file a student's essay under the teacher's account
 * (see `needsStudentPick` below).
 */
const ESSAY_FOR_SELF = "__self__";

/**
 * Downscale a page; retry smaller if it is still above the server cap. The
 * first rung keeps JPEG quality high: compression artefacts blur thin pen
 * strokes, and a model that cannot read a letter "reads" the word it expects.
 */
async function preparePage(dataUrl: string): Promise<string> {
  let out = await downscaleImage(dataUrl, 2000, 0.92);
  if (out.length > LANGUAGE_CHECK_MAX_IMAGE_CHARS) {
    out = await downscaleImage(dataUrl, 2000, 0.8);
  }
  if (out.length > LANGUAGE_CHECK_MAX_IMAGE_CHARS) {
    out = await downscaleImage(dataUrl, 1400, 0.7);
  }
  if (out.length > LANGUAGE_CHECK_MAX_IMAGE_CHARS) {
    throw new Error("Image is too large");
  }
  return out;
}

export default function LanguageCheckContainer() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { transcribe } = useLanguageCheck();
  const active = useLanguageCheckStore((s) => s.active);
  const activeLoading = useLanguageCheckStore((s) => s.activeLoading);
  const loadList = useLanguageCheckStore((s) => s.loadList);
  const open = useLanguageCheckStore((s) => s.open);
  const create = useLanguageCheckStore((s) => s.create);
  const selectedTopicId = useLanguageCheckStore((s) => s.selectedTopicId);
  const topics = useLanguageCheckStore((s) => s.topics);
  const [preparing, setPreparing] = useState(false);
  const [staged, setStaged] = useState<StagedPage[]>([]);
  // Cross-class confirmation (see handleStart): when set, a class-targeted
  // topic is about to be paired with a student outside that class and the
  // upload is paused until the teacher confirms. Component-local — it only
  // matters while staging here (same as the pickers above).
  const [mismatchConfirm, setMismatchConfirm] = useState<{
    studentName: string;
    className: string;
  } | null>(null);

  // Teacher upload: which learner this scan is for. null = NOT PICKED YET
  // (upload is blocked); ESSAY_FOR_SELF = explicitly "my own essay".
  // Component-local is fine — it only matters while staging pages here.
  // Class + student dropdowns, laid out like the Teacher Dashboard filters:
  // class narrows the student options (and resets the pick). Class value is
  // "__mine__" (My Classes), a class id, or null (All Classes).
  const role = session?.user?.role;
  const isStaff = role === "teacher" || role === "admin" || role === "super-admin";
  const myId = session?.user?.id;
  const [forClassId, setForClassId] = useState<string | null>(null);
  const [forStudentId, setForStudentId] = useState<string | null>(null);
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [students, setStudents] = useState<LanguageCheckStaffUser[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  // Sticky, scope-wide "does this staff member have ANY students at all" —
  // deliberately NOT the class-narrowed options. A narrowed list can come
  // back empty for reasons that have nothing to do with scope (an empty
  // class, or members whose school drifted outside the caller's scope), and
  // gating the pick on it would silently re-open the "Myself" default the
  // explicit pick exists to prevent. Once ANY response shows a student, the
  // pick stays required for the lifetime of the upload view; it clears only
  // if the scope offers nobody (failed fetch, truly empty scope), so
  // uploads never hard-block.
  const [hasScopeStudents, setHasScopeStudents] = useState(false);

  // Classes the caller teaches — drives the "My Classes" option, which is
  // also the DEFAULT: admins/super-admins otherwise land on every class in
  // scope instead of their own. Same derivation as the Teacher Dashboard.
  const myClasses = classes.filter((c) => !!c.teacherId && c.teacherId === myId);

  useEffect(() => {
    loadList().catch((e) => toast.error(parseError(e)));
  }, [loadList]);

  // Class options — same source as the Teacher Dashboard / staff filter bars.
  useEffect(() => {
    if (!isStaff) return;
    void (async () => {
      try {
        const res = await fetch("/api/classes");
        if (!res.ok) return;
        const list = (await res.json()) as ClassInfo[];
        setClasses(list);
        // Adopt "My Classes" as the default once options arrive, but only
        // while nothing has been picked ("All Classes" can only be chosen
        // after this runs, so a deliberate pick is never overridden).
        if (list.some((c) => c.teacherId && c.teacherId === myId)) {
          setForClassId((prev) => (prev === null ? "__mine__" : prev));
        }
      } catch {
        // Non-fatal: the student picker still works without the class filter.
      }
    })();
  }, [isStaff, myId]);

  // Every student the teacher may scan for (not just those with essays yet —
  // the whole point is uploading a first essay for them), narrowed by the
  // class selection ("My Classes" = the caller's own classes).
  useEffect(() => {
    if (!isStaff) return;
    const ac = new AbortController();
    let superseded = false;
    setStudentsLoading(true);
    void (async () => {
      try {
        const qs = new URLSearchParams({ all: "1" });
        if (forClassId === "__mine__") qs.set("mine", "1");
        else if (forClassId) qs.set("classId", forClassId);
        const res = await fetch(
          `/api/writing-assessment/staff/students?${qs.toString()}`,
          { signal: ac.signal },
        );
        if (!res.ok) return;
        const body = (await res.json()) as { users: LanguageCheckStaffUser[] };
        if (!superseded) {
          setStudents(body.users);
          setHasScopeStudents((prev) => prev || body.users.length > 0);
        }
      } catch {
        // Aborted or offline — keep the previous options.
      } finally {
        // A request aborted because the class changed must not clear the
        // spinner of the request that replaced it.
        if (!superseded) setStudentsLoading(false);
      }
    })();
    return () => {
      superseded = true;
      ac.abort();
    };
  }, [isStaff, forClassId]);

  // Scope-wide existence check (fire once): does this staff member have any
  // students at all? Deterministic seed for `hasScopeStudents` — independent
  // of which class the (possibly later-adopted) default filter narrows to.
  useEffect(() => {
    if (!isStaff) return;
    const ac = new AbortController();
    void (async () => {
      try {
        const res = await fetch("/api/writing-assessment/staff/students?all=1", {
          signal: ac.signal,
        });
        if (!res.ok) return;
        const body = (await res.json()) as { users: LanguageCheckStaffUser[] };
        if (body.users.length > 0) setHasScopeStudents(true);
      } catch {
        // Offline — the sticky flag still fills in from any later response.
      }
    })();
    return () => ac.abort();
    // Fire once per sign-in identity; `isStaff` flips are the only re-runs.
  }, [isStaff]);

  const forStudent = students.find((s) => s.id === forStudentId) ?? null;

  // A topic with a class target implies which class the scan is for: adopt
  // it in the "Check an essay for" dropdown so the student picker is already
  // scoped to that class. Both selection paths funnel here — the Topic
  // Picker above the drop zone and the Topic Library's "Use for upload".
  function handleTopicSelected(topic: LanguageCheckTopicSummary) {
    if (!isStaff || !topic.classId) return;
    // Same rule as changing the class dropdown by hand: a student picked
    // under another class may not belong to the topic's class.
    if (forClassId !== topic.classId) setForStudentId(null);
    setForClassId(topic.classId);
  }

  // Rosters fetched for the topic-class mismatch confirmation (see
  // handleStart), cached per class for the lifetime of the upload view. The
  // PROMISE is cached so concurrent/repeated starts share one request; a
  // failed lookup resolves null and the confirmation is simply skipped
  // (fail-open).
  const classMembersRef = useRef(new Map<string, Promise<Set<string> | null>>());
  function classMemberIds(classId: string): Promise<Set<string> | null> {
    let p = classMembersRef.current.get(classId);
    if (!p) {
      p = (async () => {
        try {
          const res = await fetch(`/api/classes/${classId}/members`);
          if (!res.ok) return null;
          const members = (await res.json()) as ClassMember[];
          return new Set(members.map((m) => m.studentId));
        } catch {
          return null;
        }
      })();
      classMembersRef.current.set(classId, p);
    }
    return p;
  }

  // Staff must state WHO the essay is for before anything can be staged or
  // transcribed: teachers (and admins) are overwhelmingly scanning for a
  // STUDENT, so a silent "Myself" default files the essay under the wrong
  // account and the student never sees it. The blocker lifts only when the
  // SCOPE has shown nobody at all (failed fetch, genuinely empty scope) —
  // never merely because the selected class narrowed to an empty list — so
  // switching classes can't silently re-enable the "Myself" default.
  const needsStudentPick =
    isStaff && forStudentId === null && hasScopeStudents;

  // Pages are staged (and optionally cropped) before anything is uploaded, so
  // a multi-page essay can be built from several camera shots. Ephemeral UI
  // state: nothing is persisted or sent until the user starts the transcription.
  async function handleFiles(files: File[]) {
    if (!selectedTopicId) {
      toast.error(t("languageCheck.topics.picker.required"));
      return;
    }
    const room = LANGUAGE_CHECK_MAX_PAGES - staged.length;
    if (room <= 0) {
      toast.error(t("languageCheck.upload.tooManyPages", { max: LANGUAGE_CHECK_MAX_PAGES }));
      return;
    }
    setPreparing(true);
    try {
      const added: StagedPage[] = [];
      let overflow = false;
      for (const file of files) {
        const isPdf =
          file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        const sources = isPdf
          ? await processPdfFile(file)
          : [await readFileAsDataURL(file)];
        for (const source of sources) {
          if (added.length >= room) {
            overflow = true;
            break;
          }
          // Re-encoding through a canvas also bakes in the EXIF orientation of phone photos.
          const original = await downscaleImage(
            source,
            LANGUAGE_CHECK_STAGING_MAX_SIDE,
            0.92,
          );
          added.push({ id: crypto.randomUUID(), original, src: original });
        }
        if (overflow) break;
      }
      if (added.length === 0) {
        toast.error(t("languageCheck.upload.unsupported"));
        return;
      }
      if (overflow) {
        toast.warning(t("languageCheck.upload.tooManyPages", { max: LANGUAGE_CHECK_MAX_PAGES }));
      }
      setStaged((prev) => [...prev, ...added]);
    } catch (error) {
      console.error("Grammar check upload failed:", error);
      toast.error(parseError(error));
    } finally {
      setPreparing(false);
    }
  }

  async function handleStart() {
    if (staged.length === 0) return;
    if (!selectedTopicId) {
      toast.error(t("languageCheck.topics.picker.required"));
      return;
    }
    // Defense in depth: the tray's start button can already be on screen
    // while the student list is still loading and the pick becomes required.
    if (needsStudentPick) {
      toast.error(t("languageCheck.upload.pickStudentRequired"));
      return;
    }
    const studentId =
      forStudentId && forStudentId !== ESSAY_FOR_SELF ? forStudentId : undefined;
    // Cross-class guard: a class-targeted topic implies who the scan is
    // for, and the picker auto-scopes to it — but a manual class-dropdown
    // override can still pair the topic with a student from another class.
    // That gets paused behind a confirmation rather than blocked outright:
    // reusing a strong task across classes is legitimate. When the class
    // filter still matches the topic's class, the listed students were
    // fetched FOR it, so no check is needed; if membership can't be
    // verified, upload without asking.
    const topic = topics.find((x) => x.id === selectedTopicId);
    if (
      topic?.classId &&
      studentId &&
      forStudent &&
      forClassId !== topic.classId
    ) {
      const members = await classMemberIds(topic.classId);
      if (members && !members.has(studentId)) {
        // The upload must not begin until the teacher confirms.
        setMismatchConfirm({
          studentName: forStudent.name,
          className: topic.className ?? "",
        });
        return;
      }
    }
    await beginUpload(studentId, selectedTopicId);
  }

  /** The actual upload: prepare the staged pages, create the essay, then
   *  stream OCR. Runs only once the cross-class confirmation (if any) has
   *  been accepted — or when no confirmation was needed. */
  async function beginUpload(studentId: string | undefined, topicId: string) {
    setPreparing(true);
    try {
      const pages: string[] = [];
      for (const page of staged) pages.push(await preparePage(page.src));
      const essay = await create(
        pages,
        useSettingStore.getState().ocrModel,
        topicId,
        studentId,
      );
      setStaged([]);
      // Back to UNPICKED: the next upload must state its target again, so it
      // can never be silently filed under the previous student — or under
      // "Myself".
      setForStudentId(null);
      // Fire and forget: progress/state live in the store, so it survives navigation.
      void transcribe(essay.id);
    } catch (error) {
      console.error("Grammar check upload failed:", error);
      toast.error(parseError(error));
    } finally {
      setPreparing(false);
    }
  }

  async function handleOpen(id: string) {
    try {
      await open(id);
    } catch (error) {
      toast.error(parseError(error));
    }
  }

  if (activeLoading && !active) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!active) {
    // Staff picker shown inside the upload card (above the drop prompt AND
    // the staging tray, so the attribution stays visible while cropping):
    // class dropdown first, then the student dropdown it narrows — the same
    // pair the Teacher Dashboard uses.
    const studentPicker = isStaff ? (
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <UserCog className="h-4 w-4" />
          {t("languageCheck.upload.checkFor")}
        </span>
        <div className="w-full sm:w-56">
          <ClassCombobox
            classes={classes}
            value={forClassId}
            onChange={(classId) => {
              // A student picked under another class may not belong to this one.
              setForClassId(classId);
              setForStudentId(null);
            }}
            allowAll
            allowMine={myClasses.length > 0}
          />
        </div>
        <div className="w-full sm:w-56">
          <StudentCombobox
            users={students}
            value={forStudentId}
            onChange={setForStudentId}
            allowMine
            // "Myself" is an explicit opt-in pinned BELOW the students, and
            // nothing is pre-selected — a teacher who forgets the picker is
            // stopped, not defaulted into the wrong account.
            mineValue={ESSAY_FOR_SELF}
            minePosition="bottom"
            mineLabel={t("languageCheck.upload.forMyself")}
            placeholder={t("languageCheck.upload.studentPlaceholder")}
            emptyLabel={t("languageCheck.staff.noStudents")}
            searchPlaceholder={t("languageCheck.staff.searchStudents")}
            loading={studentsLoading}
            loadingLabel={t("languageCheck.staff.loadingStudents")}
          />
        </div>
        {forStudentId === ESSAY_FOR_SELF ? (
          <p className="w-full text-xs text-muted-foreground sm:w-auto sm:flex-1">
            {t("languageCheck.upload.forSelfHint")}
          </p>
        ) : (
          forStudent && (
            <p className="w-full text-xs text-muted-foreground sm:w-auto sm:flex-1">
              {t("languageCheck.upload.forStudentHint", { name: forStudent.name })}
            </p>
          )
        )}
      </div>
    ) : undefined;

    return (
      <>
        <LanguageCheckHome
          onTopicUsed={handleTopicSelected}
          essayListProps={{
            preparing,
            onFiles: handleFiles,
            onOpen: handleOpen,
            studentPicker,
            topicPicker: <TopicPicker onSelect={handleTopicSelected} />,
            uploadDisabled: !selectedTopicId || needsStudentPick,
            uploadDisabledMessage: !selectedTopicId
              ? t("languageCheck.topics.picker.required")
              : t("languageCheck.upload.pickStudentRequired"),
            forStudentName: forStudent?.name ?? null,
            staging:
              staged.length > 0 ? (
                <PageStaging
                  pages={staged}
                  max={LANGUAGE_CHECK_MAX_PAGES}
                  busy={preparing}
                  onPagesChange={setStaged}
                  onFiles={handleFiles}
                  onStart={handleStart}
                />
              ) : undefined,
          }}
        />
        {/* Cross-class confirmation: a class-targeted topic paired (via a
            manual class-dropdown override) with a student outside that
            class. The upload waits here; cancelling returns to the staged
            tray so the class/student pick can be corrected. */}
        <Dialog
          open={!!mismatchConfirm}
          onOpenChange={(o) => !o && setMismatchConfirm(null)}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {t("languageCheck.upload.topicClassMismatchTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("languageCheck.upload.topicClassMismatch", {
                  name: mismatchConfirm?.studentName,
                  className: mismatchConfirm?.className,
                })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setMismatchConfirm(null)}>
                {t("languageCheck.cancel")}
              </Button>
              <Button
                onClick={() => {
                  if (!selectedTopicId) return;
                  const studentId =
                    forStudentId && forStudentId !== ESSAY_FOR_SELF
                      ? forStudentId
                      : undefined;
                  setMismatchConfirm(null);
                  void beginUpload(studentId, selectedTopicId);
                }}
              >
                {t("languageCheck.upload.uploadAnyway")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // key: reset the local view state when a different essay is opened.
  return <Workspace key={active.id} essay={active} />;
}

function Workspace({ essay }: { essay: LanguageCheckEssay }) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { runCheck } = useLanguageCheck();
  const close = useLanguageCheckStore((s) => s.close);
  const save = useLanguageCheckStore((s) => s.save);
  const language = useLanguageCheckStore((s) => s.explanationLanguage);
  const setLanguage = useLanguageCheckStore((s) => s.setExplanationLanguage);
  const generating = useLanguageCheckStore((s) => s.activeGenerations);
  const generatingId = useLanguageCheckStore((s) => s.generatingEssayId);
  const [view, setView] = useState<View>("auto");
  const [scanOpen, setScanOpen] = useState(false);
  const [resultsTab, setResultsTab] = useState<"assessment" | "corrections" | "enhanced">(
    "assessment",
  );
  const [exportOpen, setExportOpen] = useState(false);
  const [learnOpen, setLearnOpen] = useState(false);
  const [title, setTitle] = useState(essay.title);

  const busyHere = generatingId === essay.id;
  const checkRunning = busyHere && !!generating["language-check"];
  const ocrRunning = busyHere && !!generating["ocr"];

  // Teacher-uploaded essay: the viewer is the uploader, not the owner. They
  // can still review/re-check/export, but learning sessions are personal —
  // they are built from and recorded against the owner (the student).
  const ownedByViewer = !essay.ownerId || essay.ownerId === session?.user?.id;

  // Students cannot re-assess an assessed essay (server-enforced too);
  // staff keep the re-assess action for their own and uploaded essays.
  const role = session?.user?.role;
  const isStaff = role === "teacher" || role === "admin" || role === "super-admin";

  // Past the retention window the essay becomes a read-only archive: the
  // scans are purged server-side, so scan/edit/recheck are disabled while
  // the transcript and corrections stay viewable.
  const expired =
    Date.now() - essay.createdAt >=
    LANGUAGE_CHECK_RETENTION_DAYS * 86_400_000;
  const expiredTitle = expired
    ? t("languageCheck.results.expiredDisabled")
    : undefined;

  // Results are shown once a check exists, unless the user chose to edit.
  const effective: Exclude<View, "auto"> =
    view !== "auto" ? view : essay.status === "checked" ? "results" : "review";

  // A title derived by OCR arrives after mount; adopt it unless being edited.
  useEffect(() => {
    setTitle(essay.title);
  }, [essay.title]);

  async function commitTitle() {
    const next = title.trim();
    if (next === essay.title) return;
    try {
      await save(essay.id, { title: next });
    } catch (error) {
      setTitle(essay.title);
      toast.error(parseError(error));
    }
  }

  async function handleRecheck() {
    if (await runCheck(essay.id)) {
      setResultsTab("assessment");
      setView("results");
    }
  }

  function handleExport() {
    setExportOpen(true);
  }

  const hasResults = essay.status === "checked" && essay.checkedText.length > 0;

  const steps: {
    id: "review" | "results";
    label: string;
    done: boolean;
    disabled: boolean;
    title?: string;
  }[] = [
    {
      id: "review",
      label: t("languageCheck.page.steps.review"),
      done: hasResults,
      disabled: expired,
      title: expiredTitle,
    },
    {
      id: "results",
      label: t("languageCheck.page.steps.results"),
      done: false,
      disabled: !hasResults,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={close}
          title={t("languageCheck.back")}
        >
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          {t("languageCheck.back")}
        </Button>
        <div className="flex min-w-[12rem] flex-1 items-center gap-2">
          <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            placeholder={t("languageCheck.list.untitled")}
            aria-label={t("languageCheck.rename")}
            className="h-9 border-transparent bg-transparent text-base font-semibold shadow-none hover:border-input focus-visible:border-input"
          />
        </div>
        {!ownedByViewer && (
          <span
            className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
            title={t("languageCheck.upload.forStudentHint", {
              name: essay.ownerName,
            })}
          >
            {t("languageCheck.list.for", { name: essay.ownerName })}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ol
          className="flex items-center gap-1.5 text-sm"
          aria-label={t("languageCheck.page.steps.label")}
        >
          <li className="flex items-center gap-1.5 text-muted-foreground">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-green-600 text-white">
              <Check className="h-3 w-3" />
            </span>
            {t("languageCheck.page.steps.scan")}
          </li>
          {steps.map((step, i) => {
            const current = effective === step.id;
            return (
              <li key={step.id} className="flex items-center gap-1.5">
                <span className="h-px w-4 bg-border" aria-hidden />
                <button
                  type="button"
                  disabled={step.disabled || current}
                  title={step.title}
                  aria-current={current ? "step" : undefined}
                  onClick={() => setView(step.id)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-2 py-0.5 transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    current
                      ? "bg-primary/10 font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full text-xs tabular-nums",
                      current
                        ? "bg-primary text-primary-foreground"
                        : step.done
                          ? "bg-green-600 text-white"
                          : "border",
                    )}
                  >
                    {step.done && !current ? <Check className="h-3 w-3" /> : i + 2}
                  </span>
                  {step.label}
                </button>
              </li>
            );
          })}
        </ol>

        {effective === "results" && (
          <div className="flex flex-wrap items-center gap-2">
            <ExplanationLanguageToggle language={language} onChange={setLanguage} />
            {checkRunning && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => abortLanguageCheck("language-check")}
              >
                <Square className="mr-1.5 h-3.5 w-3.5" />
                {t("languageCheck.stop")}
              </Button>
            )}
            {ownedByViewer && (
              <Button
                size="sm"
                className="transition-shadow duration-300 shadow-[0_0_10px_2px_rgba(56,189,248,0.5)] dark:shadow-[0_0_10px_2px_rgba(125,211,252,0.6)] hover:shadow-[0_0_14px_4px_rgba(56,189,248,0.6)] dark:hover:shadow-[0_0_14px_4px_rgba(125,211,252,0.7)]"
                disabled={essay.corrections.length === 0}
                title={
                  essay.corrections.length === 0
                    ? t("languageCheck.learn.noMistakes")
                    : undefined
                }
                onClick={() => setLearnOpen(true)}
              >
                <GraduationCap className="mr-1.5 h-4 w-4" />
                {t("languageCheck.learn.button")}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={!hasResults}
              onClick={handleExport}
            >
              <Download className="mr-1.5 h-4 w-4" />
              {t("languageCheck.results.export")}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={t("languageCheck.page.more")}
                  title={t("languageCheck.page.more")}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  disabled={expired}
                  title={expiredTitle}
                  onSelect={() => setScanOpen(true)}
                >
                  <ScanText className="mr-2 h-4 w-4" />
                  {t("languageCheck.results.viewScan")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={ocrRunning || checkRunning || expired}
                  title={expiredTitle}
                  onSelect={() => void handleRecheck()}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  {t("languageCheck.results.recheck")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {effective === "results" && hasResults ? (
        <>
          {expired && (
            <p className="rounded-xl border border-dashed border-amber-500/50 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
              {t("languageCheck.results.expiredNotice", {
                days: LANGUAGE_CHECK_RETENTION_DAYS,
              })}
            </p>
          )}
          <EssayTaskCard essay={essay} />
          <SegmentedTabs
            value={resultsTab}
            onChange={setResultsTab}
            ariaLabel={t("languageCheck.results.tabsLabel")}
            className="w-fit"
            options={[
              { value: "assessment", label: t("languageCheck.results.tabAssessment") },
              { value: "corrections", label: t("languageCheck.results.tabCorrections") },
              { value: "enhanced", label: t("languageCheck.results.tabEnhanced") },
            ]}
          />
          {resultsTab === "assessment" ? (
            <AssessmentPanel
              essay={essay}
              language={language}
              allowReassess={isStaff}
              onSave={(assessment) =>
                useLanguageCheckStore.getState().save(essay.id, { assessment })
              }
            />
          ) : resultsTab === "enhanced" ? (
            <EnhancedEssayPanel
              essay={essay}
              allowRegenerate={isStaff}
              onSave={(enhanced) =>
                useLanguageCheckStore.getState().save(essay.id, { enhanced })
              }
              onSaveHighlights={(version, items, generatedAt) =>
                useLanguageCheckStore
                  .getState()
                  .saveHighlights(essay.id, version, generatedAt, items)
              }
              canAddToList={ownedByViewer}
            />
          ) : (
            <>
              <ResultsSummary essay={essay} checking={checkRunning} />
              {essay.corrections.length === 0 ? (
                // Same filled colored card as ResultsView, for an empty tab.
                <div className="flex flex-col items-center gap-2 rounded-xl border bg-gradient-to-br from-emerald-50 to-teal-50 p-10 text-center dark:from-emerald-950/30 dark:to-teal-950/30">
                  <SpellCheck className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  <p className="font-medium">{t("languageCheck.results.noErrors")}</p>
                  <p className="max-w-md text-sm text-muted-foreground">
                    {t("languageCheck.results.noErrorsHint")}
                  </p>
                </div>
              ) : (
                <ResultsView essay={essay} language={language} />
              )}
            </>
          )}
        </>
      ) : (
        <ReviewStage
          essay={essay}
          onChecked={() => {
            setResultsTab("assessment");
            setView("results");
          }}
        />
      )}

      {learnOpen && (
        <LearnSetupDialog essay={essay} open={learnOpen} onOpenChange={setLearnOpen} />
      )}

      {exportOpen && (
        <ExportDialog
          essay={essay}
          language={language}
          open={exportOpen}
          onOpenChange={setExportOpen}
        />
      )}

      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent className="h-[92vh] max-w-[min(95vw,64rem)] grid-rows-[auto_minmax(0,1fr)]">
          <DialogHeader>
            <DialogTitle>{t("languageCheck.review.scan")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("languageCheck.review.hint")}
            </DialogDescription>
          </DialogHeader>
          <ScanViewer images={essay.images} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResultsSummary({
  essay,
  checking,
}: {
  essay: LanguageCheckEssay;
  checking: boolean;
}) {
  const { t } = useTranslation();
  const suggestionTotal = essay.corrections.filter((e) =>
    isExpressionCategory(e.category),
  ).length;
  const errorTotal = essay.corrections.length - suggestionTotal;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      {checking && <LoaderCircle className="h-4 w-4 animate-spin" />}
      <span className="font-medium text-foreground">
        {t("languageCheck.results.errorsFound", { count: errorTotal })}
        {suggestionTotal > 0 &&
          ` · ${t("languageCheck.results.suggestionsFound", { count: suggestionTotal })}`}
      </span>
      {essay.checkModel && (
        <span>{t("languageCheck.results.checkedWith", { model: essay.checkModel })}</span>
      )}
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
