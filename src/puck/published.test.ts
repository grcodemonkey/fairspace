// @vitest-environment node
import { eq, inArray } from "drizzle-orm";
import { cacheTag } from "next/cache";
import { afterAll, expect, test, vi } from "vitest";
import { getDb } from "@/db";
import { enPage, withTestLocale } from "@/db/fixtures";
import { pageRevisions, pages, slugRedirects } from "@/db/schema";
import { getPublishedPage, groupTag, pageTag } from "./published";

// "use cache" is a no-op outside Next; stub the cache APIs it calls.
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

const run = crypto.randomUUID().slice(0, 8);
const slugs: string[] = [];
const doc = (title: string) => ({ root: { props: { title } }, content: [] });

async function insertPage(name: string, draftTitle = "Draft", kind: "page" | "post" = "page") {
  const slug = `${name}-${run}`;
  slugs.push(slug);
  const [row] = await getDb().insert(pages).values({ ...enPage(), kind, title: name, slug, draft: doc(draftTitle) }).returning();
  return row;
}
async function publish(pageId: string, revisionOf: string, title: string) {
  const [rev] = await getDb().insert(pageRevisions).values({ pageId: revisionOf, data: doc(title) }).returning();
  await getDb().update(pages).set({ publishedRevisionId: rev.id }).where(eq(pages.id, pageId));
}

afterAll(async () => {
  await getDb().delete(pages).where(inArray(pages.slug, slugs)); // cascades to page_revisions
});

test("published-returns-revision-data", async () => {
  const page = await insertPage("published", "Not live yet");
  await publish(page.id, page.id, "Live title");
  expect(await getPublishedPage("en", page.slug)).toMatchObject({ data: doc("Live title") });
});

test("draft-only-returns-null", async () => {
  const page = await insertPage("draft-only");
  expect(await getPublishedPage("en", page.slug)).toBeNull();
});

test("kind-filter", async () => {
  const post = await insertPage("post", "Draft", "post");
  await publish(post.id, post.id, "Post");
  const page = await insertPage("page");
  await publish(page.id, page.id, "Page");
  expect(await getPublishedPage("en", post.slug)).toBeNull();
  expect(await getPublishedPage("en", post.slug, "post")).toMatchObject({ data: doc("Post") });
  expect(await getPublishedPage("en", page.slug, "post")).toBeNull();
});

test("unknown-slug-returns-null", async () => {
  expect(await getPublishedPage("en", `no-such-page-${run}`)).toBeNull();
});

test("revision-of-other-page-rejected-by-db", async () => {
  const page = await insertPage("victim");
  const other = await insertPage("other");
  await expect(publish(page.id, other.id, "Other page")).rejects.toMatchObject({ cause: { code: "23503" } });
  expect(await getPublishedPage("en", page.slug)).toBeNull();
});

test("page-delete-cascades-revisions", async () => {
  const page = await insertPage("deleted");
  await publish(page.id, page.id, "Live");
  await getDb().delete(pages).where(eq(pages.id, page.id));
  expect(await getDb().select().from(pageRevisions).where(eq(pageRevisions.pageId, page.id))).toHaveLength(0);
});

test("redirect-same-kind-only", async () => {
  const post = await insertPage("moved-post", "Draft", "post");
  await publish(post.id, post.id, "Post");
  await getDb().insert(slugRedirects).values({ locale: "en", slug: `old-post-${run}`, pageId: post.id });
  expect(await getPublishedPage("en", `old-post-${run}`, "post")).toEqual({ redirectTo: `/news/${post.slug}` });
  expect(await getPublishedPage("en", `old-post-${run}`)).toBeNull();
});

test("redirect-hidden-when-unpublished", async () => {
  const page = await insertPage("moved-draft");
  await getDb().insert(slugRedirects).values({ locale: "en", slug: `old-draft-${run}`, pageId: page.id });
  expect(await getPublishedPage("en", `old-draft-${run}`)).toBeNull();
  await publish(page.id, page.id, "Live");
  expect(await getPublishedPage("en", `old-draft-${run}`)).toEqual({ redirectTo: `/${page.slug}` });
});

test("redirect-tags-old-and-current-slug", async () => {
  const page = await insertPage("tagged");
  await publish(page.id, page.id, "Live");
  await getDb().insert(slugRedirects).values({ locale: "en", slug: `old-tagged-${run}`, pageId: page.id });
  vi.mocked(cacheTag).mockClear();
  await getPublishedPage("en", `old-tagged-${run}`);
  // A rename or an unpublish of the target must clear the cached redirect, and so must a new page on the old slug.
  expect(cacheTag).toHaveBeenCalledWith(pageTag("en", `old-tagged-${run}`));
  expect(cacheTag).toHaveBeenCalledWith(pageTag("en", page.slug));
});

test("other-locale-not-served", () =>
  withTestLocale(async (code) => {
    const s = `elsewhere-${run}`;
    const [row] = await getDb().insert(pages).values({ ...enPage(code), title: s, slug: s, draft: doc("x") }).returning();
    await publish(row.id, row.id, "Live elsewhere");
    await getDb().insert(slugRedirects).values({ locale: code, slug: `old-elsewhere-${run}`, pageId: row.id });
    expect(await getPublishedPage(code, s)).toMatchObject({ data: doc("Live elsewhere") });
    expect(cacheTag).toHaveBeenCalledWith(groupTag(row.translationGroupId));
    // Neither the page nor its old slug exists in English.
    expect(await getPublishedPage("en", s)).toBeNull();
    expect(await getPublishedPage("en", `old-elsewhere-${run}`)).toBeNull();
  }));
