import Link from "next/link";

// notFound() from a public page renders here, inside the site layout (brand, menu, `<html lang>`).
export default function NotFound() {
  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold mb-4">Page not found</h1>
      <p className="mb-4">This page does not exist.</p>
      <Link href="/" className="underline">
        Go to the home page
      </Link>
    </div>
  );
}
