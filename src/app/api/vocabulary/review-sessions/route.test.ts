import { describe, it, expect, vi, beforeEach } from "vitest";

// POST /api/vocabulary/review-sessions — the readingSessionId the client
// sends (the reading session the round was played on) is passed through to
// createReviewSession, which resolves its assignment server-side from the
// caller's own row. Vocabulary-page / battle rounds omit it.

let uid: string | null = "student-1";

vi.mock("@/auth", () => ({
  auth: async () => (uid ? { user: { id: uid, role: "student" } } : null),
}));

const createCalls: unknown[][] = [];
vi.mock("@/lib/vocabulary", () => ({
  createReviewSession: async (...args: unknown[]) => {
    createCalls.push(args);
    return "rs-new";
  },
  getReviewSessions: async () => [],
  getReviewSessionDetail: async () => null,
  deleteReviewSession: async () => true,
}));

vi.mock("@/lib/users", () => ({
  canViewStudentVocabulary: async () => true,
}));

import { POST } from "./route";

const body = (extra: Record<string, unknown> = {}) => ({
  mode: "spelling",
  results: [{ word: "apple", correct: true, masteryBefore: 0, masteryAfter: 0 }],
  ...extra,
});

function post(payload: unknown) {
  return POST(
    new Request("http://localhost/api/vocabulary/review-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

beforeEach(() => {
  createCalls.length = 0;
});

describe("POST /api/vocabulary/review-sessions", () => {
  it("401s unauthenticated calls", async () => {
    uid = null;
    const res = await post(body());
    expect(res.status).toBe(401);
    expect(createCalls).toHaveLength(0);
  });

  it("rejects an invalid mode", async () => {
    uid = "student-1";
    const res = await post(body({ mode: "battle" }));
    expect(res.status).toBe(400);
    expect(createCalls).toHaveLength(0);
  });

  it("passes readingSessionId through to createReviewSession", async () => {
    uid = "student-1";
    const res = await post(body({ readingSessionId: "wc-1" }));
    expect(res.status).toBe(200);
    expect(createCalls[0]).toEqual([
      "student-1",
      "spelling",
      [{ word: "apple", correct: true, masteryBefore: 0, masteryAfter: 0 }],
      undefined,
      undefined, // entryType
      "wc-1",
    ]);
  });

  it("omitting readingSessionId stays valid (vocabulary page / battles)", async () => {
    uid = "student-1";
    const res = await post(body());
    expect(res.status).toBe(200);
    expect(createCalls[0][5]).toBeUndefined();
  });
});
