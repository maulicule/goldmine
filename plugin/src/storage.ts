// Storage layer.
//
// All persistence runs through Figma's `setSharedPluginData`, which stores
// data on the file itself. Two locations:
//
//   - `figma.root` holds the master index (one key) and one entry per note.
//     This is the source of truth.
//   - Each attached node holds a small list of note IDs (one key). This is a
//     lookup cache for "does this element have notes?" — it's safe to lose;
//     the master index is authoritative.
//
// The namespace `"goldmine"` is hard-coded so that any installation of this
// plugin can read what another installation wrote.

import {
  DEFAULT_SLOT_LABELS,
  SLOT_LABEL_MAX_LENGTH,
} from "./types";
import type {
  FigmaNodeId,
  GoldmineNote,
  NoteAuthor,
  NoteContent,
  NoteId,
  NoteIndex,
  PinAnchor,
  SlotLabels,
  TagName,
} from "./types";

const NAMESPACE = "goldmine";
const INDEX_KEY = "index";
const NODE_NOTES_KEY = "noteIds";
const SLOT_LABELS_KEY = "slotLabels";

// Image-asset markers — used to find the dedicated Goldmine Assets page
// and identify the rectangles inside it that carry image fills.
const ASSETS_PAGE_MARKER_KEY = "isAssetsPage";
const ASSET_MARKER_KEY = "isAsset";
const ASSET_FRAME_MARKER_KEY = "isAssetFrame";
const ASSET_NOTE_KEY = "ownerNoteId";
const ASSET_MIME_KEY = "mimeType";
const ASSETS_PAGE_NAME = "Goldmine Assets (auto-generated)";
const ASSET_FRAME_GAP = 40;

const noteKey = (id: NoteId): string => `note:${id}`;

// ---------- index ----------

function readIndex(): NoteIndex {
  const raw = figma.root.getSharedPluginData(NAMESPACE, INDEX_KEY);
  if (!raw) return { version: 1, noteIds: [] };
  try {
    const parsed = JSON.parse(raw) as NoteIndex;
    if (parsed.version !== 1 || !Array.isArray(parsed.noteIds)) {
      return { version: 1, noteIds: [] };
    }
    return parsed;
  } catch {
    return { version: 1, noteIds: [] };
  }
}

function writeIndex(index: NoteIndex): void {
  figma.root.setSharedPluginData(NAMESPACE, INDEX_KEY, JSON.stringify(index));
}

// ---------- slot labels ----------

/** Normalize a single label: trim, cap to SLOT_LABEL_MAX_LENGTH, and
 *  fall back to the default for this tag if the result is empty.
 *  Centralized so both read and write apply identical rules. */
function normalizeLabel(value: unknown, tag: TagName): string {
  if (typeof value !== "string") return DEFAULT_SLOT_LABELS[tag];
  const trimmed = value.trim();
  if (trimmed.length === 0) return DEFAULT_SLOT_LABELS[tag];
  if (trimmed.length > SLOT_LABEL_MAX_LENGTH) {
    return trimmed.slice(0, SLOT_LABEL_MAX_LENGTH);
  }
  return trimmed;
}

/** Read the file's slot-label mapping. Falls back to DEFAULT_SLOT_LABELS
 *  for any tag whose label is missing, empty, or malformed — so the UI
 *  always has a complete table to render. */
export function getSlotLabels(): SlotLabels {
  const raw = figma.root.getSharedPluginData(NAMESPACE, SLOT_LABELS_KEY);
  if (!raw) return { ...DEFAULT_SLOT_LABELS };
  try {
    const parsed = JSON.parse(raw) as Partial<Record<TagName, unknown>>;
    return {
      butter: normalizeLabel(parsed.butter, "butter"),
      peach: normalizeLabel(parsed.peach, "peach"),
      sage: normalizeLabel(parsed.sage, "sage"),
      sky: normalizeLabel(parsed.sky, "sky"),
      lilac: normalizeLabel(parsed.lilac, "lilac"),
    };
  } catch {
    return { ...DEFAULT_SLOT_LABELS };
  }
}

