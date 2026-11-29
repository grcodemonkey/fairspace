import { Suspense } from "react";
import { requireUser } from "@/guards";

export default function AdminPage() {
  return (
    <main className="p-8">
      <h1 className="text-3xl font-bold mb-4">Admin</h1>
      {/* The guard reads cookies; with cacheComponents it must stream in behind Suspense. */}
      <Suspense fallback={<p>Loading…</p>}>
        <SignedInAs />
      </Suspense>
    </main>
  );
}

async function SignedInAs() {
  const user = await requireUser();
  return (
    <p>
      Signed in as {user.email} · {user.role === "admin" ? "Admin" : "Editor"}
    </p>
  );
}
