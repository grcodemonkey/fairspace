import { signOut } from "@/auth";
import { requireUser } from "@/guards";
import { AdminLinks } from "./admin-links";

export async function AdminNav() {
  const user = await requireUser();

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/sign-in" });
  }

  return (
    <>
      <AdminLinks isAdmin={user.role === "admin"} />
      <form action={signOutAction} className="ml-auto">
        <button type="submit" className="border rounded px-3 py-1 font-semibold">
          Sign out
        </button>
      </form>
    </>
  );
}
