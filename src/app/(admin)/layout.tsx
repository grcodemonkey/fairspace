import type { Metadata } from "next";
import type { ReactNode } from "react";
import { htmlClassName } from "../fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: "Fairspace",
  description: "Open-source site builder for nonprofits.",
};

// The root layout of /admin and /sign-in. The public site has its own root layout with the page language:
// (site)/[lang]/layout.tsx. A move between the two roots is a full page load.
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={htmlClassName}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
