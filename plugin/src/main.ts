// Plugin main thread (sandbox).
//
// Responsibilities:
//   - Show the UI iframe
//   - Listen to selection / page / document changes and push state to the UI
//   - Handle CRUD requests from the UI by delegating to storage.ts
//   - Render Goldmine pins on the canvas after every mutation, and reposition
//     them when the user moves the underlying elements
//
// No DOM, no JSX — this runs in Figma's sandboxed main thread.

import { emit, on, showUI } from "@create-figma-plugin/utilities";

import type {
  AddAttachmentsHandler,
  ConnectNotesHandler,
  CreateNoteHandler,
  CurrentUserHandler,
  DeleteNoteHandler,
  DisconnectNotesHandler,
  ErrorHandler,
  NotesLoadedHandler,
  PinsVisibilityHandler,
  PluginContextHandler,
  RemoveAttachmentHandler,
  SelectionChangedHandler,
  SelectNodeHandler,
  TogglePinsVisibilityHandler,
  UiReadyHandler,
  UpdateNoteHandler,
} from "./events";
import {
  arePinsVisible,
  isPinNode,
  renderPins,
  setPinsVisible,
} from "./pins";
import {
  addAttachments,
  connectNotes,
  createNote,
  deleteNote,
  disconnectNotes,
  listNotesForPage,
  refreshRelaunchHints,
  removeAttachment,
  snapshotCurrentUserAsAuthor,
  updateNote,
} from "./storage";
import type { FigmaNodeId, GoldmineNote, SelectionSummary } from "./types";

const RENDER_DEBOUNCE_MS = 150;
// After a render finishes we stay in "in progress" for a beat so that
// the documentchange events Figma fires *for our own writes* (which arrive
// asynchronously, after safeRenderPins resolves) get swallowed instead of
// triggering another render. Without this, every note write loops because
// `figma.root.setSharedPluginData` shows up as a non-pin change.
const POST_RENDER_SUPPRESS_MS = 250;

let renderInProgress = false;
let renderTimer: ReturnType<typeof setTimeout> | null = null;
let suppressionTimer: ReturnType<typeof setTimeout> | null = null;

