-- Record the class(es) explicitly picked in the create/edit assignment
-- dialogs (assignments.class_ids). Two classes can share the same students
-- (or one can contain the other), so deriving the roster label purely from
-- the student-id set is ambiguous — the card could show "S2 · RS · 2A" for
-- an assignment the teacher built from "S2 · Science · A". Storing the
-- picked class ids makes the label authoritative; the student-id set
-- matching stays as the fallback for legacy rows (empty class_ids) and
-- preset-based rosters.
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS class_ids JSONB NOT NULL DEFAULT '[]';