/** Persist a new slot-label mapping. Every input field is normalized
 *  through normalizeLabel so an empty/whitespace-only entry resets to
 *  the default for that tag (rather than persisting a blank label
 *  that would render as nothing in the picker). */
export function setSlotLabels(input: Partial<SlotLabels>): void {
  const next: SlotLabels = {
    butter: normalizeLabel(input.butter, "butter"),
    peach: normalizeLabel(input.peach, "peach"),
    sage: normalizeLabel(input.sage, "sage"),
    sky: normalizeLabel(input.sky, "sky"),
    lilac: normalizeLabel(input.lilac, "lilac"),
  };
  figma.root.setSharedPluginData(
    NAMESPACE,
    SLOT_LABELS_KEY,
    JSON.stringify(next),
  );
}

// ---------- per-node note list (cache) ----------

function readNodeNoteIds(node: BaseNode): NoteId[] {
  const raw = node.getSharedPluginData(NAMESPACE, NODE_NOTES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NoteId[]) : [];
  } catch {
    return [];
  }
}

function writeNodeNoteIds(node: BaseNode, ids: NoteId[]): void {
  if (ids.length === 0) {
    node.setSharedPluginData(NAMESPACE, NODE_NOTES_KEY, "");
  } else {
    node.setSharedPluginData(NAMESPACE, NODE_NOTES_KEY, JSON.stringify(ids));
  }
}

function addToNodeCache(nodeId: FigmaNodeId, noteId: NoteId): void {
  const node = figma.getNodeById(nodeId);
  if (!node) return;
  const ids = readNodeNoteIds(node);
  if (!ids.includes(noteId)) {
    ids.push(noteId);
    writeNodeNoteIds(node, ids);
  }
  setRelaunchHint(node);
}

function removeFromNodeCache(nodeId: FigmaNodeId, noteId: NoteId): void {
  const node = figma.getNodeById(nodeId);
  if (!node) return;
  const ids = readNodeNoteIds(node).filter((id) => id !== noteId);
  writeNodeNoteIds(node, ids);
  if (ids.length === 0) {
    clearRelaunchHint(node);
  }
}

/** Stamp the node with a relaunch button so recipients of a share link can
 *  one-click into Goldmine from Figma's right-panel inspector. The button
 *  name comes from the manifest's `relaunchButtons` entry. */
function setRelaunchHint(node: BaseNode): void {
  if (!("setRelaunchData" in node)) return;
  try {
    (node as SceneNode).setRelaunchData({
      open: "Notes attached via Goldmine. Click to open the plugin.",
    });
  } catch {
    // Some node types refuse relaunch data — silently ignore.
  }
}

function clearRelaunchHint(node: BaseNode): void {
  if (!("setRelaunchData" in node)) return;
  try {
    (node as SceneNode).setRelaunchData({});
  } catch {
    // ignore
  }
}

/** Walk every existing note and ensure each attached node has the relaunch
 *  button stamped on it. Called once on plugin open so files created before
 *  relaunch-button support don't miss the affordance. Cheap because we only
 *  call setRelaunchData (which is a plugin-data write, not a layout op). */
export function refreshRelaunchHints(): void {
  for (const note of listAllNotes()) {
    for (const nodeId of note.attachedNodeIds) {
      const node = figma.getNodeById(nodeId);
      if (!node) continue;
      setRelaunchHint(node);
    }
  }
}

// ---------- image assets ----------
//
// Images are stored as Rectangle nodes with an image fill, on a dedicated
// `Goldmine Assets (auto-generated)` page. We tag the rectangle with the
// owning note's id so we can tell orphans apart from live assets at
// cleanup time. The page itself is identified by a sharedPluginData marker
// so a user renaming it doesn't break our lookup.

