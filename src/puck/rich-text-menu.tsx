"use client";

import { type ReactNode, useState } from "react";
import { RichTextMenu, type RichtextField } from "@puckeditor/core";
import { LinkForm } from "./rich-text-link-form";

// @tiptap/react is not a direct dependency: take the editor type from Puck.
type Editor = NonNullable<Parameters<NonNullable<RichtextField["renderMenu"]>>[0]["editor"]>;
type MenuProps = { children: ReactNode; editor: Editor | null; readOnly: boolean };

const Glyph = ({ children }: { children: ReactNode }) => <span className="text-xs font-semibold">{children}</span>;
const LinkIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
  </svg>
);

// Puck's own selects share one title ("Select"), so they have no accessible name: labeled buttons replace them.
export function RichTextToolbar({ editor }: MenuProps) {
  const [open, setOpen] = useState(false);
  const heading = (level: 2 | 3 | 4) => (
    <RichTextMenu.Control
      icon={<Glyph>H{level}</Glyph>}
      title={`Heading ${level}`}
      active={editor?.isActive("heading", { level })}
      disabled={!editor}
      onClick={(e) => {
        e.stopPropagation();
        editor?.chain().focus().toggleHeading({ level }).run();
      }}
    />
  );
  return (
    <RichTextMenu>
      <RichTextMenu.Group>
        {heading(2)}
        {heading(3)}
        {heading(4)}
      </RichTextMenu.Group>
      <RichTextMenu.Group>
        <RichTextMenu.Bold />
        <RichTextMenu.Italic />
        <RichTextMenu.Control
          icon={<LinkIcon />}
          title="Link"
          active={editor?.isActive("link")}
          disabled={!editor}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(!open);
          }}
        />
      </RichTextMenu.Group>
      <RichTextMenu.Group>
        <RichTextMenu.BulletList />
        <RichTextMenu.OrderedList />
      </RichTextMenu.Group>
      <RichTextMenu.Group>
        <RichTextMenu.AlignLeft />
        <RichTextMenu.AlignCenter />
        <RichTextMenu.AlignRight />
      </RichTextMenu.Group>
      {/* Inside the menu root: Puck drops its rich text state when focus leaves [data-puck-rte-menu]. */}
      {open && editor && <LinkForm editor={editor} onClose={() => setOpen(false)} />}
    </RichTextMenu>
  );
}

// The on-canvas bubble menu: no Underline, and no Link (the top menu has it).
export function RichTextBubble() {
  return (
    <RichTextMenu>
      <RichTextMenu.Group>
        <RichTextMenu.Bold />
        <RichTextMenu.Italic />
      </RichTextMenu.Group>
    </RichTextMenu>
  );
}
