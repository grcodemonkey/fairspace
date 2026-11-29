import Link from "next/link";

/** "News › Spring volunteer day › History". The last item is the current page. */
export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap gap-2">
        {items.map(({ label, href }, i) => (
          <li key={label} className="flex gap-2" aria-current={href ? undefined : "page"}>
            {href ? (
              <Link href={href} className="underline">
                {label}
              </Link>
            ) : (
              <span>{label}</span>
            )}
            {i < items.length - 1 && <span aria-hidden>›</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