function findAssetsPage(): PageNode | null {
  for (const page of figma.root.children) {
    if (
      page.type === "PAGE" &&
      page.getSharedPluginData(NAMESPACE, ASSETS_PAGE_MARKER_KEY) === "true"
    ) {
      return page;
    }
  }
  return null;
}

function getOrCreateAssetsPage(): PageNode {
  const existing = findAssetsPage();
  if (existing) return existing;
  const page = figma.createPage();
  page.name = ASSETS_PAGE_NAME;
  page.setSharedPluginData(NAMESPACE, ASSETS_PAGE_MARKER_KEY, "true");
  return page;
}

/** Create an image asset (Rectangle + image fill, wrapped in a Frame) and
 *  return the inner rectangle's node id plus natural dimensions.
 *
 *  The wrapping frame is what an editor would interact with in the layers
 *  panel — they can drag it, swap the fill, or resize it; we always read
 *  bytes off the inner rectangle's image fill at display time, so changes
 *  in Figma flow back to the note.
 *
 *  The new asset is unowned (no noteId stamp / generic frame name) — the
 *  caller stamps and renames it via claimImageAsset() after the note is
 *  saved (because we don't know the note's nugget number until then). */
export async function createImageAsset(
  bytes: Uint8Array,
  mimeType: string,
): Promise<{ imageNodeId: FigmaNodeId; width: number; height: number }> {
  const page = getOrCreateAssetsPage();
  const image = figma.createImage(bytes);
  const size = await image.getSizeAsync();

  const rect = figma.createRectangle();
  rect.name = "image";
  rect.resize(size.width, size.height);
  rect.fills = [{ type: "IMAGE", imageHash: image.hash, scaleMode: "FILL" }];
  rect.setSharedPluginData(NAMESPACE, ASSET_MARKER_KEY, "true");
  rect.setSharedPluginData(NAMESPACE, ASSET_MIME_KEY, mimeType);
  rect.x = 0;
  rect.y = 0;
  // Note the rectangle is NOT locked: an editor opening the frame should be
  // able to edit the fill. The wrapping frame stays unlocked too.

  const frame = figma.createFrame();
  frame.name = "Goldmine asset (unsaved)";
  frame.setSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY, "true");
  frame.fills = [];
  frame.clipsContent = false;
  frame.resize(size.width, size.height);
  frame.x = 0;
  frame.y = nextAssetYPosition(page);
  page.appendChild(frame);
  frame.appendChild(rect);

  return { imageNodeId: rect.id, width: size.width, height: size.height };
}

/** Load the bytes for an image asset. Returns null if the node is gone or
 *  doesn't have an image fill we recognize. */
export async function getImageAssetBytes(
  imageNodeId: FigmaNodeId,
): Promise<{ bytes: Uint8Array; mimeType: string } | null> {
  const node = figma.getNodeById(imageNodeId);
  if (!node || !("fills" in node)) return null;
  const fills = (node as { fills: ReadonlyArray<Paint> }).fills;
  for (const fill of fills) {
    if (fill.type === "IMAGE" && fill.imageHash) {
      const image = figma.getImageByHash(fill.imageHash);
      if (!image) continue;
      const bytes = await image.getBytesAsync();
      const mimeType =
        node.getSharedPluginData(NAMESPACE, ASSET_MIME_KEY) || "image/png";
      return { bytes, mimeType };
    }
  }
  return null;
}

/** Claim an image asset for a note: stamps both the inner rectangle and
 *  the wrapping frame with the noteId, and renames the frame to
 *  `Goldmine nugget {N}` so editors can find it by nugget number. */