export default function main(): void {
  showUI({ width: 380, height: 620 });

  on<UiReadyHandler>("UI_READY", async () => {
    pushPluginContext();
    pushCurrentUser();
    // One-time legacy fix-up: ensure every note's attached nodes carry the
    // relaunch button. Cheap on small files; skipped on large ones via the
    // plugin-data-only filter when the documentchange events fire.
    refreshRelaunchHints();
    pushPageNotes();
    pushSelection();
    pushPinsVisibility();
    await safeRenderPins();
  });

  // ---------- selection / page change wiring ----------

  figma.on("selectionchange", pushSelection);

  figma.on("currentpagechange", async () => {
    pushPageNotes();
    pushSelection();
    await safeRenderPins();
  });

  // ---------- documentchange: reposition pins when elements move ----------
  figma.on("documentchange", (event) => {
    if (renderInProgress) return;

    const externalChange = event.documentChanges.some((change) => {
      // Plugin-data writes (notes, the index, the visibility flag, pin
      // markers) never move anything on the canvas, so they should never
      // trigger a pin re-render.
      if (isPluginDataOnlyChange(change)) return false;
      // Skip any change inside our own pin frame.
      const node = "id" in change ? figma.getNodeById((change as { id: string }).id) : null;
      return !isPinNode(node);
    });
    if (!externalChange) return;

    if (renderTimer !== null) clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderTimer = null;
      void safeRenderPins();
    }, RENDER_DEBOUNCE_MS);
  });

  // ---------- CRUD ----------

  on<CreateNoteHandler>("CREATE_NOTE", async (payload) => {
    try {
      const author = snapshotCurrentUserAsAuthor();
      createNote(
        {
          attachedNodeIds: payload.attachedNodeIds,
          content: payload.content,
          parentNoteId: payload.parentNoteId ?? null,
          pinAnchor: payload.pinAnchor,
        },
        author,
      );
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<UpdateNoteHandler>("UPDATE_NOTE", async ({ id, patch }) => {
    try {
      updateNote(id, patch);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<DeleteNoteHandler>("DELETE_NOTE", async ({ id }) => {
    try {
      deleteNote(id);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<AddAttachmentsHandler>("ADD_ATTACHMENTS", async ({ id, nodeIds }) => {
    try {
      addAttachments(id, nodeIds);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<RemoveAttachmentHandler>("REMOVE_ATTACHMENT", async ({ id, nodeId }) => {
    try {
      removeAttachment(id, nodeId);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<ConnectNotesHandler>("CONNECT_NOTES", async ({ a, b }) => {
    try {
      connectNotes(a, b);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<DisconnectNotesHandler>("DISCONNECT_NOTES", async ({ a, b }) => {
    try {
      disconnectNotes(a, b);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<SelectNodeHandler>("SELECT_NODE", ({ nodeId }) => {
    const node = figma.getNodeById(nodeId);
    // `"visible" in node` narrows to SceneNode (PageNode/DocumentNode don't
    // have `visible`), which is exactly what selection + viewport expect.
    if (node && "visible" in node) {
      figma.currentPage.selection = [node];
      figma.viewport.scrollAndZoomIntoView([node]);
    }
  });

  on<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", async ({ visible }) => {
    setPinsVisible(visible);
    pushPinsVisibility();
    await safeRenderPins();
  });
}

// ---------- push helpers ----------

function pushPageNotes(): void {
  const notes = listNotesForPage(figma.currentPage.id);
  const nodeNames = resolveAttachedNodeNames(notes);
  emit<NotesLoadedHandler>("NOTES_LOADED", { notes, nodeNames });
}

function resolveAttachedNodeNames(
  notes: GoldmineNote[],
): Record<FigmaNodeId, string> {
  const out: Record<FigmaNodeId, string> = {};
  for (const note of notes) {
    for (const nodeId of note.attachedNodeIds) {
      if (out[nodeId] !== undefined) continue;
      const node = figma.getNodeById(nodeId);
      out[nodeId] = node && "name" in node ? (node as { name: string }).name : "(missing)";
    }
  }
  return out;
}

function pushSelection(): void {
  const selection: SelectionSummary[] = figma.currentPage.selection.map((node) => ({
    id: node.id,
    name: node.name,
    type: node.type,
  }));
  emit<SelectionChangedHandler>("SELECTION_CHANGED", { selection });
}

function pushCurrentUser(): void {
  const author = figma.currentUser ? snapshotCurrentUserAsAuthor() : null;
  emit<CurrentUserHandler>("CURRENT_USER", { author });
}

function pushPluginContext(): void {
  emit<PluginContextHandler>("PLUGIN_CONTEXT", {
    fileKey: figma.fileKey ?? null,
  });
}

function pushPinsVisibility(): void {
  emit<PinsVisibilityHandler>("PINS_VISIBILITY", { visible: arePinsVisible() });
}

function pushError(err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  emit<ErrorHandler>("ERROR", { message });
}

async function safeRenderPins(): Promise<void> {
  renderInProgress = true;
  try {
    await renderPins();
  } catch (err) {
    pushError(err);
  } finally {
    if (suppressionTimer !== null) clearTimeout(suppressionTimer);
    suppressionTimer = setTimeout(() => {
      renderInProgress = false;
      suppressionTimer = null;
    }, POST_RENDER_SUPPRESS_MS);
  }
}

interface PropertyChangeLike {
  type: string;
  properties?: unknown;
}

/** Returns true when the change touches only sharedPluginData / pluginData —
 *  i.e., nothing visible on the canvas moved. */
function isPluginDataOnlyChange(change: unknown): boolean {
  const c = change as PropertyChangeLike;
  if (c.type !== "PROPERTY_CHANGE") return false;
  if (!Array.isArray(c.properties)) return false;
  const props = c.properties as string[];
  if (props.length === 0) return false;
  return props.every(
    (p) => p === "pluginData" || p === "sharedPluginData" || p === "relaunchData",
  );
}
