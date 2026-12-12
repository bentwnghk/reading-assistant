"use client";

import { useState, useEffect, useCallback, Fragment } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Trash2,
  Share2,
  ArrowUpDown,
  LoaderCircle,
  ListChecks,
  Pencil,
  X,
  Play,
  Plus,
  Sparkles,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import CreateReviewListDialog from "./CreateReviewListDialog";
import GuideDialog from "@/components/Internal/GuideDialog";
import { RecipientPicker } from "@/components/Internal/RecipientPicker";
import { cn } from "@/utils/style";
import { useVocabularyStore } from "@/store/vocabulary";
import type { ShareTargetGroup } from "@/lib/shared-sessions";

type ReviewListSummary = {
  id: string;
  name: string;
  wordCount: number;
  createdAt: number;
};

function entryTypeOf(w: ReviewListWord): "word" | "phrase" {
  return w.entryType ?? (w.word.trim().includes(" ") ? "phrase" : "word");
}

function EntryTypeBadge({ entryType }: { entryType: "word" | "phrase" }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded",
        entryType === "phrase"
          ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
          : "bg-muted text-muted-foreground"
      )}
    >
      {entryType === "phrase"
        ? t("vocabulary.reviewLists.typePhrase")
        : t("vocabulary.reviewLists.typeWord")}
    </span>
  );
}

interface ReviewListsTabProps {
  onReviewList?: (listId: string) => void;
  /** When set, view another (permitted) user's lists read-only — hides all actions. */
  userId?: string | null;
}