export function claimImageAsset(
  imageNodeId: FigmaNodeId,
  noteId: NoteId,
  noteNumber: number,
): void {
  const node = figma.getNodeById(imageNodeId);
  if (!node) return;
  if (node.getSharedPluginData(NAMESPACE, ASSET_MARKER_KEY) !== "true") return;
  node.setSharedPluginData(NAMESPACE, ASSET_NOTE_KEY, noteId);
  const parent = node.parent;
  if (
    parent &&
    parent.type === "FRAME" &&
    parent.getSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY) === "true"
  ) {
    parent.setSharedPluginData(NAMESPACE, ASSET_NOTE_KEY, noteId);
    parent.name = `Goldmine nugget ${noteNumber}`;
  }
}

/** Delete an asset — removes its wrapping frame (which also removes the
 *  inner rectangle). Falls back to removing just the rectangle for legacy
 *  loose assets. Safe if the node is already gone. */
export function removeImageAsset(imageNodeId: FigmaNodeId): void {
  const node = figma.getNodeById(imageNodeId);
  if (!node) return;
  if (node.getSharedPluginData(NAMESPACE, ASSET_MARKER_KEY) !== "true") return;
  const parent = node.parent;
  if (
    parent &&
    parent.type === "FRAME" &&
    parent.getSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY) === "true"
  ) {
    parent.remove();
  } else {
    node.remove();
  }
}

/** Reconcile a note's image assets against an incoming new content list.
 *  - Claims every image in the new content for the note (stamps owner +
 *    renames the wrapping frame to use the nugget number).
 *  - Removes any image that was on the note before but isn't anymore. */
export function reconcileImageAssets(
  noteId: NoteId,
  noteNumber: number,
  oldContent: NoteContent[],
  newContent: NoteContent[],
): void {
  const newIds = new Set<FigmaNodeId>();
  for (const block of newContent) {
    if (block.type === "image") newIds.add(block.imageNodeId);
  }
  newIds.forEach((id) => {
    claimImageAsset(id, noteId, noteNumber);
  });
  for (const block of oldContent) {
    if (block.type === "image" && !newIds.has(block.imageNodeId)) {
      removeImageAsset(block.imageNodeId);
    }
  }
}

/** Sweep the Goldmine Assets page for assets whose owner note doesn't
 *  exist (note was deleted) or who never got owned (cancelled upload).
 *  Handles both the new frame-wrapped layout and any legacy loose
 *  rectangles. Runs once on plugin open. */
export function cleanupOrphanedAssets(): void {
  const page = findAssetsPage();
  if (!page) return;
  const known = new Set(readIndex().noteIds);
  for (const child of [...page.children]) {
    const isAsset = child.getSharedPluginData(NAMESPACE, ASSET_MARKER_KEY) === "true";
    const isFrame =
      child.getSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY) === "true";
    if (!isAsset && !isFrame) continue;
    const noteId = child.getSharedPluginData(NAMESPACE, ASSET_NOTE_KEY);
    if (noteId === "" || !known.has(noteId)) {
      child.remove();
    }
  }
}

/** One-time migration that wraps every legacy loose image rectangle on the
 *  Goldmine Assets page in a frame (named after its owning note's nugget
 *  number). Idempotent: rectangles already inside an asset frame are left
 *  alone. */
export function migrateLooseAssetsIntoFrames(): void {
  const page = findAssetsPage();
  if (!page) return;
  // Snapshot first — we'll mutate page.children as we move rectangles.
  const looseRects: SceneNode[] = [];
  for (const child of page.children) {
    if (child.type !== "RECTANGLE") continue;
    if (child.getSharedPluginData(NAMESPACE, ASSET_MARKER_KEY) !== "true") continue;
    looseRects.push(child);
  }
  for (const rect of looseRects) {
    if (rect.type !== "RECTANGLE") continue;
    const noteId = rect.getSharedPluginData(NAMESPACE, ASSET_NOTE_KEY);
    const frame = figma.createFrame();
    frame.name = "Goldmine asset (migrated)";
    frame.setSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY, "true");
    if (noteId !== "") frame.setSharedPluginData(NAMESPACE, ASSET_NOTE_KEY, noteId);
    frame.fills = [];
    frame.clipsContent = false;
    frame.resize(rect.width, rect.height);
    frame.x = 0;
    frame.y = nextAssetYPosition(page);
    page.appendChild(frame);
    frame.appendChild(rect);
    rect.x = 0;
    rect.y = 0;
    if (noteId !== "") {
      const note = getNote(noteId);
      if (note && note.noteNumber > 0) {
        frame.name = `Goldmine nugget ${note.noteNumber}`;
      }
    }
  }
}

