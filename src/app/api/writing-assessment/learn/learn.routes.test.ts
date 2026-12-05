import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

// The real route handlers with a mocked session and data layer: who may call
// what, and that nothing reaches the data layer when they may not.

let session: { user?: { id: string; role: string } } | null = null;
vi.mock("@/auth", () => ({ auth: async () => session }));

const lib = vi.hoisted(() => ({
  startSession: vi.fn(),
  listSessions: vi.fn(async () => []),
  getSession: vi.fn(async () => null),
  getSessionForReview: vi.fn(async () => null),
  syncSession: vi.fn(async () => null),
  deleteSession: vi.fn(async () => false),
  getOwnDashboard: vi.fn(async () => ({})),
  getStaffDashboard: vi.fn(async () => ({})),
  listEvents: vi.fn(async () => ({ rows: [], total: 0 })),
  listStaffSessions: vi.fn(async () => ({ rows: [], total: 0 })),
  getStaffSession: vi.fn(async () => null),
  deleteStaffSession: vi.fn(async () => false),
  staffMergeUnitContent: vi.fn(
    async (): Promise<{ ok: boolean; reason?: string }> => ({ ok: true }),
  ),
  START_ERRORS: {
    "essay-not-found": { status: 404, error: "Essay not found" },
    "essay-not-checked": { status: 409, error: "Check the essay before learning from it." },
    "no-mistakes": { status: 409, error: "The essay has no mistakes in the chosen categories." },
    limit: { status: 409, error: "Learning session limit reached. Delete an old one first." },
  },
}));
vi.mock("@/lib/language-check-learn", async () => ({
  ...lib,
  LearnValidationError: class extends Error {},
  safeTimeZone: (tz?: string) => tz || "UTC",
}));
vi.mock("@/lib/language-check", () => ({
  isStaffRole: (r?: string | null) => r === "teacher" || r === "admin" || r === "super-admin",
  resolveStaffScope: async (role: string, id: string) =>
    role === "teacher" ? { kind: "teacher", teacherId: id } : role === "super-admin" ? { kind: "all" } : null,
}));

import { GET as listGET, POST as startPOST } from "./route";
import { PATCH, DELETE } from "./[id]/route";
import { GET as reviewGET } from "./[id]/review/route";
import { GET as exportGET } from "./[id]/export/route";
import { GET as dashboardGET } from "./dashboard/route";
import { GET as staffDashboardGET } from "./staff/dashboard/route";
import { GET as staffActivityGET } from "./staff/activity/route";
import { GET as staffSessionsGET } from "./staff/sessions/route";
import { GET as staffSessionGET, DELETE as staffSessionDELETE, PUT as staffUnitPUT } from "./staff/sessions/[id]/route";

const req = (query = "", body?: unknown) =>
  ({ nextUrl: new URL(`http://x/api?${query}`), json: async () => body }) as unknown as NextRequest;
const ctx = { params: Promise.resolve({ id: "s1" }) };

beforeEach(() => {
  session = null;
  Object.values(lib).forEach((f) => {
    if (typeof f === "function") f.mockClear();
  });
});

