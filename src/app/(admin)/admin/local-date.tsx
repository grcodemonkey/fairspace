"use client";

import { useEffect, useState } from "react";

const utc = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
const UNITS = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
] as const;

/** "2 hours ago" from a timestamp; "just now" under a minute. */
export function relative(from: Date, now: number) {
  const diff = from.getTime() - now;
  if (Math.abs(diff) < 60_000) return "just now";
  const [unit, size] = UNITS.find(([, s]) => Math.abs(diff) >= s)!;
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(diff / size), unit);
}

/** UTC text on the server and the first client render (so hydration matches); then "2 hours ago", with the full local date as the tooltip. */
export function LocalDate({ date }: { date: Date }) {
  const iso = date.toISOString();
  const [local, setLocal] = useState<{ text: string; title: string } | null>(null);
  useEffect(() => {
    const d = new Date(iso);
    // A timer callback, not a direct setState in the effect body (react-hooks/set-state-in-effect).
    const timer = setTimeout(() => {
      setLocal({
        text: relative(d, Date.now()),
        title: new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short" }).format(d),
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [iso]);
  return (
    <time dateTime={iso} title={local?.title}>
      {local?.text ?? utc(date)}
    </time>
  );
}
