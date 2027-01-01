import { Render } from "@puckeditor/core";
import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db";
import { pageRevisions, pages } from "@/db/schema";
import { Breadcrumb } from "@/app/(admin)/admin/breadcrumb";
import { LocalDate } from "@/app/(admin)/admin/local-date";
import { requireUser } from "@/guards";
import { resolvePageMedia } from "@/media-library";
import { pageConfig } from "@/puck/config";

/** A past revision, shared by /admin/pages/<id>/history/<revisionId> and /admin/news/<id>/history/<revisionId>. */
export function RevisionView({ params, kind }: { params: Promise<{ id: string; revisionId: string }>; kind: "page" | "post" }) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <Revision params={params} kind={kind} />
    </Suspense>
  );
}

// The guard and the query share one Suspense child, so no data loads before the guard passes.
async function Revision({ params, kind }: { params: Promise<{ id: string; revisionId: string }>; kind: "page" | "post" }) {
  const { id, revisionId } = await params;
  await requireUser();
  const [revision] = await getDb()
    .select({ data: pageRevisions.data, createdAt: pageRevisions.createdAt, kind: pages.kind, title: pages.title })
    .from(pageRevisions)
    .innerJoin(pages, eq(pages.id, pageRevisions.pageId))
    .where(and(eq(pageRevisions.id, revisionId), eq(pageRevisions.pageId, id)));
  if (!revision) notFound();
  if (revision.kind !== kind) redirect(`/admin/${revision.kind === "post" ? "news" : "pages"}/${id}/history/${revisionId}`);
  const section = kind === "post" ? "news" : "pages";
  return (
    <>
      <div className="p-8 pb-4">
        <Breadcrumb
          items={[
            kind === "post" ? { label: "News", href: "/admin/news" } : { label: "Pages", href: "/admin/pages" },
            { label: revision.title, href: `/admin/pages/${id}/edit` },
            { label: "History", href: `/admin/${section}/${id}/history` },
            { label: "Revision" },
          ]}
        />
      </div>
      <div className="flex gap-4 p-4 bg-yellow-100 text-black">
        <strong>
          Revision of <LocalDate date={revision.createdAt} />
        </strong>
        <Link href={`/admin/${section}/${id}/history`} className="underline">
          Back to the history
        </Link>
      </div>
      {/* Safe to render: parsePageData sanitized the data before publish wrote it, and restore parses it again. */}
      <Render config={pageConfig} data={revision.data} metadata={{ media: await resolvePageMedia(revision.data) }} />
    </>
  );
}
