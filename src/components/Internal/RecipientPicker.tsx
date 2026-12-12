"use client"

import { useId, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { Building2, ChevronDown, Search } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { formatClassLabel } from "@/components/Internal/ClassCombobox"
import { cn } from "@/utils/style"
import type { ShareTargetGroup } from "@/lib/shared-sessions"

interface RecipientPickerProps {
  groups: ShareTargetGroup[]
  selectedIds: Set<string>
  onChange: (next: Set<string>) => void
  searchPlaceholder?: string
  selectAllLabel?: string
  deselectAllLabel?: string
  /**
   * Classes on the scroll container (default: max-h-64). Ignored by the
   * outermost element when `nestedScroll` is set — pass the cap here for
   * the inner list.
   */
  listClassName?: string
  /**
   * Render the list as a plain `overflow-y-auto` div instead of a Radix
   * ScrollArea. Use when the picker is nested inside another scrollable
   * container (e.g. a scrolling dialog form): a Radix ScrollArea nested
   * in a plain scroller does not receive touch gestures on mobile, while
   * plain-div-in-plain-div works.
   */
  nestedScroll?: boolean
  /**
   * Explicitly picked class ids (assignment dialogs). When provided, group
   * checkboxes render from this set — "the roster is based on this class" —
   * instead of deriving checked from membership coverage. Two classes can
   * share the same students (identical or subset membership): derived
   * checkboxes would render all of them checked from the same student ids,
   * and the roster label could not tell WHICH class was actually chosen.
   * The per-group count text still shows real coverage.
   */
  pickedGroupKeys?: Set<string>
  /**
   * Picked-mode group toggle. The picker updates the selection here (add
   * the class's members; on un-pick remove only the members no remaining
   * pick covers, so identical memberships don't wipe each other) and
   * reports the new pick set.
   */
  onPickedGroupKeysChange?: (next: Set<string>) => void
}

const groupKey = (g: ShareTargetGroup) => g.classId || g.label

/**
 * Plain-scroll variant used when the picker is nested inside another
 * scrollable container (see `nestedScroll` prop).
 */
function PlainScrollList({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return <div className={cn("overflow-y-auto", className)}>{children}</div>
}

/**
 * Searchable, collapsible recipient picker for share/assign dialogs.
 *
 * Renders school blocks (when groups span schools) → collapsible class groups
 * (select-all per group, subject/form context, selected counts) → student rows.
 * Groups auto-collapse when there are many; searching expands matching groups.
 * A student in multiple classes appears in each group; the selectedIds Set
 * dedupes them.
 */
export function RecipientPicker({
  groups,
  selectedIds,
  onChange,
  searchPlaceholder,
  selectAllLabel,
  deselectAllLabel,
  listClassName = "max-h-64",
  nestedScroll = false,
  pickedGroupKeys,
  onPickedGroupKeysChange,
}: RecipientPickerProps) {
  const { t } = useTranslation()
  const idPrefix = useId()
  const [search, setSearch] = useState("")
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const hasSchools = groups.some((g) => g.schoolId)

  const filteredGroups = useMemo(() => {
    if (!search.trim()) return groups
    const q = search.toLowerCase()
    return groups
      .map((g) => ({
        ...g,
        users: g.users.filter(
          (u) =>
            u.name?.toLowerCase().includes(q) ||
            u.email?.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.users.length > 0)
  }, [groups, search])

  const searching = search.trim().length > 0

  // Picked mode (assignment dialogs): group checkboxes reflect the explicit
  // class pick instead of derived membership coverage — see pickedGroupKeys.
  const pickedMode = pickedGroupKeys !== undefined

  const groupedBySchool = useMemo(() => {
    if (!hasSchools) {
      return [{ schoolId: undefined, schoolName: undefined, groups: filteredGroups }]
    }
    const map = new Map<string | undefined, typeof filteredGroups>()
    for (const g of filteredGroups) {
      if (!map.has(g.schoolId)) map.set(g.schoolId, [])
      map.get(g.schoolId)!.push(g)
    }
    return [...map.entries()].map(([schoolId, schoolGroups]) => ({
      schoolId,
      schoolName: schoolGroups[0]?.schoolName,
      groups: schoolGroups,
    }))
  }, [filteredGroups, hasSchools])

  const allFilteredIds = useMemo(
    () => new Set(filteredGroups.flatMap((g) => g.users.map((u) => u.id))),
    [filteredGroups],
  )

  const allSelected =
    allFilteredIds.size > 0 &&
    [...allFilteredIds].every((id) => selectedIds.has(id))

  // Collapse by default once the group list gets long; searching overrides.
  const defaultCollapsed = groups.length > 8

  const toggleUser = (userId: string) => {
    const next = new Set(selectedIds)
    if (next.has(userId)) next.delete(userId)
    else next.add(userId)
    // Picked classes survive per-student fine-tuning: the pick records which
    // class the roster is based on, individual checkboxes own membership.
    onChange(next)
  }

  const toggleGroup = (userIds: string[]) => {
    const next = new Set(selectedIds)
    const allSelectedInGroup = userIds.every((id) => next.has(id))
    if (allSelectedInGroup) userIds.forEach((id) => next.delete(id))
    else userIds.forEach((id) => next.add(id))
    onChange(next)
  }

  /**
   * Picked-mode group toggle: the checkbox tracks the explicit class pick,
   * not derived membership. Checking adds the class's members; un-checking
   * drops the pick and removes only the members no remaining pick covers —
   * un-checking one of two identical classes keeps the shared students
   * selected under the other pick.
   */
  const togglePickedGroup = (group: ShareTargetGroup) => {
    const key = groupKey(group)
    const nextPicked = new Set(pickedGroupKeys)
    const nextSelection = new Set(selectedIds)
    if (nextPicked.has(key)) {
      nextPicked.delete(key)
      const covered = new Set(
        groups
          .filter((g) => nextPicked.has(groupKey(g)))
          .flatMap((g) => g.users.map((u) => u.id)),
      )
      for (const u of group.users) {
        if (!covered.has(u.id)) nextSelection.delete(u.id)
      }
    } else {
      nextPicked.add(key)
      for (const u of group.users) nextSelection.add(u.id)
    }
    onChange(nextSelection)
    onPickedGroupKeysChange?.(nextPicked)
  }

  const toggleAll = () => {
    // A wholesale replace isn't a class pick — clear the attribution.
    onPickedGroupKeysChange?.(new Set())
    if (allSelected) onChange(new Set())
    else onChange(allFilteredIds)
  }

  const isExpanded = (key: string) =>
    searching ? true : !(collapsed[key] ?? defaultCollapsed)

  // Plain div when nested in another scroller (mobile touch gestures);
  // Radix ScrollArea otherwise.
  const ListContainer = nestedScroll ? PlainScrollList : ScrollArea

  return (
    <>
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={searchPlaceholder ?? t("share.searchUsers")}
          className="w-full rounded-md border bg-background pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {filteredGroups.length > 1 && (
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${idPrefix}-select-all`}
            checked={allSelected}
            onCheckedChange={toggleAll}
          />
          <label
            htmlFor={`${idPrefix}-select-all`}
            className="text-sm cursor-pointer select-none"
          >
            {allSelected
              ? deselectAllLabel ?? t("share.deselectAll")
              : selectAllLabel ?? t("share.selectAll")}
            <span className="ml-2 text-muted-foreground">
              ({selectedIds.size})
            </span>
          </label>
        </div>
      )}

      <ListContainer className={listClassName}>
        <div className="space-y-4 pr-3">
          {filteredGroups.length === 0 && (
            <div className="text-center py-6 text-sm text-muted-foreground">
              {t("share.noMatches")}
            </div>
          )}
          {groupedBySchool.map((schoolBlock) => (
            <div key={schoolBlock.schoolId ?? "__none__"}>
              {hasSchools && (
                <div className="flex items-center gap-2 mb-2 pb-1 border-b">
                  <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-sm font-semibold">
                    {schoolBlock.schoolName || "Other"}
                  </span>
                </div>
              )}
              <div className="space-y-1">
                {schoolBlock.groups.map((group) => {
                  const key = groupKey(group)
                  const userIds = group.users.map((u) => u.id)
                  const selectedCount = userIds.filter((id) =>
                    selectedIds.has(id),
                  ).length
                  const groupAllSelected = userIds.every((id) =>
                    selectedIds.has(id),
                  )
                  const groupSomeSelected =
                    selectedCount > 0 && !groupAllSelected
                  const open = isExpanded(key)

                  return (
                    <div key={key}>
                      <div className="flex items-center gap-2 py-1">
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() =>
                            setCollapsed((prev) => ({
                              ...prev,
                              [key]: open,
                            }))
                          }
                          className="flex flex-1 items-center gap-1.5 min-w-0 text-left cursor-pointer"
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`}
                          />
                          <span className="text-sm font-medium truncate">
                            {group.classId
                              ? formatClassLabel({
                                  name: group.className || group.label,
                                  subjectName: group.subjectName,
                                  gradeName: group.gradeName,
                                })
                              : group.label === "Staff"
                                ? t("share.staffGroup")
                                : group.label === "Teachers"
                                  ? t("share.teachersGroup")
                                  : group.label}
                          </span>
                          <span className="text-xs text-muted-foreground shrink-0">
                            {selectedCount > 0 ? `${selectedCount}/` : ""}
                            {userIds.length}
                          </span>
                        </button>
                        <Checkbox
                          id={`${idPrefix}-group-${key}`}
                          checked={
                            pickedMode
                              ? pickedGroupKeys!.has(key)
                              : groupAllSelected
                                ? true
                                : groupSomeSelected
                                  ? "indeterminate"
                                  : false
                          }
                          onCheckedChange={() =>
                            pickedMode ? togglePickedGroup(group) : toggleGroup(userIds)
                          }
                        />
                      </div>
                      {open && (
                        <div className="space-y-1 ml-5">
                          {group.users.map((user) => (
                            <div
                              key={user.id}
                              className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted"
                            >
                              <Checkbox
                                id={`${idPrefix}-user-${user.id}`}
                                checked={selectedIds.has(user.id)}
                                onCheckedChange={() => toggleUser(user.id)}
                              />
                              <label
                                htmlFor={`${idPrefix}-user-${user.id}`}
                                className="text-sm cursor-pointer select-none flex-1 min-w-0"
                              >
                                <span className="truncate block">
                                  {user.name || user.email || user.id}
                                </span>
                                {user.email && user.name && (
                                  <span className="block text-xs text-muted-foreground truncate">
                                    {user.email}
                                  </span>
                                )}
                              </label>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </ListContainer>
    </>
  )
}
