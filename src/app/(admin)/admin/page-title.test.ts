// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { getDb } from "@/db";
import { pages } from "@/db/schema";
import { requireUser } from "@/guards";
import { pageTitle } from "./page-title";

vi.mock("@/guards", () => ({ requireUser: vi.fn() }));

const id = crypto.randomUUID();
beforeAll(async () => {
  await getDb()
    .insert(pages)
    .values({ id, translationGroupId: id, locale: "en", title: "Spring day", slug: `title-${id}`, draft: { root: { props: {} }, content: [] } });
});
afterAll(async () => {
  await getDb().delete(pages).where(eq(pages.id, id));
});

test("page-title-names-the-page", async () => {
  expect(await pageTitle("History", id)).toBe("History: Spring day");
});

test("page-title-missing-falls-back", async () => {
  expect(await pageTitle("History", "nope")).toBeUndefined();
});

test("page-title-guard-first", async () => {
  vi.mocked(requireUser).mockRejectedValueOnce(new Error("redirect"));
  await expect(pageTitle("History", id)).rejects.toThrow("redirect");
});
