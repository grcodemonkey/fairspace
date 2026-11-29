import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/guards";
import { getLocales } from "@/locales";
import { getMenuForEdit } from "@/menu";
import { MenuForm } from "./menu-form";

export const metadata: Metadata = { title: "Menu" };

export default function MenuPage() {
  return (
    <main className="p-8">
      <Suspense fallback={<p>Loading…</p>}>
        <MenuAdmin />
      </Suspense>
    </main>
  );
}

// Guard first, in the same Suspense child that fetches the menu and the page list.
async function MenuAdmin() {
  await requireAdmin();
  const { items, pages } = await getMenuForEdit((await getLocales()).defaultLocale); // #85 adds the language selector
  return (
    <>
      <h1 className="text-3xl font-bold mb-4">Menu</h1>
      <MenuForm initial={items} pages={pages} />
    </>
  );
}
