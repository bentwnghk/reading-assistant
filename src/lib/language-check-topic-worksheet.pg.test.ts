// @vitest-environment node
import { readFileSync } from "fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Real-Postgres test; needs `npm i --no-save @electric-sql/pglite`, otherwise skipped.
type Db = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
  exec: (sql: string) => Promise<unknown>;
};
let db: Db = undefined as unknown as Db;
let pgliteMissing = false;
try {
  const moduleName = "@electric-sql/pglite";
  const { PGlite } = await import(/* @vite-ignore */ moduleName);
  db = new PGlite() as Db;
} catch {
  pgliteMissing = true;
}
vi.mock("@/lib/db", () => ({
  getPool: () => ({ query: (sql: string, values?: unknown[]) => db.query(sql, values) }),
}));

import { getTopicWorksheet, saveTopicWorksheet } from "@/lib/language-check-topic-worksheet";
import type { PrewritingWorksheet } from "@/utils/prewriting";

const sheet = (model: string) => ({ model }) as PrewritingWorksheet;

beforeAll(async () => {
  if (pgliteMissing) return;
  await db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT);
    CREATE TABLE language_check_topics (id TEXT PRIMARY KEY);
    INSERT INTO users VALUES ('u1', 'Ms Chan'), ('u2', 'Mr Lee');
    INSERT INTO language_check_topics VALUES ('t1');
  `);
  const migration = readFileSync("scripts/add-language-check-topic-worksheets.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration);
});

describe.skipIf(pgliteMissing)("topic worksheet storage", () => {
  it("creates, replaces only from the latest revision, and goes with the topic", async () => {
    expect(await getTopicWorksheet("t1")).toBeNull();
    const first = await saveTopicWorksheet("t1", "u1", sheet("a"), null);
    expect(first).toBeTypeOf("number");
    expect(await saveTopicWorksheet("t1", "u2", sheet("b"), null)).toBeNull();
    const second = await saveTopicWorksheet("t1", "u2", sheet("c"), first);
    expect(second).toBeGreaterThan(first!);
    expect(await saveTopicWorksheet("t1", "u1", sheet("d"), first)).toBeNull();
    expect(await getTopicWorksheet("t1")).toEqual({ worksheet: { model: "c" }, savedAt: second, savedBy: "Mr Lee" });
    await db.query("DELETE FROM language_check_topics WHERE id = 't1'");
    expect(await getTopicWorksheet("t1")).toBeNull();
  });
});