// ---------- public API ----------

/** Reads a note from storage and migrates the old single-attachment shape
 *  forward on the fly. */
export function getNote(id: NoteId): GoldmineNote | null {
  const raw = figma.root.getSharedPluginData(NAMESPACE, noteKey(id));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoldmineNote> & {
      attachedNodeId?: FigmaNodeId;
      pageId?: FigmaNodeId;
    };
    // v1 -> v2 migration: single attachment -> array.
    if (!Array.isArray(parsed.attachedNodeIds)) {
      parsed.attachedNodeIds = parsed.attachedNodeId ? [parsed.attachedNodeId] : [];
    }
    if (!Array.isArray(parsed.pageIds)) {
      parsed.pageIds = parsed.pageId ? [parsed.pageId] : [];
    }
    // Note-number backfill placeholder. Real numbers are written to storage
    // by assignMissingNoteNumbers() on plugin open; this default keeps the
    // type sound for any reads that happen during that one-time pass.
    if (typeof parsed.noteNumber !== "number" || parsed.noteNumber < 1) {
      parsed.noteNumber = 0;
    }
    delete parsed.attachedNodeId;
    delete parsed.pageId;
    return parsed as GoldmineNote;
  } catch {
    return null;
  }
}

export function listAllNotes(): GoldmineNote[] {
  const index = readIndex();
  const out: GoldmineNote[] = [];
  for (const id of index.noteIds) {
    const note = getNote(id);
    if (note) out.push(note);
  }
  return out;
}

export function listNotesForPage(pageId: FigmaNodeId): GoldmineNote[] {
  return listAllNotes().filter((n) => n.pageIds.includes(pageId));
}

export function listNotesForNode(nodeId: FigmaNodeId): GoldmineNote[] {
  return listAllNotes().filter((n) => n.attachedNodeIds.includes(nodeId));
}

export interface CreateNoteInput {
  attachedNodeIds: FigmaNodeId[];
  content: NoteContent[];
  parentNoteId?: NoteId | null;
  pinAnchor?: PinAnchor;
  tag?: TagName;
}

export function createNote(input: CreateNoteInput, author: NoteAuthor): GoldmineNote {
  if (!input.attachedNodeIds || input.attachedNodeIds.length === 0) {
    throw new Error("A note needs at least one attached element");
  }

  // De-duplicate attachments while preserving order.
  const uniqueAttached: FigmaNodeId[] = [];
  for (const id of input.attachedNodeIds) {
    if (!uniqueAttached.includes(id)) uniqueAttached.push(id);
  }

  const pageIds = new Set<FigmaNodeId>();
  for (const nodeId of uniqueAttached) {
    const node = figma.getNodeById(nodeId);
    if (!node) throw new Error(`Node ${nodeId} not found`);
    if (node.type === "DOCUMENT" || node.type === "PAGE") {
      throw new Error("Cannot attach a note to the document root or a page");
    }
    pageIds.add(findPageOf(node));
  }

  const now = Date.now();
  const note: GoldmineNote = {
    id: generateNoteId(),
    noteNumber: nextNoteNumber(),
    attachedNodeIds: uniqueAttached,
    pageIds: [...pageIds],
    content: input.content,
    author,
    createdAt: now,
    updatedAt: now,
    parentNoteId: input.parentNoteId ?? null,
    connectedNoteIds: [],
    pinAnchor: input.pinAnchor ?? "top-right",
    tag: input.tag ?? "butter",
  };

  // Write the note itself.
  writeNote(note);

  // Update master index.
  const index = readIndex();
  index.noteIds.push(note.id);
  writeIndex(index);

  // Stamp each attached node's cache.
  for (const nodeId of uniqueAttached) {
    addToNodeCache(nodeId, note.id);
  }

  return note;
}

