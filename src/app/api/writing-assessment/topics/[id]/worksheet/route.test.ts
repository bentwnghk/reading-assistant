import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { RAW, RAW_BRIEF, SETTINGS, TASK } from "@/utils/prewriting.fixture";

let role: string | null = "teacher";
let topicVisible = true;
let saveResult: number | null = 200;
const saved: unknown[][] = [];

vi.mock("@/auth", () => ({ auth: async () => (role ? { user: { id: "u1", role } } : null) }));
vi.mock("@/lib/language-check-topics", () => ({
  getTopic: async (_viewer: unknown, id: string) => (topicVisible ? { id, title: "T" } : null),
}));
vi.mock("@/lib/language-check-topic-worksheet", () => ({
  getTopicWorksheet: async () => ({ worksheet: {}, savedAt: 150, savedBy: "Ms Chan" }),
  saveTopicWorksheet: async (...args: unknown[]) => {
    saved.push(args);
    return saveResult;
  },
}));

import { GET, PUT } from "./route";

const ctx = { params: Promise.resolve({ id: "t1" }) };
const worksheet = {
  settings: SETTINGS,
  task: TASK,
  brief: RAW_BRIEF,
  sections: { ...RAW, plan: null },
  model: "m",
  generatedAt: 1,
};
const put = (body: unknown) =>
  PUT(new Request("http://x", { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }) as NextRequest, ctx);

beforeEach(() => {
  role = "teacher";
  topicVisible = true;
  saveResult = 200;
  saved.length = 0;
});

describe("/topics/[id]/worksheet", () => {
  it("refuses signed-out users, students and topics outside the caller's library", async () => {
    role = null;
    expect((await GET({} as NextRequest, ctx)).status).toBe(401);
    role = "student";
    expect((await GET({} as NextRequest, ctx)).status).toBe(403);
    expect((await put({ worksheet, expected: null })).status).toBe(403);
    role = "teacher";
    topicVisible = false;
    expect((await GET({} as NextRequest, ctx)).status).toBe(404);
    expect((await put({ worksheet, expected: null })).status).toBe(404);
    expect(saved).toHaveLength(0);
  });

  it("saves a valid worksheet, also with a missing section", async () => {
    const res = await put({ worksheet, expected: 100 });
    expect(await res.json()).toEqual({ savedAt: 200 });
    expect(saved[0][0]).toBe("t1");
    expect(saved[0][3]).toBe(100);
  });

  it("rejects malformed bodies", async () => {
    expect((await put("{")).status).toBe(400);
    expect((await put({ worksheet: { ...worksheet, brief: {} }, expected: null })).status).toBe(400);
    expect((await put("x".repeat(300_001))).status).toBe(413);
  });

  it("reports the current revision when a colleague saved first", async () => {
    saveResult = null;
    const res = await put({ worksheet, expected: 100 });
    expect(res.status).toBe(409);
    expect((await res.json()).savedAt).toBe(150);
  });
});
