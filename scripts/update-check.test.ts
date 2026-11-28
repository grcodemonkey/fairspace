// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dataLossStatements, pullRequestBody, requiredEnvIn } from "./update-check";
import { REQUIRED_ENV } from "./vercel-build";

const none = { tag: "v2.0.0", migrations: [], workflows: [], newEnv: [] };

describe("dataLossStatements", () => {
  it("flags a dropped column", () => {
    const sql = 'ALTER TABLE "pages" ADD COLUMN "x" text;--> statement-breakpoint\nALTER TABLE "pages" DROP COLUMN "body";';
    expect(dataLossStatements(sql)).toEqual(['ALTER TABLE "pages" DROP COLUMN "body"']);
  });

  it.each([
    'ALTER TABLE "pages" RENAME COLUMN "a" TO "b"',
    'TRUNCATE "pages"',
    'DELETE FROM "pages" WHERE "id" = 1',
    'ALTER TABLE "pages" ALTER COLUMN "x" SET DATA TYPE integer',
    'ALTER TABLE "pages" ALTER COLUMN "x" TYPE integer',
    'DROP SCHEMA "old" CASCADE',
    'DROP TYPE "public"."role"',
    'DROP VIEW "recent"',
    'drop table "old"',
  ])("flags %s", (statement) => {
    expect(dataLossStatements(`CREATE TABLE "t" ();\n${statement};`)).toEqual([statement]);
  });

  it("ignores DROP in a comment", () => {
    expect(dataLossStatements('-- DROP TABLE "pages" was here\nCREATE TABLE "t" (); -- then DROP COLUMN')).toEqual([]);
  });

  it("reads past -- inside a string literal", () => {
    expect(dataLossStatements(`INSERT INTO t VALUES ('--'); DROP TABLE "x";`)).toEqual(['DROP TABLE "x"']);
    expect(dataLossStatements(`UPDATE t SET a = 'it''s -- fine', b = 1; DROP TABLE "x";`)).toEqual(['DROP TABLE "x"']);
  });

  it("finds nothing in the existing migrations", () => {
    for (const file of readdirSync("drizzle").filter((name) => name.endsWith(".sql"))) {
      expect(dataLossStatements(readFileSync(`drizzle/${file}`, "utf8")), file).toEqual([]);
    }
  });
});

describe("requiredEnvIn", () => {
  it("reads the list from vercel-build.ts", () => {
    expect(requiredEnvIn(readFileSync("scripts/vercel-build.ts", "utf8"))).toEqual(REQUIRED_ENV);
  });
});

describe("pullRequestBody", () => {
  it("starts with the caution alert for a destructive migration", () => {
    const body = pullRequestBody({ ...none, migrations: [{ path: "drizzle/0014_x.sql", sql: 'DROP TABLE "old";' }] });
    expect(body.startsWith("> [!CAUTION]")).toBe(true);
    expect(body).toContain('`drizzle/0014_x.sql`: `DROP TABLE "old"`');
  });

  it("has no alert for an additive migration, and lists it", () => {
    const body = pullRequestBody({ ...none, migrations: [{ path: "drizzle/0014_x.sql", sql: 'CREATE TABLE "t" ();' }] });
    expect(body).not.toContain("CAUTION");
    expect(body).toContain("- `drizzle/0014_x.sql`");
  });

  it("lists a changed workflow file", () => {
    const body = pullRequestBody({ ...none, workflows: [".github/workflows/ci.yml"] });
    expect(body).toContain("[`.github/workflows/ci.yml`](https://github.com/grcodemonkey/fairspace/blob/v2.0.0/.github/workflows/ci.yml)");
  });

  it("lists a new required variable", () => {
    expect(pullRequestBody({ ...none, newEnv: ["NEW_KEY"] })).toContain("- `NEW_KEY`");
  });

  it("tells the volunteer to ask a helper when the check is red and there are migrations", () => {
    const body = pullRequestBody({ ...none, migrations: [{ path: "drizzle/0014_x.sql", sql: 'CREATE TABLE "t" ();' }] });
    expect(body).toContain("If the Vercel check is red, do not merge. Ask a technical helper.");
    expect(pullRequestBody(none)).not.toContain("Ask a technical helper.");
  });

  it("warns when the required settings could not be read", () => {
    expect(pullRequestBody({ ...none, newEnv: null })).toContain("Could not read the list of required settings.");
  });

  it("always has the before-you-merge steps", () => {
    expect(pullRequestBody(none)).toContain(
      "**Before you merge:** make a Neon snapshot (install guide step 11). Wait for the Vercel check. If it fails, do not merge.",
    );
  });
});