/** Update fields on an existing note. Attachment fields can't be changed
 *  through this path — use addAttachments / removeAttachment so the node
 *  caches stay in sync. */
export type UpdateNotePatch = Partial<
  Omit<GoldmineNote, "id" | "createdAt" | "attachedNodeIds" | "pageIds">
>;

export function updateNote(id: NoteId, patch: UpdateNotePatch): GoldmineNote {
  const existing = getNote(id);
  if (!existing) throw new Error(`Note ${id} not found`);
  const updated: GoldmineNote = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    attachedNodeIds: existing.attachedNodeIds,
    pageIds: existing.pageIds,
    updatedAt: Date.now(),
  };
  writeNote(updated);
  return updated;
}

export function deleteNote(id: NoteId): void {
  const existing = getNote(id);
  if (!existing) return;

  // Clear the note's storage. Figma treats empty string as deleted.
  figma.root.setSharedPluginData(NAMESPACE, noteKey(id), "");

  // Update master index.
  const index = readIndex();
  index.noteIds = index.noteIds.filter((nid) => nid !== id);
  writeIndex(index);

  // Remove from every attached node's cache.
  for (const nodeId of existing.attachedNodeIds) {
    removeFromNodeCache(nodeId, id);
  }

  // Remove this id from any other notes' `connectedNoteIds`.
  for (const sibling of listAllNotes()) {
    if (sibling.connectedNoteIds.includes(id)) {
      updateNote(sibling.id, {
        connectedNoteIds: sibling.connectedNoteIds.filter((nid) => nid !== id),
      });
    }
  }

  // Tear down any image assets owned by this note.
  for (const block of existing.content) {
    if (block.type === "image") {
      removeImageAsset(block.imageNodeId);
    }
  }
}

export function addAttachments(id: NoteId, nodeIds: FigmaNodeId[]): GoldmineNote {
  const existing = getNote(id);
  if (!existing) throw new Error(`Note ${id} not found`);

  const newAttachments = nodeIds.filter((nid) => !existing.attachedNodeIds.includes(nid));
  if (newAttachments.length === 0) return existing;

  // Validate and resolve pages for all new attachments first.
  for (const nodeId of newAttachments) {
    const node = figma.getNodeById(nodeId);
    if (!node) throw new Error(`Node ${nodeId} not found`);
    if (node.type === "DOCUMENT" || node.type === "PAGE") {
      throw new Error("Cannot attach a note to the document root or a page");
    }
  }

  const attachedNodeIds = [...existing.attachedNodeIds, ...newAttachments];
  const pageIds = recomputePageIds(attachedNodeIds);

  const updated: GoldmineNote = {
    ...existing,
    attachedNodeIds,
    pageIds,
    updatedAt: Date.now(),
  };
  writeNote(updated);

  for (const nodeId of newAttachments) {
    addToNodeCache(nodeId, id);
  }
  return updated;
}

export function removeAttachment(id: NoteId, nodeId: FigmaNodeId): GoldmineNote {
  const existing = getNote(id);
  if (!existing) throw new Error(`Note ${id} not found`);
  if (!existing.attachedNodeIds.includes(nodeId)) return existing;
  if (existing.attachedNodeIds.length === 1) {
    throw new Error(
      "Can't remove the last attachment. Delete the note instead, or attach to a new element first.",
    );
  }

  const attachedNodeIds = existing.attachedNodeIds.filter((nid) => nid !== nodeId);
  const pageIds = recomputePageIds(attachedNodeIds);

  const updated: GoldmineNote = {
    ...existing,
    attachedNodeIds,
    pageIds,
    updatedAt: Date.now(),
  };
  writeNote(updated);
  removeFromNodeCache(nodeId, id);
  return updated;
}

