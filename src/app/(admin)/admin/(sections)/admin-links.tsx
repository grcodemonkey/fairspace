"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const EDITOR_LINKS = [
  { href: "/admin/pages", label: "Pages" },
  { href: "/admin/news", label: "News" },
  { href: "/admin/media", label: "Media" },
];
// A hint only: these pages run their own admin guard.
const ADMIN_LINKS = [
  { href: "/admin/users", label: "Users" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/menu", label: "Menu" },
];

export function AdminLinks({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const links = isAdmin ? [...EDITOR_LINKS, ...ADMIN_LINKS] : EDITOR_LINKS;
  return (
    <>
      {links.map(({ href, label }) => {
        const current = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={current ? "font-bold underline" : "hover:underline"}
          >
            {label}
          </Link>
        );
      })}
      {/* Underlined links are the current page; this one leaves the admin. */}
      <Link href="/" className="hover:underline text-gray-600 dark:text-gray-300">
        View site
      </Link>
    </>
  );
}
