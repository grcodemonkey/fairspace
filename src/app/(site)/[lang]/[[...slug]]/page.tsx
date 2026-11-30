import { Render } from "@puckeditor/core";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { siteLocale } from "@/locales";
import { getMediaMeta, resolvePageMedia } from "@/media-library";
import { pageConfig } from "@/puck/config";
import { pageMetadata } from "@/puck/seo";
import { siteUrl } from "@/sitemap";
import { getPublishedPage, isRedirect } from "@/puck/published";
import { publicPath, SLUG_FORMAT } from "@/puck/slug";
import { getSiteSettings } from "@/site-settings";

// Each slug renders once as a static prerender, so notFound() gives a real 404 status.
export const ensureStatic = "navigation";

// Blocking navigation is intended: params are URL data, so this page cannot be in the prefetched App Shell.
export const instant = false;

// ensureStatic needs one param set; `_` fails SLUG_FORMAT, so the build never queries the DB.
export function generateStaticParams() {
  return [{ slug: ["_"] }];
}

// `/` is the page with slug `home`. Anything other than one valid segment is not a page.
export function resolveSlug(slug: string[] | undefined): string | null {
  if (!slug) return "home";
  return slug.length === 1 && SLUG_FORMAT.test(slug[0]) ? slug[0] : null;
}

type Props = PageProps<"/[lang]/[[...slug]]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug: segments } = await params;
  const slug = resolveSlug(segments);
  const locale = slug && (await siteLocale(lang));
  const page = slug && locale ? await getPublishedPage(locale, slug) : null;
  if (!slug || !page || isRedirect(page)) return {};
  // The published root props only: pages.title follows the draft.
  const props = page.data.root.props as Record<string, unknown> | undefined;
  const socialImage = props?.socialImage;
  const settings = await getSiteSettings();
  return pageMetadata({
    props,
    path: publicPath("page", slug),
    image: (typeof socialImage === "string" ? await getMediaMeta(socialImage) : null) ?? settings.defaultShareImage,
    siteName: settings.siteName,
    defaultDescription: settings.defaultDescription,
    siteUrl: siteUrl()?.href, // static prerender: baked at build. AUTH_URL, else the Vercel production URL
  });
}

export default async function PublicPage({ params }: Props) {
  const { lang, slug: segments } = await params;
  const locale = await siteLocale(lang);
  const slug = resolveSlug(segments);
  if (!slug || !locale) notFound();
  if (segments?.[0] === "home") permanentRedirect("/");

  const page = await getPublishedPage(locale, slug);
  if (page && isRedirect(page)) permanentRedirect(page.redirectTo);
  if (page) return <Render config={pageConfig} data={page.data} metadata={{ media: await resolvePageMedia(page.data) }} />;
  if (slug !== "home") notFound();

  // A new install has no published home page yet.
  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold">Fairspace</h1>
      <p>An open-source site builder for nonprofits.</p>
    </div>
  );
}
