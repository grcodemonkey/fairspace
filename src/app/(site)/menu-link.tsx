"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useRef } from "react";

// `section`: the child hrefs of a top item. On one of those pages the top item gets aria-current="true".
type Props = { href: string; label: string; className?: string; section?: string[]; defaultLocale: string };

/** The path the browser shows. The server renders at the Proxy's rewrite (`/en/about`), the browser reads `/about`;
 * both must compare the same path, because React does not patch a differing aria-current at hydration. */
export function visiblePath(pathname: string, defaultLocale: string) {
  const prefix = `/${defaultLocale}`;
  if (pathname === prefix) return "/";
  return pathname.startsWith(`${prefix}/`) ? pathname.slice(prefix.length) : pathname;
}

// usePathname suspends in the prerendered shell of /[[...slug]] (the slug is not known yet), so the fallback is the
// same link without aria-current.
export function MenuLink(props: Props) {
  return (
    <Suspense fallback={<Link href={props.href} className={props.className}>{props.label}</Link>}>
      <CurrentLink {...props} />
    </Suspense>
  );
}

function CurrentLink({ href, label, className, section, defaultLocale }: Props) {
  const pathname = visiblePath(usePathname(), defaultLocale);
  const current = pathname === href ? "page" : section?.includes(pathname) ? "true" : undefined;
  return (
    <Link href={href} className={className} aria-current={current}>
      {label}
    </Link>
  );
}

type SubMenuProps = { hrefs: string[]; className: string; defaultLocale: string; children: ReactNode };

/** A dropdown. In the mobile "Menu" panel it starts open when one of its children is the current page, so the current
 * link shows. On desktop it stays closed: open, it would cover the page; the top link marks the section instead. */
export function SubMenu(props: SubMenuProps) {
  return (
    <Suspense fallback={<details className={props.className}>{props.children}</details>}>
      <OpenOnCurrent {...props} />
    </Suspense>
  );
}

function OpenOnCurrent({ hrefs, className, defaultLocale, children }: SubMenuProps) {
  const current = hrefs.includes(visiblePath(usePathname(), defaultLocale));
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Same breakpoint as md and the .site-menu rule in globals.css. Under it the dropdown sits inside the closed panel.
    // An older browser without ::details-content keeps the "Menu" button on desktop too; there the dropdown still
    // follows the width, not the panel, so it stays closed on desktop.
    const mobile = matchMedia("(width < 48rem)");
    // Also on a new page (leaving the section closes it) and on a resize past the breakpoint.
    const sync = () => {
      ref.current!.open = current && mobile.matches;
    };
    sync();
    mobile.addEventListener("change", sync);
    return () => mobile.removeEventListener("change", sync);
  }, [current]);
  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}
