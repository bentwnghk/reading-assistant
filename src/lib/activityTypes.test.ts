// @vitest-environment node
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { ACTIVITY_TYPES } from "./activity";
import { ACHIEVEMENT_CONFIG } from "./achievements";

/**
 * Schema-vs-code guards for the activity_logs / user_achievements CHECK
 * constraints in scripts/init-db.sql.
 *
 * A new activity type that is added to ACTIVITY_TYPES (and accepted by the
 * /api/activity zod enum) but missing from the DB CHECK constraint fails at
 * INSERT time — and because logActivity() treats DB errors as non-fatal, the
 * failure is silent: the activity never reaches weekly_stats, the leaderboard,
 * My Stats or the achievements counters. (This is exactly how
 * 'grammar_galaxy_complete' went missing until the constraint was rebuilt.)
 */

const root = process.cwd();
const initDb = fs.readFileSync(path.join(root, "scripts/init-db.sql"), "utf8");

/** Quoted values inside the CHECK (...) of a CREATE TABLE block. */
function checkValues(sql: string, table: string): string[] {
  const start = sql.indexOf(`CREATE TABLE ${table}`);
  expect(start).toBeGreaterThan(-1);
  const end = sql.indexOf("\n);", start);
  const block = sql.slice(start, end);
  const checkIdx = block.indexOf("CHECK");
  expect(checkIdx).toBeGreaterThan(-1);
  return [...block.slice(checkIdx).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
}

describe("activity_logs.activity_type CHECK ↔ ACTIVITY_TYPES", () => {
  it("accepts every activity type the code can emit (init-db.sql)", () => {
    const dbTypes = new Set(checkValues(initDb, "activity_logs"));
    const missing = ACTIVITY_TYPES.filter((t) => !dbTypes.has(t));
    expect(missing).toEqual([]);
  });

  it("has no stale activity types the code no longer knows", () => {
    const dbTypes = checkValues(initDb, "activity_logs");
    const codeTypes = new Set<string>(ACTIVITY_TYPES);
    expect(dbTypes.filter((t) => !codeTypes.has(t))).toEqual([]);
  });
});

describe("user_achievements.achievement_type CHECK ↔ ACHIEVEMENT_CONFIG", () => {
  it("accepts every achievement type in the config", () => {
    const dbTypes = new Set(checkValues(initDb, "user_achievements"));
    const missing = Object.keys(ACHIEVEMENT_CONFIG).filter((t) => !dbTypes.has(t));
    expect(missing).toEqual([]);
  });
});

describe("grammar galaxy migration", () => {
  it("rebuilds the activity_logs CHECK with grammar_galaxy_complete", () => {
    const sql = fs.readFileSync(
      path.join(root, "scripts/add-grammar-galaxy-game.sql"),
      "utf8",
    );
    expect(sql).toMatch(/DROP CONSTRAINT IF EXISTS activity_logs_activity_type_check/);
    expect(sql).toMatch(/ADD CONSTRAINT activity_logs_activity_type_check/);
    expect(sql).toContain("'grammar_galaxy_complete'");
    // The rebuilt constraint must keep every existing type (no accidental drop).
    const rebuilt = new Set(
      [...sql.slice(sql.indexOf("ADD CONSTRAINT activity_logs_activity_type_check")).matchAll(/'([a-z_]+)'/g)].map(
        (m) => m[1],
      ),
    );
    expect(ACTIVITY_TYPES.filter((t) => !rebuilt.has(t))).toEqual([]);
  });
});
