import type { Metadata } from "next";
import { pageTitle } from "@/app/(admin)/admin/page-title";
import { RevisionView } from "../revision-view";

export async function generateMetadata({ params }: PageProps<"/admin/pages/[id]/history/[revisionId]">): Promise<Metadata> {
  return { title: await pageTitle("Revision", (await params).id) };
}

export default function RevisionPage({ params }: PageProps<"/admin/pages/[id]/history/[revisionId]">) {
  return <RevisionView params={params} kind="page" />;
}
