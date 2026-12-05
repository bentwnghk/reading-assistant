import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// Staff start a learn session FOR the essay owner: POST
// /api/writing-assessment/staff/[id]/learn must resolve the essay's OWNER,
// check the caller's staff scope against that student (same predicate as
// uploading for them), and only then delegate to startSession with the
// student as the session's user — never the staff member.

const queries: Array<{ sql: string; values: unknown[] }> = [];
let role: string | null = "teacher";
/** getEssayOwnerId result: does the essay exist at all? */
let essayExists = true;
/** canUploadForStudent result: is the owner an in-scope student? */
let inScope = true;

vi.mock("@/auth", () => ({
  auth: async () => (role ? { user: { id: "staff-1", role } } : null),
}));

vi.mock("@/lib/users", () => ({
  getSchoolForUser: async () => "school-1",
}));

vi.mock("@/lib/db", () => ({
  getPool: () => ({
    query: async (sql: string, values?: unknown[]) => {
      const flat = sql.replace(/\s+/g, " ").trim();
      queries.push({ sql: flat, values: values ?? [] });
      // getEssayOwnerId — the essay id is the only param.
      if (flat.startsWith("SELECT user_id FROM language_check_essays")) {
        return {
          rows: essayExists ? [{ user_id: "student-1" }] : [],
        };
      }
      // canUploadForStudent — scope + non-banned student predicate.
      if (flat.startsWith("SELECT 1 FROM users")) {
        return { rows: [], rowCount: inScope ? 1 : 0 };
      }
      return { rows: [], rowCount: 0 };
    },
  }),
}));

const startSession = vi.hoisted(() => vi.fn());

vi.mock("@/lib/language-check-learn", async () => {
  const actual = await vi.importActual<typeof import("@/lib/language-check-learn")>(
    "@/lib/language-check-learn",
  );
  return {
    ...actual,
    startSession,
  };
});

import { POST } from "./route";

const BODY = { categories: ["subject-verb-agreement"], age: 15 };

function call(body: unknown) {
  return {
    method: "POST",
    json: async () => body,
  } as unknown as NextRequest;
}

const ctx = () => ({ params: Promise.resolve({ id: "essay-1" }) });

beforeEach(() => {
  queries.length = 0;
  role = "teacher";
  essayExists = true;
  inScope = true;
  startSession.mockReset();
  startSession.mockResolvedValue({
    ok: true,
    session: { id: "learn-1" },
    resumed: false,
  });
});

const ownerQuery = () =>
  queries.find((q) => q.sql.startsWith("SELECT user_id FROM language_check_essays"))!;
const scopeQuery = () =>
  queries.find((q) => q.sql.startsWith("SELECT 1 FROM users"))!;

describe("POST /api/writing-assessment/staff/[id]/learn", () => {
  it("rejects anonymous callers", async () => {
    role = null;
    expect((await POST(call(BODY), ctx())).status).toBe(401);
    expect(queries).toHaveLength(0);
  });

  it("refuses students without touching the database", async () => {
    role = "student";
    expect((await POST(call(BODY), ctx())).status).toBe(403);
    expect(queries).toHaveLength(0);
  });

  it("rejects an invalid body before any query", async () => {
    const res = await POST(call({ categories: "nope" }), ctx());
    expect(res.status).toBe(400);
    expect(queries).toHaveLength(0);
  });

  it("missing essay: 404 and startSession never called", async () => {
    essayExists = false;
    const res = await POST(call(BODY), ctx());
    expect(res.status).toBe(404);
    expect(startSession).not.toHaveBeenCalled();
  });

  it("owner outside the caller's scope: 403 and startSession never called", async () => {
    inScope = false;
    const res = await POST(call(BODY), ctx());
    expect(res.status).toBe(403);
    expect(startSession).not.toHaveBeenCalled();
  });

  it("teacher in scope: starts the session FOR the owner, tagged with the staff starter", async () => {
    const res = await POST(call(BODY), ctx());
    expect(res.status).toBe(201);
    // The owner was resolved by id alone, then scope-checked as a student.
    expect(ownerQuery().values).toEqual(["essay-1"]);
    expect(scopeQuery().sql).toContain("uc.teacher_id = $1");
    expect(scopeQuery().values[0]).toBe("staff-1");
    expect(scopeQuery().values[1]).toBe("student-1");
    // The session belongs to the STUDENT, with the caller recorded as starter.
    expect(startSession).toHaveBeenCalledWith("student-1", {
      essayId: "essay-1",
      categories: BODY.categories,
      age: BODY.age,
      startedBy: "staff-1",
    });
  });

  it("resumed sessions answer 200", async () => {
    startSession.mockResolvedValue({
      ok: true,
      session: { id: "learn-1" },
      resumed: true,
    });
    const res = await POST(call(BODY), ctx());
    expect(res.status).toBe(200);
  });

  it("start failures map to their HTTP status", async () => {
    startSession.mockResolvedValue({ ok: false, reason: "limit" });
    expect((await POST(call(BODY), ctx())).status).toBe(409);
    startSession.mockResolvedValue({ ok: false, reason: "essay-not-found" });
    expect((await POST(call(BODY), ctx())).status).toBe(404);
  });

  it("admin scope narrows by school", async () => {
    role = "admin";
    const res = await POST(call(BODY), ctx());
    expect(res.status).toBe(201);
    expect(scopeQuery().sql).toContain("u.school_id = $1");
  });
});