describe("learning routes", () => {
  it("everything needs a signed-in user", async () => {
    expect((await listGET()).status).toBe(401);
    expect((await startPOST(req("", {}) as unknown as Request)).status).toBe(401);
    expect((await PATCH(req("", {}), ctx)).status).toBe(401);
    expect((await DELETE(req(), ctx)).status).toBe(401);
    expect((await dashboardGET(req())).status).toBe(401);
    expect((await staffDashboardGET(req())).status).toBe(401);
    expect((await staffSessionDELETE(req(), ctx)).status).toBe(401);
    expect(lib.listSessions).not.toHaveBeenCalled();
  });

  it("students are refused every staff route and the data layer is never reached", async () => {
    session = { user: { id: "stu", role: "student" } };
    for (const res of [
      await staffDashboardGET(req()),
      await staffActivityGET(req()),
      await staffSessionsGET(req()),
      await staffSessionGET(req(), ctx),
      await staffSessionDELETE(req(), ctx),
    ]) {
      expect(res.status).toBe(403);
    }
    expect(lib.getStaffDashboard).not.toHaveBeenCalled();
    expect(lib.listEvents).not.toHaveBeenCalled();
    expect(lib.getStaffSession).not.toHaveBeenCalled();
    expect(lib.deleteStaffSession).not.toHaveBeenCalled();
  });

  it("a teacher gets their class scope; an admin without a resolvable scope is refused", async () => {
    session = { user: { id: "t1", role: "teacher" } };
    await staffDashboardGET(req("range=7&tz=Asia/Hong_Kong&userId=u9"));
    expect(lib.getStaffDashboard).toHaveBeenCalledWith(
      { kind: "teacher", teacherId: "t1" },
      expect.objectContaining({ range: 7, timeZone: "Asia/Hong_Kong", userId: "u9" }),
    );
    session = { user: { id: "a1", role: "admin" } };
    expect((await staffSessionsGET(req())).status).toBe(403);
  });

  it("mine=1 (My Classes) resolves to the caller's id as mineTeacherId", async () => {
    session = { user: { id: "t1", role: "teacher" } };
    await staffDashboardGET(req("range=30&mine=1"));
    expect(lib.getStaffDashboard).toHaveBeenCalledWith(
      { kind: "teacher", teacherId: "t1" },
      expect.objectContaining({ mineTeacherId: "t1" }),
    );
    await staffSessionsGET(req("mine=1"));
    expect(lib.listStaffSessions).toHaveBeenCalledWith(
      { kind: "teacher", teacherId: "t1" },
      expect.objectContaining({ mineTeacherId: "t1" }),
    );
    await staffActivityGET(req("mine=1"));
    expect(lib.listEvents).toHaveBeenCalledWith(
      { kind: "teacher", teacherId: "t1" },
      expect.objectContaining({ mineTeacherId: "t1" }),
    );
  });

  it("staff DELETE deletes inside the caller's scope and maps a miss to 404", async () => {
    session = { user: { id: "t1", role: "teacher" } };
    lib.deleteStaffSession.mockResolvedValueOnce(true);
    expect((await staffSessionDELETE(req(), ctx)).status).toBe(200);
    expect(lib.deleteStaffSession).toHaveBeenCalledWith({ kind: "teacher", teacherId: "t1" }, "s1");
    // The scope is applied inside the delete: out of scope = 404, like a miss.
    expect((await staffSessionDELETE(req(), ctx)).status).toBe(404);
  });

  it("the learner's own dashboard/activity ignore any user id in the query", async () => {
    session = { user: { id: "me", role: "student" } };
    await dashboardGET(req("range=30&userId=someone-else"));
    expect(lib.getOwnDashboard).toHaveBeenCalledWith("me", expect.objectContaining({ range: 30 }));
  });

  it("rejects invalid ranges and bodies with 400 before touching data", async () => {
    session = { user: { id: "me", role: "student" } };
    expect((await dashboardGET(req("range=13"))).status).toBe(400);
    const start = (body: unknown) => startPOST({ json: async () => body } as unknown as Request);
    expect((await start({ essayId: "e", categories: [], age: 15 })).status).toBe(400);
    expect((await PATCH({ json: async () => ({ events: [{ type: "quiz_completed", key: "k" }] }) } as unknown as NextRequest, ctx)).status).toBe(400);
    expect(lib.syncSession).not.toHaveBeenCalled();
  });

  it("the history view needs a user, only reads the caller's own sessions, and 404s otherwise", async () => {
    expect((await reviewGET(req(), ctx)).status).toBe(401);
    session = { user: { id: "me", role: "teacher" } };
    expect((await reviewGET(req(), ctx)).status).toBe(404);
    expect(lib.getSessionForReview).toHaveBeenCalledWith("me", "s1");
    expect(lib.getStaffSession).not.toHaveBeenCalled();
  });

  it("maps a missing session to 404 and a start refusal to 409", async () => {
    session = { user: { id: "me", role: "student" } };
    expect((await PATCH({ json: async () => ({}) } as unknown as NextRequest, ctx)).status).toBe(404);
    expect((await DELETE(req(), ctx)).status).toBe(404);
    lib.startSession.mockResolvedValueOnce({ ok: false, reason: "essay-not-checked" });
    const res = await startPOST({ json: async () => ({ essayId: "e", categories: ["tense"], age: 15 }) } as unknown as Request);
    expect(res.status).toBe(409);
  });
});

