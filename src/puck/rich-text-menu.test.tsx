import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LinkForm } from "./rich-text-link-form";

afterEach(cleanup);

// A chainable fake of the TipTap commands the form uses.
function fakeEditor(href?: string, active = false) {
  const calls: string[] = [];
  const chain: Record<string, unknown> = {};
  for (const name of ["focus", "extendMarkRange", "unsetLink", "run"]) {
    chain[name] = () => {
      calls.push(name);
      return chain;
    };
  }
  chain.setLink = (attrs: { href: string }) => {
    calls.push(`setLink:${attrs.href}`);
    return chain;
  };
  const editor = { chain: () => chain, getAttributes: () => ({ href }), isActive: () => active };
  return { editor: editor as never, calls };
}

const type = (value: string) => fireEvent.change(screen.getByLabelText("Address"), { target: { value } });

test("safe-address-sets-link", () => {
  const { editor, calls } = fakeEditor();
  const onClose = vi.fn();
  render(<LinkForm editor={editor} onClose={onClose} />);
  type("https://example.org/a");
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(calls).toContain("setLink:https://example.org/a");
  expect(onClose).toHaveBeenCalled();
});

test.each(["javascript:alert(1)", "data:text/html,x", "example.org"])("refuses-%s", (value) => {
  const { editor, calls } = fakeEditor();
  const onClose = vi.fn();
  render(<LinkForm editor={editor} onClose={onClose} />);
  type(value);
  fireEvent.keyDown(screen.getByLabelText("Address"), { key: "Enter" });
  expect(screen.getByRole("status").textContent).toContain("must start with https://");
  expect(screen.getByLabelText("Address").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByLabelText("Address").getAttribute("aria-describedby")).toBe("puck-link-hint");
  expect(calls).toEqual([]);
  expect(onClose).not.toHaveBeenCalled();
});

test("edit-prefills-and-remove-unsets", () => {
  const { editor, calls } = fakeEditor("https://old.example", true);
  render(<LinkForm editor={editor} onClose={() => {}} />);
  expect(screen.getByLabelText("Address")).toHaveProperty("value", "https://old.example");
  fireEvent.click(screen.getByRole("button", { name: "Remove link" }));
  expect(calls).toContain("unsetLink");
});

test("escape-closes-without-change", () => {
  const { editor, calls } = fakeEditor();
  const onClose = vi.fn();
  render(<LinkForm editor={editor} onClose={onClose} />);
  fireEvent.keyDown(screen.getByLabelText("Address"), { key: "Escape" });
  expect(onClose).toHaveBeenCalled();
  expect(calls).not.toContain("unsetLink");
});

test("empty-selection-asks-for-text", () => {
  const { editor, calls } = fakeEditor();
  (editor as { state: unknown }).state = { selection: { empty: true } };
  render(<LinkForm editor={editor} onClose={() => {}} />);
  type("https://example.org");
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  expect(screen.getByRole("status").textContent).toContain("Select the text");
  expect(calls).toEqual([]);
});

test("hint-described-only-when-it-has-text", () => {
  render(<LinkForm editor={fakeEditor().editor} onClose={() => {}} />);
  expect(screen.getByLabelText("Address").hasAttribute("aria-describedby")).toBe(false);
});
