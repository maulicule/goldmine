// Compact card used in the link-mode "Nuggets on other pages" section.
// Shows the pin, a 2-line text snippet, the host page name, and a
// "Link here" action. Clicking the action emits CONNECT_NOTES (via the
// parent's onLink callback) and exits link mode.

import { h, JSX } from "preact";
import { LinkIcon } from "./ActionIcons";
import { PinSvg } from "./PinSvg";
import { tagForNote, textOf } from "./helpers";
import type { GoldmineNote } from "../types";

const SNIPPET_LIMIT = 100;

interface CrossPageCandidateProps {
  note: GoldmineNote;
  pageName: string;
  onLink: () => void;
}

export function CrossPageCandidate(props: CrossPageCandidateProps): JSX.Element {
  const text = textOf(props.note);
  const snippet =
    text.length === 0
      ? "(no text)"
      : text.length > SNIPPET_LIMIT
        ? text.slice(0, SNIPPET_LIMIT).trim() + "…"
        : text;
  const tag = tagForNote(props.note);
  return (
    <div
      class="gm-cross-page-card"
      data-tag={tag}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "10px",
        padding: "10px 12px",
        background: "var(--gm-surface)",
        border: "1px solid var(--gm-line)",
        borderRadius: "var(--gm-radius-card, 10px)",
        marginTop: "8px",
      }}
    >
      <PinSvg num={props.note.noteNumber} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: "var(--gm-text-xs)",
            color: "var(--gm-ink)",
            lineHeight: 1.4,
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
          }}
        >
          {snippet}
        </div>
        <div
          style={{
            marginTop: "4px",
            fontSize: "11px",
            color: "var(--gm-muted)",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
          title={`Lives on "${props.pageName}"`}
        >
          <span aria-hidden="true">▭</span>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {props.pageName}
          </span>
        </div>
      </div>
      <button
        type="button"
        class="gm-action-btn"
        onClick={props.onLink}
        style={{ flexShrink: 0, whiteSpace: "nowrap" }}
      >
        <LinkIcon />
        Link here
      </button>
    </div>
  );
}