function ReviewListsTab({ onReviewList, userId }: ReviewListsTabProps) {
  const { t } = useTranslation();
  const [lists, setLists] = useState<ReviewListSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<"name" | "date">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [shareList, setShareList] = useState<ReviewListSummary | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareGroups, setShareGroups] = useState<ShareTargetGroup[]>([]);
  const [shareSelectedIds, setShareSelectedIds] = useState<Set<string>>(
    new Set()
  );
  // Classes explicitly checked (RecipientPicker pickedGroupKeys) — UI state
  // only: a share is the recipient-id set, but without tracking the pick the
  // checkbox derives from membership coverage and overlapping classes
  // (same/subset students) all render checked when one is picked.
  const [sharePickedClassIds, setSharePickedClassIds] = useState<Set<string>>(
    new Set()
  );
  const [shareLoading, setShareLoading] = useState(false);
  const [shareSending, setShareSending] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editWords, setEditWords] = useState<ReviewListWord[]>([]);
  const [editLoading, setEditLoading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  // Guide dialog stacked on top of the edit dialog (see onInteractOutside guard).
  const [editHelpOpen, setEditHelpOpen] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const vocabWords = useVocabularyStore((s) => s.words);

  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);

  // Read-only expansion (student view): lazily fetch a list's words
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [expandedWords, setExpandedWords] = useState<ReviewListWord[] | null>(
    null
  );
  const [expandedLoading, setExpandedLoading] = useState(false);

  const fetchLists = useCallback(async () => {
    try {
      const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
      const res = await fetch(`/api/review-lists${qs}`);
      if (!res.ok) return;
      const data = await res.json();
      setLists(data);
    } catch {
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchLists();
  }, [fetchLists]);

  const toggleExpand = useCallback(
    async (list: ReviewListSummary) => {
      if (expandedId === list.id) {
        setExpandedId(null);
        setExpandedWords(null);
        return;
      }
      setExpandedId(list.id);
      setExpandedWords(null);
      setExpandedLoading(true);
      try {
        const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
        const res = await fetch(`/api/review-lists/${list.id}${qs}`);
        if (res.ok) {
          const data = await res.json();
          setExpandedWords(data.words || []);
        } else {
          setExpandedWords([]);
        }
      } catch {
        setExpandedWords([]);
      } finally {
        setExpandedLoading(false);
      }
    },
    [expandedId, userId]
  );

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      const res = await fetch(`/api/review-lists?id=${deleteId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      toast.success(t("vocabulary.reviewLists.deleted"));
      setLists((prev) => prev.filter((l) => l.id !== deleteId));
    } catch {
      toast.error(t("vocabulary.reviewLists.deleteError"));
    }
    setDeleteId(null);
  };

  const openShare = useCallback(
    (list: ReviewListSummary) => {
      setShareList(list);
      setShareOpen(true);
      setShareSelectedIds(new Set());
      setSharePickedClassIds(new Set());
      setShareLoading(true);
      fetch("/api/shares/targets")
        .then((r) => (r.ok ? r.json() : []))
        .then((data: ShareTargetGroup[]) => setShareGroups(data))
        .catch(() => setShareGroups([]))
        .finally(() => setShareLoading(false));
    },
    []
  );

  const openEdit = useCallback(async (list: ReviewListSummary) => {
    setEditId(list.id);
    setEditName(list.name);
    setEditWords([]);
    setAddSearch("");
    setEditHelpOpen(false);
    setEditOpen(true);
    setEditLoading(true);
    try {
      const res = await fetch(`/api/review-lists/${list.id}`);
      if (res.ok) {
        const data = await res.json();
        setEditName(data.name || list.name);
        setEditWords(data.words || []);
      }
    } catch {
    } finally {
      setEditLoading(false);
    }
  }, []);

  const handleEditRemoveWord = useCallback((index: number) => {
    setEditWords((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleEditAddWord = useCallback((vw: VocabularyWord) => {
    setEditWords((prev) => [
      ...prev,
      {
        word: vw.word,
        syllabification: vw.syllabification,
        partOfSpeech: vw.partOfSpeech,
        englishDefinition: vw.englishDefinition,
        chineseDefinition: vw.chineseDefinition,
        example: vw.example,
        entryType: vw.entryType ?? (vw.word.trim().includes(" ") ? "phrase" : "word"),
      },
    ]);
  }, []);

  const addQuery = addSearch.trim();
  const addQueryLower = addQuery.toLowerCase();
  const existingInList = new Set(editWords.map((w) => w.word.toLowerCase()));
  const addResults = addQuery
    ? vocabWords
        .filter(
          (w) =>
            !existingInList.has(w.word.toLowerCase()) &&
            (w.word.toLowerCase().includes(addQueryLower) ||
              w.englishDefinition.toLowerCase().includes(addQueryLower) ||
              w.chineseDefinition.includes(addQuery))
        )
        .slice(0, 8)
    : [];

  const handleEditSave = useCallback(async () => {
    if (!editId || !editName.trim() || editWords.length === 0) return;
    setEditSaving(true);
    try {
      const res = await fetch("/api/review-lists", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editId, name: editName.trim(), words: editWords }),
      });
      if (!res.ok) throw new Error();
      toast.success(t("vocabulary.reviewLists.saved"));
      setEditOpen(false);
      fetchLists();
    } catch {
      toast.error(t("vocabulary.reviewLists.saveError"));
    } finally {
      setEditSaving(false);
    }
  }, [editId, editName, editWords, fetchLists, t]);

  const handleShare = async () => {
    if (!shareList || shareSelectedIds.size === 0) return;
    setShareSending(true);
    try {
      const res = await fetch("/api/review-lists/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listId: shareList.id,
          recipientIds: [...shareSelectedIds],
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      toast.success(
        t("vocabulary.reviewLists.shareSuccess", { count: data.inserted })
      );
      setShareOpen(false);
    } catch {
      toast.error(t("vocabulary.reviewLists.shareError"));
    } finally {
      setShareSending(false);
    }
  };

  const sortedLists = [...lists].sort((a, b) => {
    let cmp = 0;
    if (sortField === "name") {
      cmp = a.name.localeCompare(b.name);
    } else {
      cmp = a.createdAt - b.createdAt;
    }
    return sortOrder === "desc" ? -cmp : cmp;
  });

  const totalListPages = Math.max(1, Math.ceil(sortedLists.length / pageSize));
  const safeListPage = Math.min(currentPage, totalListPages);
  const pagedLists = sortedLists.slice(
    (safeListPage - 1) * pageSize,
    safeListPage * pageSize
  );

  const handleSort = (field: "name" | "date") => {
    if (sortField === field) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const createDialog = !userId && (
    <CreateReviewListDialog
      open={createOpen}
      onOpenChange={setCreateOpen}
      onCreated={fetchLists}
    />
  );

  if (lists.length === 0) {
    return (
      <>
        <div className="text-center py-16 text-muted-foreground">
          <ListChecks className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p>{t("vocabulary.reviewLists.empty")}</p>
          {!userId && (
            <Button className="mt-4" onClick={() => setCreateOpen(true)}>
              <Sparkles className="h-4 w-4 mr-1" />
              {t("vocabulary.reviewLists.create.button")}
            </Button>
          )}
        </div>
        {createDialog}
      </>
    );
  }

  return (
    <>
      {!userId && (
        <div className="flex items-center justify-between gap-3 mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
          <p className="text-sm text-muted-foreground">
            {t("vocabulary.reviewLists.create.banner")}
          </p>
          <Button size="sm" className="shrink-0" onClick={() => setCreateOpen(true)}>
            <Sparkles className="h-4 w-4 mr-1" />
            {t("vocabulary.reviewLists.create.button")}
          </Button>
        </div>
      )}
      {createDialog}
      <div className="overflow-x-auto border rounded-md">
        <Table>
          <TableHeader>
            <TableRow>
              {userId && <TableHead className="w-[36px]" />}
              <TableHead>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSort("name")}
                  className="-ml-3"
                >
                  {t("vocabulary.reviewLists.colName")}
                  <ArrowUpDown className="ml-1 h-3 w-3" />
                </Button>
              </TableHead>
              <TableHead className="w-[100px]">
                {t("vocabulary.reviewLists.colWords")}
              </TableHead>
              <TableHead>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSort("date")}
                  className="-ml-3"
                >
                  {t("vocabulary.reviewLists.colDate")}
                  <ArrowUpDown className="ml-1 h-3 w-3" />
                </Button>
              </TableHead>
              {!userId && <TableHead className="w-[140px]" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagedLists.map((list) => (
              <Fragment key={list.id}>
                <TableRow
                  {...(userId
                    ? {
                        onClick: () => toggleExpand(list),
                        onKeyDown: (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleExpand(list);
                          }
                        },
                        tabIndex: 0,
                        "aria-expanded": expandedId === list.id,
                      }
                    : {})}
                  className={cn(userId && "cursor-pointer")}
                >
                  {userId && (
                    <TableCell>
                      <span className="flex h-7 w-7 items-center justify-center text-muted-foreground">
                        {expandedId === list.id ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </TableCell>
                  )}
                  <TableCell className="font-medium">{list.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {list.wordCount}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(list.createdAt).toLocaleDateString()}
                  </TableCell>
                  {!userId && (
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title={t("vocabulary.reviewLists.review")}
                          onClick={() => onReviewList?.(list.id)}
                        >
                          <Play className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title={t("vocabulary.reviewLists.edit")}
                          onClick={() => openEdit(list)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title={t("vocabulary.reviewLists.share")}
                          onClick={() => openShare(list)}
                        >
                          <Share2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          title={t("vocabulary.reviewLists.delete")}
                          onClick={() => setDeleteId(list.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
                {userId && expandedId === list.id && (
                  <TableRow>
                    <TableCell colSpan={4} className="bg-muted/30 p-0">
                      {expandedLoading ? (
                        <div className="flex items-center justify-center py-6">
                          <LoaderCircle className="h-5 w-5 animate-spin text-muted-foreground" />
                        </div>
                      ) : (expandedWords ?? []).length === 0 ? (
                        <div className="text-center py-4 text-sm text-muted-foreground">
                          {t("vocabulary.reviewLists.noWords")}
                        </div>
                      ) : (
                        <div className="divide-y">
                          {(expandedWords ?? []).map((w, i) => (
                            <div
                              key={`${w.word}-${i}`}
                              className="py-2 px-3 min-w-0"
                            >
                              <div className="flex items-start gap-2 flex-wrap min-w-0">
                                <span className="font-medium break-words min-w-0">
                                  {w.word}
                                </span>
                                <EntryTypeBadge entryType={entryTypeOf(w)} />
                              </div>
                              {w.chineseDefinition && (
                                <div className="text-sm text-muted-foreground mt-0.5 break-words">
                                  {w.chineseDefinition}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>

      {sortedLists.length > pageSize && (
        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">
              {t("vocabulary.rowsPerPage")}:
            </span>
            {[10, 20, 30, 50].map((size) => (
              <button
                key={size}
                onClick={() => {
                  setPageSize(size);
                  setCurrentPage(1);
                }}
                className={cn(
                  "px-2 py-0.5 text-xs rounded transition-colors",
                  pageSize === size
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted"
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
              disabled={safeListPage <= 1}
              onClick={() => setCurrentPage((p) => p - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: totalListPages }, (_, i) => i + 1)
              .filter((p) => {
                if (totalListPages <= 7) return true;
                if (p === 1 || p === totalListPages) return true;
                return Math.abs(p - safeListPage) <= 1;
              })
              .reduce<(number | "ellipsis")[]>((acc, p, i, arr) => {
                if (i > 0 && p - (arr[i - 1] as number) > 1) {
                  acc.push("ellipsis");
                }
                acc.push(p);
                return acc;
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
                    onClick={() => setCurrentPage(item)}
                    className={cn(
                      "h-7 w-7 text-xs rounded transition-colors",
                      safeListPage === item
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    {item}
                  </button>
                )
              )}
            <Button
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safeListPage >= totalListPages}
              onClick={() => setCurrentPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("vocabulary.reviewLists.confirmDelete")}</DialogTitle>
            <DialogDescription>
              {t("vocabulary.reviewLists.confirmDeleteDesc")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              {t("share.close")}
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              {t("vocabulary.reviewLists.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("vocabulary.reviewLists.shareTitle")}</DialogTitle>
            <DialogDescription>
              {shareList?.name} ({shareList?.wordCount}{" "}
              {t("vocabulary.reviewLists.colWords").toLowerCase()})
            </DialogDescription>
          </DialogHeader>

          {shareLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
            </div>
          ) : shareGroups.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {t("vocabulary.share.noTargets")}
            </div>
          ) : (
            <RecipientPicker
              groups={shareGroups}
              selectedIds={shareSelectedIds}
              onChange={setShareSelectedIds}
              pickedGroupKeys={sharePickedClassIds}
              onPickedGroupKeysChange={setSharePickedClassIds}
              searchPlaceholder={t("vocabulary.share.searchUsers")}
            />
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShareOpen(false)}
              disabled={shareSending}
            >
              {t("share.close")}
            </Button>
            <Button
              onClick={handleShare}
              disabled={shareSending || shareSelectedIds.size === 0 || shareLoading}
            >
              {shareSending
                ? t("vocabulary.share.sharing")
                : t("vocabulary.share.share")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent
          className="max-w-lg max-h-[85vh] flex flex-col"
          onInteractOutside={(e) => {
            // The guide dialog is stacked on top: outside interactions belong
            // to it — and the tap that closed it can arrive here after its
            // layer unmounted mid-event (touch close race, Rules §O).
            if (editHelpOpen) {
              e.preventDefault();
              return;
            }
            const target = e.detail.originalEvent.target as Node | null;
            if (target && !target.isConnected) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {t("vocabulary.reviewLists.editTitle")}
              <GuideDialog
                titleKey="vocabulary.reviewLists.editHelp.title"
                introKey="vocabulary.reviewLists.editHelp.intro"
                itemsBaseKey="vocabulary.reviewLists.editHelp.items"
                items={[
                  {
                    key: "rename",
                    icon: Pencil,
                    bgClass: "bg-primary/10",
                    iconClass: "text-primary",
                  },
                  {
                    key: "remove",
                    icon: X,
                    bgClass: "bg-red-500/10",
                    iconClass: "text-red-500",
                  },
                  {
                    key: "add",
                    icon: Search,
                    bgClass: "bg-emerald-500/10",
                    iconClass: "text-emerald-500",
                  },
                  {
                    key: "save",
                    icon: ListChecks,
                    bgClass: "bg-indigo-500/10",
                    iconClass: "text-indigo-500",
                  },
                ]}
                stepsTitleKey="vocabulary.reviewLists.editHelp.stepsTitle"
                stepsKeys={[
                  "vocabulary.reviewLists.editHelp.steps.s1",
                  "vocabulary.reviewLists.editHelp.steps.s2",
                  "vocabulary.reviewLists.editHelp.steps.s3",
                  "vocabulary.reviewLists.editHelp.steps.s4",
                ]}
                tipTitleKey="vocabulary.reviewLists.editHelp.tipTitle"
                tipContentKey="vocabulary.reviewLists.editHelp.tipContent"
                onOpenChange={setEditHelpOpen}
              />
            </DialogTitle>
            <DialogDescription>
              {t("vocabulary.reviewLists.editDescription")}
            </DialogDescription>
          </DialogHeader>

          {editLoading ? (
            <div className="flex items-center justify-center py-8">
              <LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-3 flex-1 min-h-0 overflow-y-auto px-1">
              <div>
                <label className="text-sm font-medium">
                  {t("vocabulary.reviewLists.listName")}
                </label>
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder={t("vocabulary.reviewLists.listNamePlaceholder")}
                  className="mt-1"
                  maxLength={200}
                />
              </div>

              <div className="flex flex-col min-h-0">
                <label className="text-sm font-medium text-muted-foreground mb-1">
                  {t("vocabulary.reviewLists.words")} ({editWords.length})
                </label>
                <div className="border rounded-md overflow-hidden max-h-64 min-h-0 overflow-y-auto">
                  <div className="divide-y">
                    {editWords.map((w, i) => (
                      <div
                        key={`${w.word}-${i}`}
                        className="flex items-center gap-2 text-sm py-2 px-3 hover:bg-muted min-w-0"
                      >
                        <span className="font-medium shrink-0">{w.word}</span>
                        <EntryTypeBadge entryType={entryTypeOf(w)} />
                        <span className="text-muted-foreground truncate min-w-0 flex-1">
                          {w.chineseDefinition}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() => handleEditRemoveWord(i)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                    {editWords.length === 0 && (
                      <div className="text-center py-6 text-muted-foreground text-sm">
                        {t("vocabulary.reviewLists.noWords")}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col">
                <label className="text-sm font-medium text-muted-foreground mb-1">
                  {t("vocabulary.reviewLists.addItems")}
                </label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    value={addSearch}
                    onChange={(e) => setAddSearch(e.target.value)}
                    placeholder={t("vocabulary.reviewLists.addSearchPlaceholder")}
                    className="pl-8"
                  />
                </div>
                {addQuery !== "" && (
                  <div className="border rounded-md mt-2 max-h-40 min-h-0 overflow-y-auto">
                    <div className="divide-y">
                      {addResults.map((w) => (
                        <div
                          key={w.id}
                          className="flex items-center gap-2 text-sm py-2 px-3 hover:bg-muted min-w-0"
                        >
                          <span className="font-medium shrink-0">{w.word}</span>
                          <EntryTypeBadge
                            entryType={
                              w.entryType ??
                              (w.word.trim().includes(" ") ? "phrase" : "word")
                            }
                          />
                          <span className="text-muted-foreground truncate min-w-0 flex-1">
                            {w.chineseDefinition || w.englishDefinition}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0 text-muted-foreground hover:text-primary"
                            title={t("vocabulary.reviewLists.addToList")}
                            onClick={() => handleEditAddWord(w)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))}
                      {addResults.length === 0 && (
                        <div className="text-center py-4 text-muted-foreground text-sm">
                          {t("vocabulary.reviewLists.noMatches")}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditOpen(false)}
              disabled={editSaving}
            >
              {t("share.close")}
            </Button>
            <Button
              onClick={handleEditSave}
              disabled={
                editSaving || editLoading || !editName.trim() || editWords.length === 0
              }
            >
              {editSaving
                ? t("vocabulary.reviewLists.saving")
                : t("vocabulary.reviewLists.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default ReviewListsTab;
