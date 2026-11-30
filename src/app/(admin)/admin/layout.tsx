import type { Metadata } from "next";
import { getSiteSettings } from "@/site-settings";

// Tab titles for every admin route: each page exports its own title, this adds the site name.
export async function generateMetadata(): Promise<Metadata> {
  const { siteName } = await getSiteSettings();
  return { title: { default: `Admin · ${siteName}`, template: `%s · ${siteName} admin` } };
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children;
}
