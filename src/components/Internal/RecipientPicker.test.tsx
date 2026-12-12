import React, { useState } from "react"
import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import { RecipientPicker } from "./RecipientPicker"
import type { ShareTarget, ShareTargetGroup } from "@/lib/shared-sessions"

// Regression tests for the class-overlap bug in the assignment dialogs:
// when two classes share the same students (identical membership) or one
// class's membership is a subset of another, deriving every group checkbox
// from the shared student-id set made ALL overlapping classes render
// checked, and the assignment's derived roster label could not tell WHICH
// class the teacher actually picked. The assignment dialogs therefore pass
// `pickedGroupKeys` — the checkbox then tracks the EXPLICIT class pick,
// while the count text keeps showing real membership coverage. The default
// (derived) mode is kept for the share dialogs.

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

// Vitest globals are off, so @testing-library's auto-cleanup never hooks in.
afterEach(() => {
  cleanup()
})

function student(id: string): ShareTarget {
  return { id, name: id, email: `${id}@school.example` }
}

/** Two classes with the exact same 2 students (RS · 2A and Science · A). */
const identicalClasses: ShareTargetGroup[] = [
  {
    classId: "class-rs",
    label: "S2 · RS · 2A",
    users: [student("s1"), student("s2")],
  },
  {
    classId: "class-sci",
    label: "S2 · Science · A",
    users: [student("s1"), student("s2")],
  },
]

/** English · A (2 students) is a subset of RS · 2A (3 students). */
const subsetClasses: ShareTargetGroup[] = [
  {
    classId: "class-rs",
    label: "S2 · RS · 2A",
    users: [student("s1"), student("s2"), student("s3")],
  },
  {
    classId: "class-eng",
    label: "S2 · English · A",
    users: [student("s1"), student("s2")],
  },
]

function groupCheckbox(container: HTMLElement, suffix: string): HTMLElement {
  const el = container.querySelector(`[id$="-${suffix}"]`)
  if (!el) throw new Error(`No checkbox with id suffix "${suffix}"`)
  return el as HTMLElement
}

/**
 * Harness holding the two state sets exactly like the assignment dialogs:
 * selection (student ids) + explicit class picks, with both mirrored into
 * the DOM so assertions can read them after each click.
 */
function Harness({ groups }: { groups: ShareTargetGroup[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [picked, setPicked] = useState<Set<string>>(new Set())
  return (
    <>
      <RecipientPicker
        groups={groups}
        selectedIds={selected}
        onChange={setSelected}
        pickedGroupKeys={picked}
        onPickedGroupKeysChange={setPicked}
      />
      <div data-testid="selected">{[...selected].sort().join(",")}</div>
      <div data-testid="picked">{[...picked].sort().join(",")}</div>
    </>
  )
}

describe("RecipientPicker picked-class mode (assignment dialogs)", () => {
  it("checking one of two identical classes leaves the other unchecked", () => {
    const { container } = render(<Harness groups={identicalClasses} />)

    fireEvent.click(groupCheckbox(container, "group-class-sci"))

    expect(groupCheckbox(container, "group-class-sci").getAttribute("aria-checked")).toBe(
      "true",
    )
    // The bug: the identical class used to derive checked from the same
    // shared student ids and render checked too.
    expect(groupCheckbox(container, "group-class-rs").getAttribute("aria-checked")).toBe(
      "false",
    )
    // Students are still selected (same members) and the pick is recorded.
    expect(screen.getByTestId("selected").textContent).toBe("s1,s2")
    expect(screen.getByTestId("picked").textContent).toBe("class-sci")
  })

  it("un-checking one of two picked identical classes keeps the shared students", () => {
    const { container } = render(<Harness groups={identicalClasses} />)

    fireEvent.click(groupCheckbox(container, "group-class-sci"))
    fireEvent.click(groupCheckbox(container, "group-class-rs"))
    expect(screen.getByTestId("picked").textContent).toBe("class-rs,class-sci")

    // Un-check RS: Science still covers the same students, so the roster
    // must not collapse — only the attribution is dropped.
    fireEvent.click(groupCheckbox(container, "group-class-rs"))
    expect(groupCheckbox(container, "group-class-rs").getAttribute("aria-checked")).toBe(
      "false",
    )
    expect(screen.getByTestId("selected").textContent).toBe("s1,s2")
    expect(screen.getByTestId("picked").textContent).toBe("class-sci")
  })

  it("un-checking the only picked class clears its members from the roster", () => {
    const { container } = render(<Harness groups={identicalClasses} />)

    fireEvent.click(groupCheckbox(container, "group-class-sci"))
    expect(screen.getByTestId("selected").textContent).toBe("s1,s2")
    fireEvent.click(groupCheckbox(container, "group-class-sci"))
    expect(screen.getByTestId("selected").textContent).toBe("")
    expect(screen.getByTestId("picked").textContent).toBe("")
  })

  it("a subset class is not auto-checked when the containing class is picked", () => {
    const { container } = render(<Harness groups={subsetClasses} />)

    fireEvent.click(groupCheckbox(container, "group-class-rs"))

    expect(groupCheckbox(container, "group-class-rs").getAttribute("aria-checked")).toBe(
      "true",
    )
    // English · A's 2 members are all selected (coverage count shows it),
    // but it was never picked.
    expect(groupCheckbox(container, "group-class-eng").getAttribute("aria-checked")).toBe(
      "false",
    )
    expect(screen.getByTestId("selected").textContent).toBe("s1,s2,s3")
  })

  it("coverage counts still reflect shared student selection", () => {
    const { container } = render(<Harness groups={identicalClasses} />)

    fireEvent.click(groupCheckbox(container, "group-class-sci"))

    // The unpicked twin shows "2/2": its students ARE covered, only the
    // pick differs.
    const countText = container
      .querySelector(`[id$="-group-class-rs"]`)
      ?.parentElement?.textContent
    expect(countText).toContain("2/2")
  })

  it("select-all clears the picks (a wholesale replace is not a class pick)", () => {
    const { container } = render(<Harness groups={identicalClasses} />)

    fireEvent.click(groupCheckbox(container, "group-class-sci"))
    fireEvent.click(groupCheckbox(container, "select-all"))

    expect(screen.getByTestId("picked").textContent).toBe("")
    expect(groupCheckbox(container, "group-class-sci").getAttribute("aria-checked")).toBe(
      "false",
    )
  })
})

describe("RecipientPicker default (derived) mode — consumers without picks", () => {
  it("checking a class still derives checked state from membership coverage", () => {
    const groups = identicalClasses
    function PlainHarness() {
      const [selected, setSelected] = useState<Set<string>>(new Set())
      return (
        <RecipientPicker
          groups={groups}
          selectedIds={selected}
          onChange={setSelected}
        />
      )
    }
    const { container } = render(<PlainHarness />)

    fireEvent.click(groupCheckbox(container, "group-class-sci"))

    // Derived mode intentionally keeps the membership semantics for any
    // consumer that doesn't track picks: all of the twin class's members
    // are selected, so its checkbox reads checked.
    expect(groupCheckbox(container, "group-class-rs").getAttribute("aria-checked")).toBe(
      "true",
    )
    expect(groupCheckbox(container, "group-class-sci").getAttribute("aria-checked")).toBe(
      "true",
    )
  })
})