describe("staff unit-content PUT (pre-generation)", () => {
  const put = (body: unknown) =>
    staffUnitPUT({ json: async () => body } as unknown as NextRequest, ctx);

  it("needs a signed-in staff user", async () => {
    expect((await put({ category: "tense" })).status).toBe(401);
    session = { user: { id: "stu", role: "student" } };
    expect((await put({ category: "tense" })).status).toBe(403);
    expect(lib.staffMergeUnitContent).not.toHaveBeenCalled();
  });

  it("rejects a body without a category before touching data", async () => {
    session = { user: { id: "t", role: "teacher" } };
    expect((await put({})).status).toBe(400);
    expect(lib.staffMergeUnitContent).not.toHaveBeenCalled();
  });

  it("merges content for an in-scope session and STRIPS progress fields", async () => {
    session = { user: { id: "t", role: "teacher" } };
    const res = await put({ category: "tense", lessonSeen: true, quizResults: { x: { answer: "a", score: 1, correct: true } } });
    expect(res.status).toBe(200);
    // Scope + id go straight through; the payload carries CONTENT only —
    // progress keys are stripped by the schema, never merged.
    expect(lib.staffMergeUnitContent).toHaveBeenCalledWith(
      { kind: "teacher", teacherId: "t" },
      "s1",
      { category: "tense" },
    );
  });

  it("404 for a missing or out-of-scope session, 400 for a foreign category", async () => {
    session = { user: { id: "t", role: "teacher" } };
    lib.staffMergeUnitContent.mockResolvedValueOnce({ ok: false, reason: "session-not-found" });
    expect((await put({ category: "tense" })).status).toBe(404);
    lib.staffMergeUnitContent.mockResolvedValueOnce({ ok: false, reason: "unknown-category" });
    expect((await put({ category: "tense" })).status).toBe(400);
  });
});

describe("export route", () => {
  const stored = (status: "in_progress" | "completed") => ({
    session: { id: "s1", status, units: [] },
    rounds: [],
  });

  it("needs a signed-in user", async () => {
    expect((await exportGET(req(), ctx)).status).toBe(401);
    expect(lib.getSession).not.toHaveBeenCalled();
  });

  it("a learner may export only a completed session", async () => {
    session = { user: { id: "stu", role: "student" } };
    lib.getSession.mockResolvedValueOnce(stored("in_progress") as never);
    expect((await exportGET(req(), ctx)).status).toBe(403);

    lib.getSession.mockResolvedValueOnce(stored("completed") as never);
    const ok = await exportGET(req(), ctx);
    expect(ok.status).toBe(200);
    expect((await ok.json()).session.id).toBe("s1");
    expect(lib.getSession).toHaveBeenCalledWith("stu", "s1");
  });

  it("staff may export their own session whether or not it is finished", async () => {
    for (const role of ["teacher", "admin", "super-admin"]) {
      session = { user: { id: "t1", role } };
      lib.getSession.mockResolvedValueOnce(stored("in_progress") as never);
      expect((await exportGET(req(), ctx)).status).toBe(200);
    }
  });

  it("is 404 for a session that is not theirs", async () => {
    session = { user: { id: "stu", role: "student" } };
    expect((await exportGET(req(), ctx)).status).toBe(404);
  });
});
