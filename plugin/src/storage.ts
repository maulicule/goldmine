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

import type {
  FigmaNodeId,
  GoldmineNote,
  NoteAuthor,
  NoteContent,
  NoteId,
  NoteIndex,
  PinAnchor,
} from "./types";

const NAMESPACE = "goldmine";
const INDEX_KEY = "index";
const NODE_NOTES_KEY = "noteIds";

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
    // Defensive: drop the v1 fields so callers can't accidentally read stale
    // single-value attachments.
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
    attachedNodeIds: uniqueAttached,
    pageIds: [...pageIds],
    content: input.content,
    author,
    createdAt: now,
    updatedAt: now,
    parentNoteId: input.parentNoteId ?? null,
    connectedNoteIds: [],
    pinAnchor: input.pinAnchor ?? "top-right",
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
