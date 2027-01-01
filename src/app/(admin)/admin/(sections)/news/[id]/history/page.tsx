import type { Metadata } from "next";
import { pageTitle } from "@/app/(admin)/admin/page-title";
import { HistoryView } from "../../../pages/[id]/history/history-view";

export async function generateMetadata({ params }: PageProps<"/admin/news/[id]/history">): Promise<Metadata> {
  return { title: await pageTitle("History", (await params).id) };
}

export default function PostHistoryPage({ params }: PageProps<"/admin/news/[id]/history">) {
  return <HistoryView params={params} kind="post" />;
}
