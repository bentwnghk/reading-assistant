"use client"

import { useState, useEffect, useCallback } from "react"
import { useSession } from "next-auth/react"
import { useTranslation } from "react-i18next"
import Link from "next/link"
import { toast } from "sonner"
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Users,
  Loader2,
  Plus,
  Archive,
  Trash2,
  Pencil,
  ArchiveRestore,
  ClipboardCheck,
  HelpCircle,
  TrendingUp,
  ListChecks,
  BadgeCheck,
  FileText,
  BarChart3,
  AlertCircle,
  Bookmark,
  Download,
  Info,
  GraduationCap,
  BookOpen,
  School,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/utils/style"
import { SegmentedTabs } from "@/components/LanguageCheck/shared"
import { RecipientPicker } from "@/components/Internal/RecipientPicker"
import GuideDialog from "@/components/Internal/GuideDialog"
import type { ShareTargetGroup } from "@/lib/shared-sessions"
import { COMMON_SUBJECTS } from "@/constants/assignmentActivities"
import PresetsSection from "./PresetsSection"
import SchoolAssignmentsTable from "./SchoolAssignmentsTable"
import CreateAssignmentDialog from "./CreateAssignmentDialog"

function formatDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return ""
  try {
    return new Date(iso).toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  } catch {
    return ""
  }
}

function isOverdue(iso: string | null | undefined): boolean {
  if (!iso) return false
  return new Date(iso).getTime() < Date.now()
}

type StatusFilter = "all" | "active" | "archived"