/** Symmetrically connect two notes. No-op if either is missing. */
export function connectNotes(a: NoteId, b: NoteId): void {
  if (a === b) return;
  const noteA = getNote(a);
  const noteB = getNote(b);
  if (!noteA || !noteB) return;
  if (!noteA.connectedNoteIds.includes(b)) {
    updateNote(a, { connectedNoteIds: [...noteA.connectedNoteIds, b] });
  }
  if (!noteB.connectedNoteIds.includes(a)) {
    updateNote(b, { connectedNoteIds: [...noteB.connectedNoteIds, a] });
  }
}

/** Apply the given tag to every nugget in the list. Each note's
 *  updatedAt is bumped. Idempotent — already-tagged notes are no-ops on
 *  read but still touch updatedAt. */
export function bulkRetagNotes(noteIds: NoteId[], tag: import("./types").TagName): void {
  const seen = new Set<NoteId>();
  for (const id of noteIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const existing = getNote(id);
    if (!existing) continue;
    if (existing.tag === tag) continue;
    updateNote(id, { tag });
  }
}

/** Delete every nugget in the list. Each delete fully cleans up the
 *  note's image assets, attachment caches, and inbound connections —
 *  same as a single deleteNote. */
export function bulkDeleteNotes(noteIds: NoteId[]): void {
  // Snapshot to avoid mutating during iteration; deleteNote can touch
  // connectedNoteIds on other notes which doesn't affect this list, but
  // de-duping protects against repeated ids.
  const unique: NoteId[] = [];
  const seen = new Set<NoteId>();
  for (const id of noteIds) {
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  for (const id of unique) {
    deleteNote(id);
  }
}

/** Pairwise-connect every pair of nuggets in the given list (fully
 *  connected mesh). Idempotent — already-linked pairs are no-ops. Used by
 *  the multi-select bulk-link flow. */
export function bulkLinkNotes(noteIds: NoteId[]): void {
  // Dedupe to avoid wasted work when callers pass the same id twice.
  const unique: NoteId[] = [];
  const seen = new Set<NoteId>();
  for (const id of noteIds) {
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      connectNotes(unique[i], unique[j]);
    }
  }
}

export function disconnectNotes(a: NoteId, b: NoteId): void {
  const noteA = getNote(a);
  const noteB = getNote(b);
  if (noteA) {
    updateNote(a, { connectedNoteIds: noteA.connectedNoteIds.filter((id) => id !== b) });
  }
  if (noteB) {
    updateNote(b, { connectedNoteIds: noteB.connectedNoteIds.filter((id) => id !== a) });
  }
}

/** Pull the current user into a NoteAuthor snapshot. */
export function snapshotCurrentUserAsAuthor(): NoteAuthor {
  const user = figma.currentUser;
  return {
    figmaUserId: user?.id ?? "unknown",
    name: user?.name ?? "Unknown",
    photoUrl: user?.photoUrl ?? null,
    snapshotAt: Date.now(),
  };
}

// ---------- helpers ----------

function writeNote(note: GoldmineNote): void {
  figma.root.setSharedPluginData(NAMESPACE, noteKey(note.id), JSON.stringify(note));
}

function recomputePageIds(attachedNodeIds: FigmaNodeId[]): FigmaNodeId[] {
  const pageIds = new Set<FigmaNodeId>();
  for (const nodeId of attachedNodeIds) {
    const node = figma.getNodeById(nodeId);
    if (!node) continue;
    try {
      pageIds.add(findPageOf(node));
    } catch {
      // Detached node — skip. The attachment is preserved; just no page entry.
    }
  }
  return [...pageIds];
}

