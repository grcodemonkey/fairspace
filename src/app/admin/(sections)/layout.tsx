import { Suspense } from "react";
import { AdminNav } from "./admin-nav";

// Every admin page except the editor, which sits outside this route group to keep its full screen.
// Not a guard: each page runs its own requireUser() or requireAdmin().
export default function SectionsLayout({ children }: LayoutProps<"/admin">) {
  return (
    <>
      <header className="border-b px-8 py-4">
        <nav aria-label="Admin" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {/* The links depend on the role, which reads cookies: they stream in behind Suspense. */}
          <Suspense fallback={null}>
            <AdminNav />
          </Suspense>
        </nav>
      </header>
      {children}
    </>
  );
}
