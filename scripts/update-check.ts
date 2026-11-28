// Writes the body of the "Update Fairspace" pull request (.github/workflows/fairspace-update.yml).
// Usage, in a git repository: node scripts/update-check.ts <current ref> <release tag>
// Upstream changes this file with each release; the workflow runs the release's copy.
import { execFileSync } from "node:child_process";

const UPSTREAM = "https://github.com/grcodemonkey/fairspace";
const DATA_LOSS =
  /\b(DROP (TABLE|COLUMN|SCHEMA|TYPE|VIEW)|RENAME|SET DATA TYPE|ALTER COLUMN\s+("[^"]+"|\S+)\s+TYPE|TRUNCATE|DELETE FROM)\b/i;

// Statements that can delete or move data. Constraint and index drops do not match on purpose.
// shortcut: no SQL parser, so a ";" inside a string cuts the shown statement short.
export function dataLossStatements(sql: string): string[] {
  return sql
    // "--" comments (and drizzle's "--> statement-breakpoint"), but not inside '...' literals.
    .replace(/('(?:[^']|'')*')|--.*$/gm, (_match, literal?: string) => literal ?? "")
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter((statement) => DATA_LOSS.test(statement));
}

// REQUIRED_ENV from a copy of scripts/vercel-build.ts. Read as text, so any version can be compared.
export function requiredEnvIn(source: string): string[] {
  const list = source.match(/REQUIRED_ENV\s*=\s*\[([^\]]*)\]/)?.[1] ?? "";
  return [...list.matchAll(/"([A-Z0-9_]+)"/g)].map((match) => match[1]);
}

export type UpdateFacts = {
  tag: string;
  migrations: { path: string; sql: string }[]; // added in the release
  workflows: string[]; // .github/workflows files that differ from the release
  newEnv: string[] | null; // null: REQUIRED_ENV could not be read in one of the versions
};

export function pullRequestBody({ tag, migrations, workflows, newEnv }: UpdateFacts): string {
  const flagged = migrations.flatMap(({ path, sql }) => dataLossStatements(sql).map((statement) => ({ path, statement })));
  const out: string[] = [];
  if (flagged.length > 0) {
    out.push(
      "> [!CAUTION]",
      "> This update changes the database in a way that can delete or move data. Make a Neon snapshot before you merge, and ask a helper to read these statements:",
      ...flagged.map(({ path, statement }) => `> - \`${path}\`: \`${statement}\``),
      "",
    );
  }
  out.push(
    `This pull request updates Fairspace to [${tag}](${UPSTREAM}/releases/tag/${tag}). Read the release notes first.`,
    "",
    "**Before you merge:** make a Neon snapshot (install guide step 11). Wait for the Vercel check. If it fails, do not merge.",
    "",
    "Judge only the check result. The preview site uses your live database without the new database changes, so it can show errors.",
    "",
    "**New required settings**",
    "",
    ...(newEnv === null
      ? ["Could not read the list of required settings. Ask a helper to compare `REQUIRED_ENV` in `scripts/vercel-build.ts`."]
      : newEnv.length > 0
      ? [
          "Add these in Vercel (**Settings** > **Environment Variables**) before you merge. Without them the check fails:",
          "",
          ...newEnv.map((name) => `- \`${name}\``),
        ]
      : ["None."]),
    "",
    "**Database changes**",
    "",
    ...(migrations.length > 0
      ? [
          "These run when Vercel deploys the merge:",
          "",
          ...migrations.map(({ path }) => `- \`${path}\``),
          "",
          "If the Vercel check is red, do not merge. Ask a technical helper. The preview build reads your live database before these changes run, so it can fail even when the update is good.",
        ]
      : ["None."]),
    "",
  );
  if (workflows.length > 0) {
    out.push(
      "**Workflow files**",
      "",
      "Fairspace has different versions of these files. This update cannot change them. A helper can copy them from the release:",
      "",
      ...workflows.map((path) => `- [\`${path}\`](${UPSTREAM}/blob/${tag}/${path})`),
      "",
    );
  }
  out.push(
    "This update makes the code match the release. Code edits made in this repository (outside `.github/`) show as removals in **Files changed**. See [Updates](" +
      `${UPSTREAM}/blob/${tag}/docs/install.md#10-updates).`,
  );
  return out.join("\n") + "\n";
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function showOrEmpty(ref: string, path: string): string {
  try {
    return git("show", `${ref}:${path}`);
  } catch {
    return ""; // file not in this version
  }
}

function main(current: string, tag: string) {
  const changes = git("diff", "--name-status", "--no-renames", current, tag)
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t") as [string, string]);
  const migrations = changes
    .filter(([status, path]) => status === "A" && /^drizzle\/[^/]+\.sql$/.test(path))
    .map(([, path]) => ({ path, sql: git("show", `${tag}:${path}`) }));
  // "D": a workflow only this repository has, not a Fairspace change.
  const workflows = changes
    .filter(([status, path]) => status !== "D" && path.startsWith(".github/workflows/"))
    .map(([, path]) => path);
  const before = requiredEnvIn(showOrEmpty(current, "scripts/vercel-build.ts"));
  const after = requiredEnvIn(showOrEmpty(tag, "scripts/vercel-build.ts"));
  const newEnv = before.length && after.length ? after.filter((name) => !before.includes(name)) : null;
  process.stdout.write(pullRequestBody({ tag, migrations, workflows, newEnv }));
}

if (process.argv[1]?.endsWith("update-check.ts")) {
  const [current, tag] = process.argv.slice(2);
  if (!current || !tag) {
    console.error("Usage: node scripts/update-check.ts <current ref> <release tag>");
    process.exit(2);
  }
  main(current, tag);
}
