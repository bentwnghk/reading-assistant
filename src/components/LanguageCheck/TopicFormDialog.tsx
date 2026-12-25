"use client";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import {
  Camera,
  ClipboardList,
  FileText,
  ImagePlus,
  LoaderCircle,
  PenLine,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ClassCombobox } from "@/components/Internal/ClassCombobox";
import GuideDialog from "@/components/Internal/GuideDialog";
import { useLanguageCheckStore } from "@/store/languageCheck";
import { downscaleImage, readFileAsDataURL } from "@/utils/image";
import { parseError } from "@/utils/error";
import {
  LANGUAGE_CHECK_ESSAY_TYPES,
  LANGUAGE_CHECK_DEFAULT_SUGGESTED_WORDS,
  LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE,
  LANGUAGE_CHECK_MAX_IMAGE_CHARS,
  LANGUAGE_CHECK_MAX_SUGGESTED_WORDS,
  LANGUAGE_CHECK_MAX_TOPIC_CHARS,
  LANGUAGE_CHECK_MAX_TOPIC_TITLE_CHARS,
} from "@/constants/languageCheck";

interface TopicFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Topic being edited (lightweight); omit to create a new one. */
  topic?: LanguageCheckTopicSummary | null;
  onSaved?: (topic: LanguageCheckTopic) => void;
}

/**
 * Initial class selection for a NEW topic (an edit keeps the saved class):
 * students default to one of their classes — English classes first, since
 * writing tasks are English work. Everyone else (teachers, admins,
 * super-admins) starts unassigned — a personal topic.
 */
function defaultTopicClassId(
  role: string | undefined,
  classes: ClassInfo[],
): string | null {
  if (role === "student") {
    return (
      classes.find((c) => /english/i.test(c.subjectName ?? ""))?.id ??
      classes[0]?.id ??
      null
    );
  }
  return null;
}

