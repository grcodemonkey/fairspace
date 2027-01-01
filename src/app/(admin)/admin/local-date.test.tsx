import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { LocalDate, relative } from "./local-date";

const now = Date.UTC(2026, 10, 29, 12);

test("relative-says-how-long-ago", () => {
  expect(relative(new Date(now - 30_000), now)).toBe("just now");
  expect(relative(new Date(now - 5 * 60_000), now)).toBe("5 minutes ago");
  expect(relative(new Date(now - 2 * 3_600_000), now)).toBe("2 hours ago");
  expect(relative(new Date(now - 3 * 86_400_000), now)).toBe("3 days ago");
});

// renderToString runs no effects: it is the markup the server sends, which the first client render must match.
test("local-date-first-render-is-utc", () => {
  const html = renderToString(<LocalDate date={new Date("2026-11-29T10:30:00Z")} />);
  expect(html).toContain("2026-11-29 10:30 UTC");
  expect(html).toContain('dateTime="2026-11-29T10:30:00.000Z"');
});

test("local-date-swaps-to-relative-after-mount", async () => {
  render(<LocalDate date={new Date(Date.now() - 2 * 3_600_000)} />);
  const time = await screen.findByText("2 hours ago");
  expect(time.getAttribute("title")).toBeTruthy();
});
