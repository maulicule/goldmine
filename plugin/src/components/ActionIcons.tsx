// Small (14×14) SVG icons paired with the labels on action buttons.
// All use `currentColor` so they inherit the button's text color, and
// all share the same stroke-width/linecap convention as the existing
// EyeIcon, SparkleIcon, and SelectIcon so the icon row reads as one
// family.

import { h, JSX } from "preact";

const W = 14;
const STROKE = 1.4;

function IconBase(props: { children: preact.ComponentChildren }): JSX.Element {
  return (
    <svg width={W} height={W} viewBox={`0 0 ${W} ${W}`} aria-hidden="true" fill="none">
      {props.children}
    </svg>
  );
}

/** Pencil at 45° — the canonical "edit" affordance. */
export function PencilIcon(): JSX.Element {
  return (
    <IconBase>
      <path
        d="M2.5 11.5 L2.5 9.5 L9 3 L11 5 L4.5 11.5 Z"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <path
        d="M8 4 L10 6"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linecap="round"
      />
    </IconBase>
  );
}

/** Crosshair / target — "focus on this element on the canvas" (Jump
 *  / Select). Works for both single and multi-element cases. */
export function CrosshairIcon(): JSX.Element {
  return (
    <IconBase>
      <circle
        cx="7"
        cy="7"
        r="3.5"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
      <path
        d="M7 1 V3 M7 11 V13 M1 7 H3 M11 7 H13"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linecap="round"
      />
      <circle cx="7" cy="7" r="1" fill="currentColor" />
    </IconBase>
  );
}

/** Frame outline with a small dot — represents the attached elements
 *  in the manage-attachments button. */
export function AttachmentsIcon(): JSX.Element {
  return (
    <IconBase>
      <rect
        x="2"
        y="3"
        width="10"
        height="8"
        rx="1"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
      <circle cx="5" cy="6" r="0.8" fill="currentColor" />
      <path
        d="M4.5 9 L7 7 L11 10"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </IconBase>
  );
}

/** Two filled dots joined by a hairline — the inter-nugget
 *  "connect" action (renamed from "link" so URL chips and nugget
 *  connections are visually distinct). */
export function ConnectIcon(): JSX.Element {
  return (
    <IconBase>
      <circle cx="3.2" cy="7" r="1.8" fill="currentColor" />
      <circle cx="10.8" cy="7" r="1.8" fill="currentColor" />
      <line
        x1="5"
        y1="7"
        x2="9"
        y2="7"
        stroke="currentColor"
        stroke-width={STROKE}
      />
    </IconBase>
  );
}

/** Three bullet-prefixed rows — list-style icon used by the
 *  "N nodes" action that opens the manage-attachments view. */
export function ListIcon(): JSX.Element {
  return (
    <IconBase>
      <circle cx="2.5" cy="3.5" r="0.9" fill="currentColor" />
      <circle cx="2.5" cy="7" r="0.9" fill="currentColor" />
      <circle cx="2.5" cy="10.5" r="0.9" fill="currentColor" />
      <line
        x1="5"
        y1="3.5"
        x2="12"
        y2="3.5"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linecap="round"
      />
      <line
        x1="5"
        y1="7"
        x2="12"
        y2="7"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linecap="round"
      />
      <line
        x1="5"
        y1="10.5"
        x2="12"
        y2="10.5"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linecap="round"
      />
    </IconBase>
  );
}

/** A chain link with a diagonal slash crossing through it — the
 *  inverse of LinkIcon, used for the "de-link" affordance that enters
 *  chip-removal mode for connected nuggets. Same two-pill silhouette
 *  as LinkIcon so they read as paired actions, just with the slash
 *  added (and a hairline white underline so the slash doesn't visually
 *  merge with the chain stroke where they cross). */
export function BrokenLinkIcon(): JSX.Element {
  return (
    <IconBase>
      <rect
        x="1.5"
        y="5"
        width="5.5"
        height="4"
        rx="2"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
      <rect
        x="7"
        y="5"
        width="5.5"
        height="4"
        rx="2"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
      <line x1="5" y1="7" x2="9" y2="7" stroke="currentColor" stroke-width={STROKE} />
      {/* Hairline backdrop so the slash reads as on-top of the chain. */}
      <line
        x1="2.2"
        y1="12.2"
        x2="11.8"
        y2="1.8"
        stroke="var(--gm-surface, #FFFFFF)"
        stroke-width={STROKE + 1.2}
        stroke-linecap="round"
      />
      <line
        x1="2.2"
        y1="12.2"
        x2="11.8"
        y2="1.8"
        stroke="currentColor"
        stroke-width={STROKE + 0.2}
        stroke-linecap="round"
      />
    </IconBase>
  );
}

/** Two pill-shaped chain links — note-to-note linking. */
export function LinkIcon(): JSX.Element {
  return (
    <IconBase>
      <rect
        x="1.5"
        y="5"
        width="5.5"
        height="4"
        rx="2"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
      <rect
        x="7"
        y="5"
        width="5.5"
        height="4"
        rx="2"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
      <line x1="5" y1="7" x2="9" y2="7" stroke="currentColor" stroke-width={STROKE} />
    </IconBase>
  );
}

/** Two stacked rectangles — "copy" affordance. */
export function CopyIcon(): JSX.Element {
  return (
    <IconBase>
      <rect
        x="4"
        y="4"
        width="8"
        height="8"
        rx="1"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="var(--gm-surface, #FFFFFF)"
      />
      <path
        d="M3 9 V3 a1 1 0 0 1 1 -1 H9"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </IconBase>
  );
}

/** Checkmark — paired with CopyIcon to confirm a successful copy. */
export function CheckIcon(): JSX.Element {
  return (
    <IconBase>
      <path
        d="M2.5 7.5 L5.5 10.5 L11.5 3.5"
        stroke="currentColor"
        stroke-width="1.6"
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </IconBase>
  );
}

/** Trash can — destructive actions (single + bulk delete). */
export function TrashIcon(): JSX.Element {
  return (
    <IconBase>
      <path
        d="M3 4 H11"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linecap="round"
      />
      <path
        d="M5.5 4 V2.5 H8.5 V4"
        stroke="currentColor"
        stroke-width={STROKE}
        stroke-linejoin="round"
      />
      <path
        d="M4 4 L4.5 11.5 a1 1 0 0 0 1 1 H8.5 a1 1 0 0 0 1 -1 L10 4"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <path
        d="M6.5 6.5 V10 M7.5 6.5 V10"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linecap="round"
      />
    </IconBase>
  );
}

/** Curved-back arrow — "reply" affordance. */
export function ReplyIcon(): JSX.Element {
  return (
    <IconBase>
      <path
        d="M5.5 3 L2.5 6 L5.5 9"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <path
        d="M2.5 6 H8 a3 3 0 0 1 3 3 V11"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </IconBase>
  );
}

/** Tag / label shape — paired with the re-tag bulk action. */
export function TagIcon(): JSX.Element {
  return (
    <IconBase>
      <path
        d="M2 7.2 L7.2 2 L12 2 L12 6.8 L6.8 12 Z"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle
        cx="9.5"
        cy="4.5"
        r="1"
        stroke="currentColor"
        stroke-width={STROKE}
        fill="none"
      />
    </IconBase>
  );
}
