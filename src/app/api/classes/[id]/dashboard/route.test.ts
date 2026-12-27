import { describe, it, expect, vi, beforeEach } from "vitest";

// Assignment-linked review sessions must follow the SAME teacher-visibility
// rule as the working-copy sessions themselves: getReviewSessionsForUsers
// receives the viewer id exactly where session visibility applies
// ("mine" and teacher scopes) and undefined for admin school-wide /
// all-schools aggregates, which apply no session filter at all.

let role: string | null = "teacher";
const sessionRow = { userId: "student-1" };

vi.mock("@/auth", () => ({
  auth: async () => (role ? { user: { id: "u-1", role } } : null),
}));

vi.mock("@/lib/users", () => ({
  getTeacherDashboardData: async () => [sessionRow],
  getTeacherDashboardDataForClasses: async () => [sessionRow],
  getTeacherDashboardDataForSchool: async () => [sessionRow],
  getTeacherDashboardDataAllSchools: async () => [sessionRow],
  canAccessClass: async () => true,
  getClassesForTeacher: async () => [{ id: "class-1", name: "English Gp2", teacherId: "u-1" }],
  getSchoolForUser: async () => "school-1",
}));

const reviewCalls: unknown[][] = [];
vi.mock("@/lib/vocabulary", () => ({
  getReviewSessionsForUsers: async (...args: unknown[]) => {
    reviewCalls.push(args);
    return [];
  },
  getVocabularyCountsForUsers: async () => new Map(),
}));
vi.mock("@/lib/daily-word", () => ({
  getDailyWordLearnedDays: async () => [],
}));
vi.mock("@/lib/skill-profile", () => ({
  getSkillAveragesForUsers: async () => [],
}));

import { GET } from "./route";

function call(id: string) {
  return GET(new Request(`http://localhost/api/classes/${id}/dashboard`), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  reviewCalls.length = 0;
});

describe("GET /api/classes/[id]/dashboard — review-session visibility", () => {
  it("403s non-staff roles before any query", async () => {
    role = "student";
    const res = await call("all");
    expect(res.status).toBe(403);
    expect(reviewCalls).toHaveLength(0);
  });

  it("admin 'mine' scopes review sessions to the viewer", async () => {
    role = "admin";
    await call("mine");
    expect(reviewCalls[0]).toEqual([["student-1"], "u-1"]);
  });

  it("teacher 'all' scopes review sessions to the viewer", async () => {
    role = "teacher";
    await call("all");
    expect(reviewCalls[0]).toEqual([["student-1"], "u-1"]);
  });

  it("teacher single-class scope scopes review sessions to the viewer", async () => {
    role = "teacher";
    await call("class-1");
    expect(reviewCalls[0]).toEqual([["student-1"], "u-1"]);
  });

  it("admin 'all' (school-wide) applies no review-session filter", async () => {
    role = "admin";
    await call("all");
    expect(reviewCalls[0]).toEqual([["student-1"], undefined]);
  });

  it("admin single-class scope applies no review-session filter", async () => {
    role = "admin";
    await call("class-1");
    expect(reviewCalls[0]).toEqual([["student-1"], undefined]);
  });

  it("super-admin 'all' (all schools) applies no review-session filter", async () => {
    role = "super-admin";
    await call("all");
    expect(reviewCalls[0]).toEqual([["student-1"], undefined]);
  });
});
