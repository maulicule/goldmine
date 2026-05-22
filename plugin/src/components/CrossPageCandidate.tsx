// Compact card used in the link-mode "Nuggets on other pages" section.
// Shows the pin, a 2-line text snippet, the host page name, and EITHER:
//   - a "Link here" affordance when this candidate is not yet connected
//     to the link-mode source, OR
//   - an "Already linked" badge + destructive "Unlink" button when the
//     source already has this nugget in its connectedNoteIds. Mirrors
//     NoteRow's same-page candidate treatment so the dead-end "Link
//     here" never appears on a connection that already exists.

import { h, JSX } from "preact";
import { LinkIcon, TrashIcon } from "./ActionIcons";
import { PinSvg } from "./PinSvg";
import { tagForNote, textOf } from "./helpers";
import type { GoldmineNote } from "../types";

const SNIPPET_LIMIT = 100;

interface CrossPageCandidateProps {
  note: GoldmineNote;
  pageName: string;
  /** Whether the link-mode source nugget is already connected to this
   *  candidate. When true, render the manage-existing-connection UI
   *  instead of the "Link here" affordance. */
  alreadyLinked: boolean;
  /** Source nugget's number — surfaced in the "Already linked to
   *  nugget N" badge for clarity. */
  sourceNoteNumber: number | null;
  onLink: () => void;
  /** Called when the destructive Unlink button is clicked. Receiving
   *  side is expected to disconnect this candidate from the source AND
   *  exit link mode (same flow as confirming a link). */
  onUnlink: () => void;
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
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {props.pageName}
          </span>
        </div>
        {props.alreadyLinked && (
          <div
            style={{
              marginTop: "6px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "3px 8px",
              borderRadius: "var(--gm-radius-pill, 999px)",
              background: "var(--gm-lilac, #D9CCF0)",
              color: "var(--gm-lilac-ink, #361F5C)",
              fontSize: "11px",
              fontWeight: 500,
            }}
            title={
              props.sourceNoteNumber !== null
                ? `Already linked to nugget ${props.sourceNoteNumber}`
                : "Already linked"
            }
          >
            <span aria-hidden="true">✓</span>
            Already linked
            {props.sourceNoteNumber !== null
              ? ` to nugget ${props.sourceNoteNumber}`
              : ""}
          </div>
        )}
      </div>
      {props.alreadyLinked ? (
        <button
          type="button"
          class="gm-filled-btn gm-filled-danger"
          onClick={props.onUnlink}
          style={{ flexShrink: 0, whiteSpace: "nowrap" }}
          title="Remove this connection"
        >
          <TrashIcon />
          Unlink
        </button>
      ) : (
        <button
          type="button"
          class="gm-action-btn"
          onClick={props.onLink}
          style={{ flexShrink: 0, whiteSpace: "nowrap" }}
        >
          <LinkIcon />
          Link here
        </button>
      )}
    </div>
  );
}
