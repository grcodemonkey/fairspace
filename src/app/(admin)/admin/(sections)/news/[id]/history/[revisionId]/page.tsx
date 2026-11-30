import type { Metadata } from "next";
import { pageTitle } from "@/app/(admin)/admin/page-title";
import { RevisionView } from "../../../../pages/[id]/history/revision-view";

export async function generateMetadata({ params }: PageProps<"/admin/news/[id]/history/[revisionId]">): Promise<Metadata> {
  return { title: await pageTitle("Revision", (await params).id) };
}

export default function PostRevisionPage({ params }: PageProps<"/admin/news/[id]/history/[revisionId]">) {
  return <RevisionView params={params} kind="post" />;
}