/** Create / edit a writing topic (title, full prompt, optional question image, essay type). */
export default function TopicFormDialog({
  open,
  onOpenChange,
  topic,
  onSaved,
}: TopicFormDialogProps) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const router = useRouter();
  const saveTopic = useLanguageCheckStore((s) => s.saveTopic);
  const fetchTopic = useLanguageCheckStore((s) => s.fetchTopic);
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [essayType, setEssayType] = useState<LanguageCheckEssayTypeId | "">("");
  const [suggestedWords, setSuggestedWords] = useState("");
  const [image, setImage] = useState("");
  const [loadingImage, setLoadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  // Staff-only shortcut: when on, a successful save lands on the worksheet
  // page for the saved topic (ephemeral choice, reset every open).
  const [createWorksheet, setCreateWorksheet] = useState(false);
  // Guide dialog stacked on top of this one (see onInteractOutside guard).
  const [helpOpen, setHelpOpen] = useState(false);

  // Class target (null = personal). /api/classes already scopes the list by
  // role: students see the classes they are in, teachers the classes they
  // teach, admins their school's classes, super-admins everything.
  const role = session?.user?.role;
  const myId = session?.user?.id;
  // Same staff check as the worksheet page (PrewritingContainer): the
  // pre-writing worksheet is a staff feature, so students never see (and
  // can never opt into) the question.
  const isStaff = ["teacher", "admin", "super-admin"].includes(role ?? "");
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [classesLoaded, setClassesLoaded] = useState(false);
  const [classId, setClassId] = useState<string | null>(null);
  const classTouchedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setHelpOpen(false);
    setTitle(topic?.title ?? "");
    setPrompt(topic?.topic ?? "");
    setEssayType(topic?.essayType ?? "");
    setSuggestedWords(topic?.suggestedWords ? String(topic.suggestedWords) : "");
    setImage("");
    setCreateWorksheet(false);
    // Editing starts from the saved class and never takes the role default.
    classTouchedRef.current = !!topic;
    setClassId(topic?.classId ?? null);
    if (topic?.hasQuestionImage) {
      let cancelled = false;
      setLoadingImage(true);
      fetchTopic(topic.id)
        .then((full) => {
          if (!cancelled) setImage(full.questionImage);
        })
        .catch((e) => toast.error(parseError(e)))
        .finally(() => {
          if (!cancelled) setLoadingImage(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [open, topic, fetchTopic]);

  // Load the class options once per dialog lifetime (non-fatal on failure —
  // a topic can still be saved without a class).
  useEffect(() => {
    if (!open || classesLoaded) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/classes");
        if (!res.ok) return;
        const raw = (await res.json()) as ClassInfo[];
        if (cancelled) return;
        setClasses(raw);
      } catch {
        // Keep the empty list; "No class" stays selectable.
      } finally {
        if (!cancelled) setClassesLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, classesLoaded, myId]);

  // Classes the caller teaches — the same "My Classes" derivation as the
  // upload picker (teacherId === session user id). ClassCombobox floats
  // them into a leading group: an admin's list is their whole school, so
  // their own classes must not get buried in the subject groups. For
  // teachers (every class is theirs) and students (none are theirs) the
  // group is skipped and the list is unchanged.
  const myClassIds = classes
    .filter((c) => !!c.teacherId && c.teacherId === myId)
    .map((c) => c.id);

  // Role default for NEW topics: applied when the options arrive, and only
  // while the user has not picked a class themselves.
  useEffect(() => {
    if (!open || topic || classTouchedRef.current) return;
    setClassId((prev) =>
      prev === null ? defaultTopicClassId(role, classes) : prev,
    );
  }, [open, topic, classes, role]);

  async function pickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("languageCheck.topics.form.imageUnsupported"));
      return;
    }
    try {
      const source = await readFileAsDataURL(file);
      let out = await downscaleImage(source, 2000, 0.85);
      if (out.length > LANGUAGE_CHECK_MAX_IMAGE_CHARS) {
        out = await downscaleImage(source, 1400, 0.7);
      }
      if (out.length > LANGUAGE_CHECK_MAX_IMAGE_CHARS) {
        throw new Error(t("languageCheck.topics.form.imageTooLarge"));
      }
      setImage(out);
    } catch (error) {
      toast.error(parseError(error));
    }
  }

  const canSave =
    title.trim() !== "" && prompt.trim() !== "" && essayType !== "" && !loadingImage;

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      const saved = await saveTopic(
        {
          title: title.trim(),
          topic: prompt.trim(),
          essayType,
          questionImage: image,
          suggestedWords: Math.min(
            LANGUAGE_CHECK_MAX_SUGGESTED_WORDS,
            Math.max(0, Math.round(Number(suggestedWords) || 0)),
          ),
          classId,
        },
        topic?.id,
      );
      onSaved?.(saved);
      onOpenChange(false);
      // Staff opted into the worksheet: go straight to it, where they can
      // start creating (or, if one exists already, previewing) it. The
      // switch only renders for staff, so students never navigate here.
      if (createWorksheet) {
        router.push(
          `/writing-assessment/worksheet?topic=${encodeURIComponent(saved.id)}`,
        );
      }
    } catch (error) {
      toast.error(parseError(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        onInteractOutside={(e) => {
          // The guide dialog is stacked on top: outside interactions belong
          // to it — and the tap that closed it can arrive here after its
          // layer unmounted mid-event (touch close race, Rules §O).
          if (helpOpen) {
            e.preventDefault();
            return;
          }
          const target = e.detail.originalEvent.target as Node | null;
          if (target && !target.isConnected) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {topic
              ? t("languageCheck.topics.form.editTitle")
              : t("languageCheck.topics.form.newTitle")}
            <GuideDialog
              titleKey="languageCheck.topics.form.help.title"
              introKey="languageCheck.topics.form.help.intro"
              itemsBaseKey="languageCheck.topics.form.help.items"
              items={[
                { key: "title", icon: PenLine, bgClass: "bg-emerald-500/10", iconClass: "text-emerald-500" },
                { key: "class", icon: Users, bgClass: "bg-indigo-500/10", iconClass: "text-indigo-500" },
                { key: "type", icon: FileText, bgClass: "bg-primary/10", iconClass: "text-primary" },
                { key: "image", icon: Camera, bgClass: "bg-amber-500/10", iconClass: "text-amber-500" },
                // Staff-only: students never see the worksheet switch, so
                // the guide must not describe it to them either.
                ...(isStaff
                  ? [
                      {
                        key: "worksheet",
                        icon: ClipboardList,
                        bgClass: "bg-sky-500/10",
                        iconClass: "text-sky-500",
                      },
                    ]
                  : []),
              ]}
              stepsTitleKey="languageCheck.topics.form.help.stepsTitle"
              stepsKeys={[
                "languageCheck.topics.form.help.steps.s1",
                "languageCheck.topics.form.help.steps.s2",
                "languageCheck.topics.form.help.steps.s3",
                "languageCheck.topics.form.help.steps.s4",
                ...(isStaff ? ["languageCheck.topics.form.help.steps.s5"] : []),
              ]}
              tipTitleKey="languageCheck.topics.form.help.tipTitle"
              tipContentKey="languageCheck.topics.form.help.tipContent"
              onOpenChange={setHelpOpen}
            />
          </DialogTitle>
          {/* Staff get the worksheet mention folded into the subtitle;
              students never see the worksheet, so they must not be told
              about it (same rule as the guide items below). */}
          <DialogDescription>
            {t(
              isStaff
                ? "languageCheck.topics.form.descStaff"
                : "languageCheck.topics.form.desc",
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="topic-title">{t("languageCheck.topics.form.title")} *</Label>
            <Input
              id="topic-title"
              value={title}
              maxLength={LANGUAGE_CHECK_MAX_TOPIC_TITLE_CHARS}
              placeholder={t("languageCheck.topics.form.titlePlaceholder")}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>{t("languageCheck.topics.form.class")} *</Label>
            <ClassCombobox
              classes={classes}
              value={classId ?? "__none__"}
              onChange={(v) => {
                classTouchedRef.current = true;
                setClassId(v === "__none__" || v === null ? null : v);
              }}
              allowNone
              mineIds={myClassIds}
              noneLabel={t("languageCheck.topics.form.noClass")}
              emptyLabel={t("languageCheck.topics.form.noClasses")}
            />
            <p className="text-xs text-muted-foreground">
              {t("languageCheck.topics.form.classHint")}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="topic-type">{t("languageCheck.topics.form.essayType")} *</Label>
            <Select
              value={essayType}
              onValueChange={(v) => setEssayType(v as LanguageCheckEssayTypeId)}
            >
              <SelectTrigger id="topic-type">
                <SelectValue placeholder={t("languageCheck.topics.form.essayTypePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGE_CHECK_ESSAY_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE[type].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="topic-words">
              {t("languageCheck.topics.form.suggestedWords")}{" "}
              <span className="font-normal text-muted-foreground">
                ({t("languageCheck.topics.form.optional")})
              </span>
            </Label>
            <Input
              id="topic-words"
              type="number"
              inputMode="numeric"
              min={0}
              max={LANGUAGE_CHECK_MAX_SUGGESTED_WORDS}
              value={suggestedWords}
              placeholder={
                essayType ? String(LANGUAGE_CHECK_DEFAULT_SUGGESTED_WORDS[essayType]) : ""
              }
              onChange={(e) => setSuggestedWords(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("languageCheck.topics.form.suggestedWordsHint")}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="topic-prompt">{t("languageCheck.topics.form.topic")} *</Label>
            <Textarea
              id="topic-prompt"
              value={prompt}
              rows={6}
              maxLength={LANGUAGE_CHECK_MAX_TOPIC_CHARS}
              placeholder={t("languageCheck.topics.form.topicPlaceholder")}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>
              {t("languageCheck.topics.form.image")}{" "}
              <span className="font-normal text-muted-foreground">
                ({t("languageCheck.topics.form.optional")})
              </span>
            </Label>
            {loadingImage ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                {t("languageCheck.topics.form.imageLoading")}
              </div>
            ) : image ? (
              <div className="relative w-fit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt={t("languageCheck.topics.form.image")}
                  className="max-h-48 rounded-md border"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute -right-2 -top-2 h-6 w-6 rounded-full"
                  title={t("languageCheck.topics.form.removeImage")}
                  onClick={() => setImage("")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="mr-1.5 h-4 w-4" />
                {t("languageCheck.topics.form.uploadImage")}
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              hidden
              accept="image/*"
              onChange={(e) => {
                void pickImage(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          {isStaff && (
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-2 text-sm font-medium">
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
                {t("languageCheck.topics.form.createWorksheet")}
                <Switch
                  checked={createWorksheet}
                  onCheckedChange={setCreateWorksheet}
                  aria-label={t("languageCheck.topics.form.createWorksheet")}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                {t("languageCheck.topics.form.createWorksheetHint")}
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
            {t("languageCheck.cancel")}
          </Button>
          <Button disabled={!canSave || saving} onClick={handleSave}>
            {saving && <LoaderCircle className="mr-1.5 h-4 w-4 animate-spin" />}
            {t("languageCheck.topics.form.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