function findPageOf(node: BaseNode): FigmaNodeId {
  let current: BaseNode | null = node;
  while (current && current.type !== "PAGE" && current.type !== "DOCUMENT") {
    current = current.parent;
  }
  if (current && current.type === "PAGE") return current.id;
  throw new Error("Node is not part of a page");
}

function generateNoteId(): NoteId {
  // Short, URL-safe, sortable-ish. Good enough for in-file uniqueness.
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `n_${time}_${rand}`;
}

/** Walks every note on the index and returns 1 + the highest noteNumber
 *  seen (or 1 if nobody has one yet). Used both for new-note creation and
 *  for backfilling missing numbers on legacy data. */
function nextNoteNumber(): number {
  const index = readIndex();
  let maxSeen = 0;
  for (const id of index.noteIds) {
    const note = getNote(id);
    if (!note) continue;
    if (note.noteNumber > maxSeen) maxSeen = note.noteNumber;
  }
  return maxSeen + 1;
}

/** One-time pass over the file: any note whose stored shape predates the
 *  noteNumber field (or has 0 as a placeholder) gets a real number assigned
 *  in index order — which is creation order — preserving the visual sense
 *  of "older notes get smaller numbers". */
export function assignMissingNoteNumbers(): void {
  const index = readIndex();
  let maxSeen = 0;
  const pending: NoteId[] = [];
  for (const id of index.noteIds) {
    const note = getNote(id);
    if (!note) continue;
    if (note.noteNumber > 0) {
      if (note.noteNumber > maxSeen) maxSeen = note.noteNumber;
    } else {
      pending.push(id);
    }
  }
  for (const id of pending) {
    const note = getNote(id);
    if (!note) continue;
    maxSeen += 1;
    note.noteNumber = maxSeen;
    writeNote(note);
  }
}

/** Re-stack all existing asset frames (and any stragglers loose
 *  rectangles) on the assets page at the canonical 40px vertical gap.
 *  Legacy files created before the 40px gap rule had tighter spacing
 *  (or zero gap), so existing nuggets reopened in a newer build
 *  display correctly without the user having to do anything.
 *
 *  Idempotent — running on an already-tidy page produces no movement.
 *  Order is preserved: we sort by current Y, then re-flow top-to-bottom. */
export function relayoutAssetFrames(): void {
  const page = findAssetsPage();
  if (!page) return;
  // Collect every asset-marked child in the order they currently
  // appear (top to bottom). We include loose rectangles defensively
  // in case migrateLooseAssetsIntoFrames hasn't run yet this session.
  const assets: SceneNode[] = [];
  for (const child of page.children) {
    const isAsset =
      child.getSharedPluginData(NAMESPACE, ASSET_MARKER_KEY) === "true" ||
      child.getSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY) === "true";
    if (!isAsset) continue;
    assets.push(child);
  }
  assets.sort((a, b) => a.y - b.y);
  let cursor = 0;
  for (const asset of assets) {
    if (asset.x !== 0) asset.x = 0;
    if (asset.y !== cursor) asset.y = cursor;
    cursor += asset.height + ASSET_FRAME_GAP;
  }
}

/** Bottommost asset on the page + a 40px gap, or 0 if the page is empty.
 *  Used to append new asset frames in a tidy vertical stack. */
function nextAssetYPosition(page: PageNode): number {
  let maxBottom = -Infinity;
  for (const child of page.children) {
    const isAssetChild =
      child.getSharedPluginData(NAMESPACE, ASSET_MARKER_KEY) === "true" ||
      child.getSharedPluginData(NAMESPACE, ASSET_FRAME_MARKER_KEY) === "true";
    if (!isAssetChild) continue;
    const bottom = child.y + child.height;
    if (bottom > maxBottom) maxBottom = bottom;
  }
  return maxBottom === -Infinity ? 0 : maxBottom + ASSET_FRAME_GAP;
}
