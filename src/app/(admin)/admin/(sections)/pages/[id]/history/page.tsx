import type { Metadata } from "next";
import { pageTitle } from "@/app/(admin)/admin/page-title";
import { HistoryView } from "./history-view";

export async function generateMetadata({ params }: PageProps<"/admin/pages/[id]/history">): Promise<Metadata> {
  return { title: await pageTitle("History", (await params).id) };
}

export default function HistoryPage({ params }: PageProps<"/admin/pages/[id]/history">) {
  return <HistoryView params={params} kind="page" />;
}
