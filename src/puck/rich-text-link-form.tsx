"use client";

import { useState } from "react";
import { isSafeHref, UNSAFE_HREF_HINT } from "./safe-href";

// @tiptap/react is not a direct dependency: the form needs only these commands.
export type LinkEditor = {
  chain: () => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  getAttributes: (name: string) => Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  isActive: (name: string) => boolean;
  state?: { selection: { empty: boolean } };
};

export function LinkForm({ editor, onClose }: { editor: LinkEditor; onClose: () => void }) {
  const [href, setHref] = useState<string>(editor.getAttributes("link").href ?? "");
  const [refused, setRefused] = useState(false);
  const [noText, setNoText] = useState(false);
  const cancel = () => {
    onClose();
    editor.chain().focus().run();
  };
  const apply = () => {
    const value = href.trim();
    // A link needs text to wrap. The menu cannot track the selection, so check here.
    if (editor.state?.selection.empty && !editor.isActive("link")) return setNoText(true);
    if (!isSafeHref(value)) return setRefused(true);
    editor.chain().focus().extendMarkRange("link").setLink({ href: value }).run();
    onClose();
  };
  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    onClose();
  };
  // Keep focus in the input on a mouse press. Without this, a second Apply by mouse updated the editor but never reached the page data (Puck 0.24.2, production build).
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  const button = "rounded border border-[var(--puck-color-border)] px-2 py-1 text-sm";
  return (
    <div role="group" aria-label="Link" className="puck-link-form flex flex-wrap items-center gap-2 p-2">
      <label className="block basis-full text-sm">
        Address
        <input
          type="text"
          autoFocus
          value={href}
          aria-describedby="puck-link-hint"
          aria-invalid={refused}
          placeholder="https://example.org"
          onChange={(e) => {
            setHref(e.target.value);
            setRefused(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              apply();
            } else if (e.key === "Escape") {
              e.stopPropagation();
              cancel();
            }
          }}
          className="mt-1 block w-full rounded border border-[var(--puck-color-border)] bg-[var(--puck-color-surface)] px-2 py-1 text-[var(--puck-color-text)]"
        />
      </label>
      <button type="button" onMouseDown={keepFocus} onClick={apply} className={button}>Apply</button>
      {editor.isActive("link") && <button type="button" onMouseDown={keepFocus} onClick={remove} className={button}>Remove link</button>}
      <button type="button" onMouseDown={keepFocus} onClick={cancel} className={button}>Cancel</button>
      <p id="puck-link-hint" role="status" aria-live="polite" className="basis-full text-sm">
        {noText && "Select the text to link first."}
        {refused && `The address ${UNSAFE_HREF_HINT}. For example: https://example.org`}
      </p>
    </div>
  );
}