export default function AssignmentsList() {
  const { data: session } = useSession()
  const { t, i18n } = useTranslation()

  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loading, setLoading] = useState(true)
  const [schoolAssignments, setSchoolAssignments] = useState<Assignment[]>([])
  const [schoolLoading, setSchoolLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<"mine" | "school">("mine")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [editing, setEditing] = useState<Assignment | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [helpTab, setHelpTab] = useState<"overview" | "tracking" | "manage">(
    "overview",
  )

  const role = session?.user?.role
  const isTeacher = role === "teacher" || role === "admin" || role === "super-admin"
  // Admins/super-admins get a second, school-wide oversight tab
  const hasSchoolTab = role === "admin" || role === "super-admin"

  const load = useCallback(async () => {
    setLoading(true)
    if (hasSchoolTab) setSchoolLoading(true)
    try {
      const responses = await Promise.all([
        fetch("/api/assignments"),
        hasSchoolTab ? fetch("/api/assignments?scope=school") : null,
      ])
      const mineRes = responses[0]
      const schoolRes = responses[1]
      if (!mineRes || !mineRes.ok) throw new Error("Failed")
      setAssignments(await mineRes.json())
      if (schoolRes) {
        if (!schoolRes.ok) throw new Error("Failed")
        setSchoolAssignments(await schoolRes.json())
      }
    } catch {
      toast.error(t("assignments.error.loadFailed"))
    } finally {
      setLoading(false)
      setSchoolLoading(false)
    }
  }, [t, hasSchoolTab])

  useEffect(() => {
    load()
  }, [load])

  async function handleArchive(assignment: Assignment, archive: boolean) {
    const original = assignments
    const originalSchool = schoolAssignments
    setAssignments((prev) =>
      prev.map((a) =>
        a.id === assignment.id ? { ...a, status: archive ? "archived" : "active" } : a,
      ),
    )
    setSchoolAssignments((prev) =>
      prev.map((a) =>
        a.id === assignment.id ? { ...a, status: archive ? "archived" : "active" } : a,
      ),
    )
    try {
      const res = await fetch(`/api/assignments/${assignment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: archive ? "archived" : "active" }),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(
        archive ? t("assignments.teacherView.archived") : t("assignments.teacherView.unarchived"),
      )
    } catch {
      setAssignments(original)
      setSchoolAssignments(originalSchool)
      toast.error(t("assignments.error.loadFailed"))
    }
  }

  async function handleDelete(assignment: Assignment) {
    const original = assignments
    const originalSchool = schoolAssignments
    setAssignments((prev) => prev.filter((a) => a.id !== assignment.id))
    setSchoolAssignments((prev) => prev.filter((a) => a.id !== assignment.id))
    setDeleteTarget(null)
    try {
      const res = await fetch(`/api/assignments/${assignment.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      const data: { removedSessions?: number } = await res
        .json()
        .catch(() => ({ removedSessions: 0 }))
      toast.success(
        (data.removedSessions ?? 0) > 0
          ? t("assignments.teacherView.deletedRemoved", {
              count: data.removedSessions ?? 0,
            })
          : t("assignments.teacherView.deleted"),
      )
    } catch {
      setAssignments(original)
      setSchoolAssignments(originalSchool)
      toast.error(t("assignments.error.loadFailed"))
    }
  }

  // Students only ever receive active assignments from the API, so the
  // status filter is teacher-facing only. Default "all" keeps the previous
  // behavior of showing active + archived together.
  const filtered =
    statusFilter === "all"
      ? assignments
      : assignments.filter((a) => a.status === statusFilter)
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)
  const emptyMessage =
    assignments.length === 0
      ? isTeacher
        ? t("assignments.teacherView.empty")
        : t("assignments.studentView.empty")
      : t("assignments.schoolView.emptyFiltered")

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-primary" />
            {t("assignments.title")}
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setShowHelp(true)}
              title={t("assignments.help.title")}
            >
              <HelpCircle className="h-4 w-4 text-muted-foreground" />
            </Button>
          </h1>
          {/* Admins/super-admins: same-row view switch as /vocabulary. The
              create button moved next to the status filter below, so it only
              appears on the "My Assignments" tab. */}
          {hasSchoolTab && (
            <SegmentedTabs
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: "mine", label: t("assignments.schoolView.tabMine") },
                { value: "school", label: t("assignments.schoolView.tabSchool") },
              ]}
            />
          )}
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("assignments.subtitle")}
        </p>
      </div>

      {activeTab === "school" && hasSchoolTab ? (
        <SchoolAssignmentsTable
          assignments={schoolAssignments}
          loading={schoolLoading}
          currentUserId={session?.user?.id || ""}
          isSuperAdmin={role === "super-admin"}
          isAdmin={role === "admin"}
          onEdit={(a) => setEditing(a)}
          onArchive={handleArchive}
          onDelete={(a) => setDeleteTarget(a)}
        />
      ) : (
        <>
      {/* Preset management is admin/super-admin only — teachers apply
          presets inside the assign dialog instead */}
      {hasSchoolTab && <PresetsSection />}

      {/* Teachers only, and only on the "My Assignments" tab (the school
          tab renders SchoolAssignmentsTable above). The create button sits
          on the same row as the status filter; with no assignments yet the
          filter hides but the button stays. */}
      {isTeacher && (
        <div className="flex flex-wrap items-center gap-3">
          {assignments.length > 0 && (
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as StatusFilter)
                setPage(1)
              }}
            >
              <SelectTrigger className="h-8 w-auto min-w-[110px] text-xs">
                <SelectValue placeholder={t("assignments.schoolView.allStatuses")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("assignments.schoolView.allStatuses")}
                </SelectItem>
                <SelectItem value="active">
                  {t("assignments.status.active")}
                </SelectItem>
                <SelectItem value="archived">
                  {t("assignments.status.archived")}
                </SelectItem>
              </SelectContent>
            </Select>
          )}
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => setCreateOpen(true)}
            title={t("assignments.teacherView.new")}
          >
            <Plus className="h-4 w-4 mr-1" />
            {t("assignments.teacherView.new")}
          </Button>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {emptyMessage}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 min-w-0">
          {paged.map((a) => {
            const overdue =
              a.status === "active" &&
              isOverdue(a.dueDate) &&
              (a.avgProgress ?? 0) < 100

            return (
              <Card
                key={a.id}
                className={`overflow-hidden transition-colors hover:bg-accent/40 ${
                  a.status === "archived" ? "opacity-60" : ""
                }`}
              >
                <div className="p-6 pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <Link
                        href={`/assignments/${a.id}`}
                        className="block hover:underline"
                      >
                        <CardTitle className="truncate text-lg">
                          {a.title}
                        </CardTitle>
                      </Link>
                      {(a.subject || a.rosterName) && (
                        <CardDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          {a.subject && <span className="truncate">{a.subject}</span>}
                          {a.rosterName && (
                            <span className="flex max-w-full items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              <School className="h-3 w-3 shrink-0" />
                              <span>{a.rosterName}</span>
                            </span>
                          )}
                        </CardDescription>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Badge variant={a.status === "active" ? "default" : "secondary"}>
                        {t(`assignments.status.${a.status}`)}
                      </Badge>
                      {overdue && (
                        <Badge variant="destructive">
                          {t("assignments.teacherView.overdue")}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
                <CardContent className="space-y-2">
                  {a.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {a.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                    {!isTeacher && a.teacherName && (
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {t("assignments.studentView.from", { teacher: a.teacherName })}
                      </span>
                    )}
                    {a.dueDate ? (
                      <span
                        className={`inline-flex items-center gap-1 ${
                          overdue ? "text-destructive" : ""
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        {overdue
                          ? t("assignments.studentView.overdue")
                          : t("assignments.studentView.due", {
                              date: formatDate(a.dueDate, i18n.language),
                            })}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {t("assignments.studentView.noDueDate")}
                      </span>
                    )}
                    {isTeacher && (
                      <span className="inline-flex items-center gap-1">
                        <BadgeCheck className="h-3.5 w-3.5" />
                        {t("assignments.teacherView.completedCount", {
                          count: a.completedCount ?? 0,
                          total: a.studentCount ?? 0,
                        })}
                      </span>
                    )}
                    {(a.avgProgress ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <TrendingUp className="h-3.5 w-3.5" />
                        {isTeacher
                          ? t("assignments.teacherView.avgProgress", {
                              progress: a.avgProgress ?? 0,
                            })
                          : t("assignments.studentView.progress", {
                              progress: a.avgProgress ?? 0,
                            })}
                      </span>
                    )}
                  </div>

                  {isTeacher && (
                    <div className="flex flex-wrap items-center gap-1 pt-2 border-t">
                      {a.sourceSessionId && (
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/?session=${encodeURIComponent(a.sourceSessionId)}`}>
                            <BookOpen className="h-3.5 w-3.5 mr-1" />
                            {t("assignments.teacherView.viewSession")}
                          </Link>
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditing(a)}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        {t("assignments.teacherView.edit")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleArchive(a, a.status === "active")}
                      >
                        {a.status === "active" ? (
                          <>
                            <Archive className="h-3.5 w-3.5 mr-1" />
                            {t("assignments.teacherView.archive")}
                          </>
                        ) : (
                          <>
                            <ArchiveRestore className="h-3.5 w-3.5 mr-1" />
                            {t("assignments.teacherView.unarchive")}
                          </>
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(a)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        {t("assignments.teacherView.delete")}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {filtered.length > pageSize && (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {t("vocabulary.rowsPerPage")}:
            </span>
            {[10, 20, 30, 50].map((size) => (
              <button
                key={size}
                onClick={() => {
                  setPageSize(size)
                  setPage(1)
                }}
                className={cn(
                  "px-2 py-0.5 text-xs rounded transition-colors",
                  pageSize === size
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {size}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => {
                if (totalPages <= 7) return true
                if (p === 1 || p === totalPages) return true
                return Math.abs(p - safePage) <= 1
              })
              .reduce<(number | "ellipsis")[]>((acc, p, i, arr) => {
                if (i > 0 && p - (arr[i - 1] as number) > 1) {
                  acc.push("ellipsis")
                }
                acc.push(p)
                return acc
              }, [])
              .map((item, i) =>
                item === "ellipsis" ? (
                  <span
                    key={`e${i}`}
                    className="text-xs text-muted-foreground px-1"
                  >
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    onClick={() => setPage(item)}
                    className={cn(
                      "h-7 w-7 text-xs rounded transition-colors",
                      safePage === item
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {item}
                  </button>
                ),
              )}
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
        </>
      )}

      <EditDialog
        assignment={editing}
        onClose={() => setEditing(null)}
        onSaved={load}
      />
      <DeleteDialog
        assignment={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
      />
      <CreateAssignmentDialog open={createOpen} onOpenChange={setCreateOpen} />

      <Dialog open={showHelp} onOpenChange={setShowHelp}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto scrollbar-hide">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-primary" />
              {t("assignments.help.title")}
            </DialogTitle>
          </DialogHeader>

          <div className="flex gap-1 p-1 bg-muted rounded-lg">
            {([
              "overview",
              "tracking",
              ...(isTeacher ? (["manage"] as const) : []),
            ] as ("overview" | "tracking" | "manage")[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setHelpTab(tab)}
                className={cn(
                  "flex-1 py-1.5 text-sm font-medium rounded-md transition-colors",
                  helpTab === tab
                    ? "bg-background shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(`assignments.help.tabs.${tab}`)}
              </button>
            ))}
          </div>

          {helpTab === "overview" && (
            <div className="space-y-4 pt-2">
              <p className="text-sm text-muted-foreground">
                {t("assignments.help.overview.intro")}
              </p>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <ListChecks className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.overview.list.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.overview.list.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <ClipboardCheck className="h-5 w-5 text-emerald-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.overview.required.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.overview.required.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-indigo-500/10 flex items-center justify-center">
                  <BadgeCheck className="h-5 w-5 text-indigo-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.overview.status.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.overview.status.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-orange-500/10 flex items-center justify-center">
                  <Calendar className="h-5 w-5 text-orange-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.overview.due.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.overview.due.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                  <FileText className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.overview.detail.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.overview.detail.desc")}
                  </p>
                </div>
              </div>
            </div>
          )}

          {helpTab === "tracking" && (
            <div className="space-y-4 pt-2">
              <p className="text-sm text-muted-foreground">
                {t("assignments.help.tracking.intro")}
              </p>

              {isTeacher && (
                <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                  <div className="shrink-0 w-10 h-10 rounded-full bg-purple-500/10 flex items-center justify-center">
                    <BadgeCheck className="h-5 w-5 text-purple-500" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm">
                      {t("assignments.help.tracking.completedCount.name")}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("assignments.help.tracking.completedCount.desc")}
                    </p>
                  </div>
                </div>
              )}

              {isTeacher && (
                <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                  <div className="shrink-0 w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                    <ListChecks className="h-5 w-5 text-emerald-500" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm">
                      {t("assignments.help.tracking.requiredProgress.name")}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("assignments.help.tracking.requiredProgress.desc")}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
                  <TrendingUp className="h-5 w-5 text-green-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.tracking.avgProgress.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.tracking.avgProgress.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center">
                  <AlertCircle className="h-5 w-5 text-rose-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.tracking.overdue.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.tracking.overdue.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-cyan-500/10 flex items-center justify-center">
                  <BarChart3 className="h-5 w-5 text-cyan-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.tracking.roster.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.tracking.roster.desc")}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-primary/20 bg-primary/5">
                <p className="text-xs">
                  <span className="font-semibold">
                    {t("assignments.help.tracking.srs.title")}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    {t("assignments.help.tracking.srs.desc")}
                  </span>
                </p>
              </div>
            </div>
          )}

          {helpTab === "manage" && isTeacher && (
            <div className="space-y-4 pt-2">
              <p className="text-sm text-muted-foreground">
                {t("assignments.help.manage.intro")}
              </p>

              <div className="p-3 rounded-lg border border-primary/20 bg-primary/5">
                <h4 className="font-semibold text-sm flex items-center gap-2 mb-3">
                  <GraduationCap className="h-4 w-4 text-primary" />
                  {t("assignments.help.manage.gettingStarted.title")}
                </h4>
                <ol className="space-y-2.5">
                  {(["step1", "step2", "step3", "step4", "step5"] as const).map(
                    (step, i) => (
                      <li key={step} className="flex gap-2.5">
                        <div className="shrink-0 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                          {i + 1}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed pt-0.5">
                          {t(`assignments.help.manage.gettingStarted.${step}`)}
                        </p>
                      </li>
                    ),
                  )}
                </ol>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-indigo-500/10 flex items-center justify-center">
                  <Plus className="h-5 w-5 text-indigo-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.manage.create.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.manage.create.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                  <ClipboardCheck className="h-5 w-5 text-emerald-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.manage.requiredActivities.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.manage.requiredActivities.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-yellow-500/10 flex items-center justify-center">
                  <Bookmark className="h-5 w-5 text-yellow-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.manage.presets.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.manage.presets.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-teal-500/10 flex items-center justify-center">
                  <Pencil className="h-5 w-5 text-teal-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.manage.edit.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.manage.edit.desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                <div className="shrink-0 w-10 h-10 rounded-full bg-blue-500/10 flex items-center justify-center">
                  <Download className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm">
                    {t("assignments.help.manage.export.name")}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("assignments.help.manage.export.desc")}
                  </p>
                </div>
              </div>

              {hasSchoolTab && (
                <div className="flex gap-3 p-3 rounded-lg bg-muted/50">
                  <div className="shrink-0 w-10 h-10 rounded-full bg-purple-500/10 flex items-center justify-center">
                    <Users className="h-5 w-5 text-purple-500" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm">
                      {t("assignments.help.manage.schoolView.name")}
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {t("assignments.help.manage.schoolView.desc")}
                    </p>
                  </div>
                </div>
              )}

              <div className="p-3 rounded-lg border border-primary/20 bg-primary/5 flex gap-2">
                <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {t("assignments.help.manage.tip.title")}
                  </span>{" "}
                  {t("assignments.help.manage.tip.content")}
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function EditDialog({
  assignment,
  onClose,
  onSaved,
}: {
  assignment: Assignment | null
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [subject, setSubject] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [saving, setSaving] = useState(false)

  // Roster editing state
  const [groups, setGroups] = useState<ShareTargetGroup[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  // Classes explicitly picked for this roster (RecipientPicker pickedGroupKeys).
  // Seeded from the stored assignment.classIds so a re-open shows exactly what
  // was chosen — student-id set matching can't disambiguate classes that
  // share students.
  const [pickedClassIds, setPickedClassIds] = useState<Set<string>>(new Set())
  const [rosterInfo, setRosterInfo] = useState<
    Map<string, { name?: string | null; email?: string | null }>
  >(new Map())
  const [rosterLoaded, setRosterLoaded] = useState(false)
  // Guide dialog stacked on top of this one (see onInteractOutside guard).
  const [helpOpen, setHelpOpen] = useState(false)

  useEffect(() => {
    if (!assignment) {
      // Clear the stacked guide's open flag so it doesn't re-appear when
      // the dialog is opened for another assignment.
      setHelpOpen(false)
      return
    }
    setTitle(assignment.title)
    setDescription(assignment.description ?? "")
    setSubject(assignment.subject ?? "")
    if (assignment.dueDate) {
      const d = new Date(assignment.dueDate)
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
      setDueDate(local)
    } else {
      setDueDate("")
    }

    // Load assignable targets + the current roster in parallel; preselect
    // the roster so the teacher can add/remove students.
    setGroups([])
    setSelectedIds(new Set())
    setPickedClassIds(new Set())
    setRosterInfo(new Map())
    setRosterLoaded(false)
    let cancelled = false
    Promise.all([
      fetch("/api/assignments/targets").then((res) => (res.ok ? res.json() : [])),
      fetch(`/api/assignments/${assignment.id}/submissions`).then((res) =>
        res.ok ? res.json() : [],
      ),
    ])
      .then(
        ([targetGroups, roster]: [ShareTargetGroup[], AssignmentSubmission[]]) => {
          if (cancelled) return
          setGroups(targetGroups)
          const rosterIds = new Set(roster.map((s) => s.studentId))
          setSelectedIds(rosterIds)
          // Seed the class picks from what was stored at create/last edit,
          // keeping only ids that still map to a loadable target group
          // (stale/deleted classes fall out). For legacy rows (created
          // before picks were recorded) seed an UNAMBIGUOUS exact class
          // match so the dialog still shows which class the roster is;
          // overlapping classes (identical/subset membership) match more
          // than one group and stay unpicked — the teacher chooses.
          const storedPicks = (assignment.classIds ?? []).filter((id) =>
            targetGroups.some((g) => g.classId === id),
          )
          if (storedPicks.length === 0) {
            const exactMatches = targetGroups.filter(
              (g) =>
                g.classId &&
                g.users.length === rosterIds.size &&
                g.users.every((u) => rosterIds.has(u.id)),
            )
            if (exactMatches.length === 1) {
              storedPicks.push(exactMatches[0].classId!)
            }
          }
          setPickedClassIds(new Set(storedPicks))
          setRosterInfo(
            new Map(
              roster.map((s) => [
                s.studentId,
                { name: s.studentName, email: s.studentEmail },
              ]),
            ),
          )
          setRosterLoaded(true)
        },
      )
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [assignment])

  // Roster members that don't appear in any target group (e.g. added via a
  // saved preset outside the teacher's classes) can't be rendered inside
  // the picker — surface them as removable chips instead.
  const targetIds = new Set(groups.flatMap((g) => g.users.map((u) => u.id)))
  const outsideStudents = [...selectedIds].filter((id) => !targetIds.has(id))

  function removeOutsideStudent(id: string) {
    const next = new Set(selectedIds)
    next.delete(id)
    setSelectedIds(next)
  }

  async function handleSave() {
    if (!assignment) return
    if (rosterLoaded && selectedIds.size === 0) {
      toast.error(t("assignments.error.noStudents"))
      return
    }
    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim(),
        subject: subject.trim(),
      }
      if (dueDate) {
        body.dueDate = new Date(dueDate).toISOString()
      } else {
        body.dueDate = null
      }
      if (rosterLoaded) {
        body.studentIds = [...selectedIds]
        // Only picks that map to a loaded target group are real classes;
        // dropped picks (teacher unchecked them) fall back to set matching
        // server-side.
        body.classIds = [...pickedClassIds].filter((id) =>
          groups.some((g) => g.classId === id),
        )
      }
      const res = await fetch(`/api/assignments/${assignment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || "Failed")
      }
      toast.success(t("assignments.teacherView.edited"))
      onClose()
      onSaved()
    } catch (err) {
      toast.error(
        err instanceof Error && err.message !== "Failed"
          ? err.message
          : t("assignments.error.loadFailed"),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!assignment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-w-2xl"
        onInteractOutside={(e) => {
          // The guide dialog is stacked on top: outside interactions belong
          // to it — and the tap that closed it can arrive here after its
          // layer unmounted mid-event (touch close race, Rules §O).
          if (helpOpen) {
            e.preventDefault()
            return
          }
          const target = e.detail.originalEvent.target as Node | null
          if (target && !target.isConnected) e.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {t("assignments.edit.title")}
            <GuideDialog
              titleKey="assignments.edit.help.title"
              introKey="assignments.edit.help.intro"
              itemsBaseKey="assignments.edit.help.items"
              items={[
                { key: "details", icon: Pencil, bgClass: "bg-amber-500/10", iconClass: "text-amber-500" },
                { key: "required", icon: BadgeCheck, bgClass: "bg-violet-500/10", iconClass: "text-violet-500" },
                { key: "students", icon: Users, bgClass: "bg-emerald-500/10", iconClass: "text-emerald-500" },
                { key: "snapshot", icon: BookOpen, bgClass: "bg-sky-500/10", iconClass: "text-sky-500" },
              ]}
              stepsTitleKey="assignments.edit.help.stepsTitle"
              stepsKeys={[
                "assignments.edit.help.steps.s1",
                "assignments.edit.help.steps.s2",
                "assignments.edit.help.steps.s3",
              ]}
              tipTitleKey="assignments.edit.help.tipTitle"
              tipContentKey="assignments.edit.help.tipContent"
              onOpenChange={setHelpOpen}
            />
          </DialogTitle>
        </DialogHeader>
        {/* Plain scroller over a plain list scroller (see RecipientPicker
            nestedScroll) so mobile touch scrolling works. */}
        <div className="space-y-3 py-2 max-h-[70vh] overflow-y-auto pr-1">
          <div className="space-y-1.5">
            <Label htmlFor="edit-title">{t("assignments.create.titleLabel")}</Label>
            <Input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          {/* Same treatment as the Create dialog: iOS Safari sizes the
              native date-time control from its internal UI, so an even 50/50
              split overflows the dialog — on iPhone portrait and again on
              landscape phones / iPads, which sit above `sm`. Subject takes
              the smaller share below `sm`; the due-date control may shrink
              to its cell and is clipped rather than spilling out of the
              dialog. */}
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-subject">{t("assignments.create.subjectLabel")}</Label>
              <Input
                id="edit-subject"
                className="px-2 sm:px-3"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t("assignments.create.subjectPlaceholder")}
                list="edit-subjects"
              />
              <datalist id="edit-subjects">
                {COMMON_SUBJECTS.map((s) => (
                  <option key={s.en} value={`${s.en} ${s.zh}`} />
                ))}
              </datalist>
            </div>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="edit-due">{t("assignments.create.dueDateLabel")}</Label>
              <Input
                id="edit-due"
                type="datetime-local"
                className="min-w-0 max-w-full overflow-hidden px-2 sm:px-3 appearance-none"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-desc">{t("assignments.create.descriptionLabel")}</Label>
            <Textarea
              id="edit-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("assignments.create.descriptionPlaceholder")}
              rows={3}
            />
          </div>

          <div className="border-t pt-3 space-y-2">
            <Label className="text-sm font-medium">
              {t("assignments.edit.students")}
              <span className="ml-1.5 text-muted-foreground font-normal">
                ({selectedIds.size})
              </span>
            </Label>

            {!rosterLoaded ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                {outsideStudents.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">
                      {t("assignments.edit.outsideStudents")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {outsideStudents.map((id) => {
                        const info = rosterInfo.get(id)
                        return (
                          <Badge
                            key={id}
                            variant="secondary"
                            className="gap-1 pl-2 pr-1 font-normal"
                          >
                            {info?.name || info?.email || id}
                            <button
                              type="button"
                              aria-label={t("assignments.edit.removeStudent")}
                              title={t("assignments.edit.removeStudent")}
                              onClick={() => removeOutsideStudent(id)}
                              className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        )
                      })}
                    </div>
                  </div>
                )}

                {groups.length === 0 ? (
                  <div className="text-center py-6 text-muted-foreground text-sm">
                    {selectedIds.size === 0 && t("assignments.create.noStudents")}
                  </div>
                ) : (
                  <RecipientPicker
                    groups={groups}
                    selectedIds={selectedIds}
                    onChange={setSelectedIds}
                    pickedGroupKeys={pickedClassIds}
                    onPickedGroupKeysChange={setPickedClassIds}
                    searchPlaceholder={t("assignments.create.searchStudents")}
                    selectAllLabel={t("assignments.create.selectAll")}
                    deselectAllLabel={t("assignments.create.deselectAll")}
                    listClassName="max-h-[40vh] border rounded p-2"
                    nestedScroll
                  />
                )}
              </>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t("assignments.cancel")}
          </Button>
          <Button
            onClick={handleSave}
            disabled={
              saving || !title.trim() || (rosterLoaded && selectedIds.size === 0)
            }
          >
            {saving ? t("assignments.create.creating") : t("assignments.teacherView.edit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDialog({
  assignment,
  onClose,
  onConfirm,
}: {
  assignment: Assignment | null
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog open={!!assignment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("assignments.teacherView.delete")}</DialogTitle>
        </DialogHeader>
        <p className="text-sm py-2">
          {t("assignments.teacherView.deleteConfirm")}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("assignments.cancel")}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {t("assignments.teacherView.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
