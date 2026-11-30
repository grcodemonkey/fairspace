import { expect, test } from "vitest";
import { visiblePath } from "./menu-link";

test.each([
  ["/en", "/"],
  ["/en/about", "/about"],
  ["/en/news/post", "/news/post"],
  ["/about", "/about"],
  ["/english", "/english"],
  ["/es/x", "/es/x"],
  ["/", "/"],
])("visible-path %s", (pathname, visible) => {
  expect(visiblePath(pathname, "en")).toBe(visible);
});
