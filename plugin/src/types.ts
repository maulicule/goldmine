// Data model for Goldmine notes.
//
// Everything in this file is JSON-serializable, because each note is stored as
// a JSON string inside Figma's `setSharedPluginData` API. That API lives inside
// the .fig file itself, so notes travel with backups and survive contributors
// leaving the team.

import type { TagName } from "./design/tokens";

export type NoteId = string;
export type FigmaNodeId = string;
export type FigmaUserId = string;
export type { TagName };

/** A note attached to one or more Figma nodes.
 *
 *  v1 of the schema used `attachedNodeId: string` and `pageId: string`. v2
 *  uses arrays so a single note can describe context that applies to
 *  multiple elements (and potentially multiple pages). The storage layer
 *  migrates the old shape on read, so existing files don't lose data. */
export interface GoldmineNote {
  id: NoteId;
  /** Stable, file-scoped sequence number for human reference. Assigned at
   *  creation, never reused, never changed. Gaps are allowed (deleting
   *  nugget 3 does not renumber the rest). Existing notes without a number
   *  get one backfilled on plugin open in their original creation order. */
  noteNumber: number;
  /** Elements this note is anchored to. Length >= 1. */
  attachedNodeIds: FigmaNodeId[];
  /** Cached set of unique pages those attached nodes live on. Re-stamped on
   *  every attachment change. Lets us filter "notes on this page" without
   *  resolving every attached node. May go stale only if someone moves an
   *  attached element between pages — rare enough to leave a manual refresh
   *  for v1.1. */
  pageIds: FigmaNodeId[];
  /** Ordered list of content blocks (text, link, image, etc.). */
  content: NoteContent[];
  /** Snapshot of the author taken at write time. Survives the author leaving
   *  the team because we don't look this up — we read what we baked in. */
  author: NoteAuthor;
  createdAt: number;
  updatedAt: number;
  /** For threaded replies: a note that is a child of another note. */
  parentNoteId: NoteId | null;
  /** Sibling notes this note is visually connected to. Bidirectional —
   *  both notes carry each other's IDs. */
  connectedNoteIds: NoteId[];
  /** Which corner of the attached element the pin sits next to. */
  pinAnchor: PinAnchor;
  /** User-chosen color tag — drives pin color, panel chip color, and the
   *  cursor halo tint on the note row. Optional for backward compatibility;
   *  legacy notes without a tag are treated as `butter` (the default). */
  tag?: TagName;
}

export interface NoteAuthor {
  figmaUserId: FigmaUserId;
  name: string;
  /** Figma's user photo URL at the time of writing. May 404 later if the user
   *  leaves Figma entirely — UI should fall back to initials. */
  photoUrl: string | null;
  /** When this author snapshot was taken (unix ms). */
  snapshotAt: number;
}

export type NoteContent =
  | TextContent
  | UrlContent
  | ImageContent
  | FigmaLinkContent
  | NoteLinkContent;

export interface TextContent {
  type: "text";
  text: string;
}

export interface UrlContent {
  type: "url";
  url: string;
  label?: string;
}

/** Image stored as an actual image fill on a hidden page in the Figma file.
 *  We just keep the node ID; the bytes live in Figma's native asset storage.
 *  Non-destructive edits (rotation, crop) live as metadata here — display
 *  code applies them via canvas at render time. */
export interface ImageContent {
  type: "image";
  imageNodeId: FigmaNodeId;
  alt?: string;
  /** Clockwise rotation applied to the source, in degrees. Default 0. */
  rotation?: 0 | 90 | 180 | 270;
  /** Crop rectangle in pixels of the rotated source image (i.e. apply
   *  rotation first, then crop). */
  crop?: ImageCropRect;
}

export interface ImageCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Link to another Figma node — same file or cross-file. */
export interface FigmaLinkContent {
  type: "figma-link";
  nodeId: FigmaNodeId;
  /** If set, the link points to a different Figma file. */
  fileKey?: string;
  label?: string;
}

/** Link to another Goldmine note. Used for "see also" references. */
export interface NoteLinkContent {
  type: "note-link";
  noteId: NoteId;
  label?: string;
}

export type PinAnchor = "top-right" | "top-left" | "bottom-right" | "bottom-left";

/** The master index of all notes, stored on `figma.root`. */
export interface NoteIndex {
  version: 1;
  noteIds: NoteId[];
}

/** Lightweight selection info sent from main to UI. */
export interface SelectionSummary {
  id: FigmaNodeId;
  name: string;
  type: string;
}

/** Workspace-wide slot labels. Each color tag is the underlying enum,
 *  but is presented in the UI under a human-meaningful slot name. The
 *  five colors stay the same; only the labels change. File-scoped:
 *  stored under sharedPluginData on figma.root so every contributor to
 *  the file sees the same mapping. */
export type SlotLabels = Record<TagName, string>;

/** Default mapping for new files / files that have never been customized.
 *  Chosen for intuitive recognition: yellow lightbulb → Idea; warm
 *  orange → Bug; green check → Decision; curious blue → Question;
 *  formal purple → Spec. */
export const DEFAULT_SLOT_LABELS: SlotLabels = {
  butter: "Idea",
  peach: "Bug",
  sage: "Decision",
  sky: "Question",
  lilac: "Spec",
};

/** Maximum displayed/editable length per slot label. Anything longer
 *  truncates in the picker and is rejected by the settings form. */
export const SLOT_LABEL_MAX_LENGTH = 24;
