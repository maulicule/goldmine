// Chip representing another nugget that this one is linked to. Mirrors
// LinkChip's shape so the existing `.gm-chip.gm-chip-note-link` styles
// apply unchanged. Click the label to jump to that nugget (switches
// Figma pages if needed); click × to unlink.
//
// Two layout modes:
//  - default (verbose): "→ Nugget 6 · other page" — used in read-only
//    contexts where there's no group header to provide context.
//  - compact: "→ 6" — used inside the "Connected Nuggets" group where
//    the group label already says what these chips are. Compact chips
//    also get extra padding so they're easier to tap.

import { h, JSX } from "preact";
import type { GoldmineNote, NoteId } from "../types";

interface NuggetChipProps {
  noteId: NoteId;
  /** Resolved target note. `null` when the connection points at a note
   *  that no longer exists (rare; we still render the chip with × so
   *  the user can clean up the dangling reference). */
  target: GoldmineNote | null;
  /** When the target lives on the current page, the chip just shows the
   *  number; otherwise we append "· other page" so the user knows the
   *  jump will switch pages. */
  onCurrentPage: boolean;
  onJump?: () => void;
  onRemove?: () => void;
  /** When true, render the short "→ N" label and bump the click target
   *  with extra padding. The verbose "· other page" suffix is dropped
   *  in favor of a small "↗" mark next to the number. */
  compact?: boolean;
  /** Explicit override for whether the × button renders. Defaults to
   *  `onRemove !== undefined`. Use this to keep `onRemove` wired up but
   *  hide the × until the user enters de-link mode. */
  showRemove?: boolean;
}

export function NuggetChip(props: NuggetChipProps): JSX.Element {
  const { target, onCurrentPage, compact } = props;

  const label = target
    ? compact
      ? `${target.noteNumber}`
      : onCurrentPage
        ? `Nugget ${target.noteNumber}`
        : `Nugget ${target.noteNumber} · other page`
    : compact
      ? "?"
      : "(missing nugget)";

  const showRemove =
    props.showRemove !== undefined ? props.showRemove : props.onRemove !== undefined;

  function handleJumpClick(event: MouseEvent): void {
    event.preventDefault();
    props.onJump?.();
  }
  function handleRemoveClick(event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();
    props.onRemove?.();
  }

  const titleAttr = target
    ? onCurrentPage
      ? `Jump to nugget ${target.noteNumber}`
      : `Jump to nugget ${target.noteNumber} (other page)`
    : "Missing nugget";

  const chipStyle = compact
    ? {
        // Fixed height + reduced padding so the chip lines up flush
        // with the +Add and Done buttons next to it (both 30px tall).
        // The × button inside no longer stretches the chip past 30px.
        height: "30px",
        padding: "0 12px",
        gap: "8px",
        fontSize: "var(--gm-text-sm, 12.5px)",
        lineHeight: 1,
        boxSizing: "border-box" as const,
      }
    : undefined;

  const removeStyle = compact
    ? {
        minWidth: "18px",
        height: "18px",
        padding: "0 4px",
        marginLeft: "2px",
        fontSize: "14px",
        lineHeight: 1,
      }
    : undefined;

  return (
    <span class="gm-chip gm-chip-note-link" title={titleAttr} style={chipStyle}>
      {props.onJump ? (
        <a href="#" onClick={handleJumpClick}>
          → {label}
          {compact && target && !onCurrentPage ? (
            <span aria-hidden="true" style={{ marginLeft: "4px", opacity: 0.7 }}>
              ↗
            </span>
          ) : null}
        </a>
      ) : (
        <span>
          → {label}
          {compact && target && !onCurrentPage ? (
            <span aria-hidden="true" style={{ marginLeft: "4px", opacity: 0.7 }}>
              ↗
            </span>
          ) : null}
        </span>
      )}
      {showRemove && (
        <button
          type="button"
          class="gm-chip-remove"
          onClick={handleRemoveClick}
          aria-label={`Unlink nugget ${target ? target.noteNumber : "?"}`}
          style={removeStyle}
        >
          ×
        </button>
      )}
    </span>
  );
}
