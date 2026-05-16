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
  ImageLoadedHandler,
  ImageNotFoundHandler,
  ImageUploadFailedHandler,
  ImageUploadedHandler,
  JumpToNoteHandler,
  NotesLoadedHandler,
  PinsVisibilityHandler,
  PluginContextHandler,
  RemoveAttachmentHandler,
  RequestImageHandler,
  ResizeUiHandler,
  SelectionChangedHandler,
  SelectNodeHandler,
  SelectNodesHandler,
  SetLiteModeHandler,
  SetOnboardingDismissedHandler,
  TogglePinsVisibilityHandler,
  UiReadyHandler,
  UpdateNoteHandler,
  UploadImageHandler,
} from "./events";
import {
  arePinsVisible,
  isPinNode,
  renderPins,
  setPinsVisible,
} from "./pins";
import {
  addAttachments,
  assignMissingNoteNumbers,
  claimImageAsset,
  cleanupOrphanedAssets,
  connectNotes,
  createImageAsset,
  createNote,
  deleteNote,
  disconnectNotes,
  getImageAssetBytes,
  getNote,
  listAllNotes,
  listNotesForPage,
  migrateLooseAssetsIntoFrames,
  reconcileImageAssets,
  refreshRelaunchHints,
  removeAttachment,
  snapshotCurrentUserAsAuthor,
  updateNote,
} from "./storage";
import type { FigmaNodeId, GoldmineNote, NoteId, SelectionSummary } from "./types";

const RENDER_DEBOUNCE_MS = 150;
const LITE_MODE_STORAGE_KEY = "goldmine:liteMode";
const ONBOARDING_STORAGE_KEY = "goldmine:onboardingDismissed";

// Cached so pushPluginContext can stay synchronous after the one-time
// async read on plugin start.
let liteModeCache = false;
let onboardingDismissedCache = false;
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
    // Read the user's persistent preferences before the first context push
    // so the UI starts in the right state on every reopen.
    liteModeCache = await readLiteMode();
    onboardingDismissedCache = await readOnboardingDismissed();
    pushPluginContext();
    pushCurrentUser();
    // Order matters: backfill nugget numbers first so the migration that
    // wraps legacy loose assets in frames can name them by nugget number.
    assignMissingNoteNumbers();
    refreshRelaunchHints();
    // Sweep image assets whose owning note no longer exists, or that never
    // got attached to a note (a cancelled upload).
    cleanupOrphanedAssets();
    // Then wrap any remaining loose image rectangles in `Goldmine nugget N`
    // frames so editors can navigate them.
    migrateLooseAssetsIntoFrames();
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
      const note = createNote(
        {
          attachedNodeIds: payload.attachedNodeIds,
          content: payload.content,
          parentNoteId: payload.parentNoteId ?? null,
          pinAnchor: payload.pinAnchor,
          tag: payload.tag,
        },
        author,
      );
      // Claim ownership of every image referenced in the new note's content
      // so the orphan sweep on next open won't kill them. This also renames
      // the wrapping asset frame to `Goldmine nugget N`.
      for (const block of note.content) {
        if (block.type === "image") {
          claimImageAsset(block.imageNodeId, note.id, note.noteNumber);
        }
      }
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<UpdateNoteHandler>("UPDATE_NOTE", async ({ id, patch }) => {
    try {
      const before = getNote(id);
      const oldContent = before?.content ?? [];
      const updated = updateNote(id, patch);
      // Diff image content: claim new images, remove images no longer kept.
      if (patch.content) {
        reconcileImageAssets(id, updated.noteNumber, oldContent, updated.content);
      }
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
    if (!node || !("visible" in node)) return;
    // If the node lives on a different page (e.g. an image asset on the
    // hidden Goldmine Assets page), switch to that page first so the
    // selection + zoom actually become visible.
    let parent: BaseNode | null = node;
    while (parent && parent.type !== "PAGE") parent = parent.parent;
    if (parent && parent.type === "PAGE" && figma.currentPage.id !== parent.id) {
      figma.currentPage = parent;
    }
    figma.currentPage.selection = [node];
    figma.viewport.scrollAndZoomIntoView([node]);
  });

  on<SelectNodesHandler>("SELECT_NODES", ({ nodeIds }) => {
    const nodes: SceneNode[] = [];
    for (const id of nodeIds) {
      const node = figma.getNodeById(id);
      if (node && "visible" in node) nodes.push(node);
    }
    if (nodes.length === 0) return;
    figma.currentPage.selection = nodes;
    figma.viewport.scrollAndZoomIntoView(nodes);
  });

  on<JumpToNoteHandler>("JUMP_TO_NOTE", async ({ noteId }) => {
    const note = getNote(noteId);
    if (!note) return;
    // Pick a page the note lives on. Prefer the current page if the note has
    // an attachment here; otherwise the first known page.
    const targetPageId = note.pageIds.includes(figma.currentPage.id)
      ? figma.currentPage.id
      : note.pageIds[0];
    if (!targetPageId) return;
    if (figma.currentPage.id !== targetPageId) {
      const pageNode = figma.getNodeById(targetPageId);
      if (pageNode && pageNode.type === "PAGE") {
        figma.currentPage = pageNode;
      }
    }
    // Now select the first attached element that's on this page.
    for (const nodeId of note.attachedNodeIds) {
      const node = figma.getNodeById(nodeId);
      if (!node || !("visible" in node)) continue;
      // Walk up to verify the node is on the (now-)current page.
      let parent: BaseNode | null = node;
      while (parent && parent.type !== "PAGE") parent = parent.parent;
      if (parent && parent.id === figma.currentPage.id) {
        figma.currentPage.selection = [node];
        figma.viewport.scrollAndZoomIntoView([node]);
        break;
      }
    }
  });

  on<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", async ({ visible }) => {
    setPinsVisible(visible);
    pushPinsVisibility();
    await safeRenderPins();
  });

  on<ResizeUiHandler>("RESIZE_UI", ({ width, height }) => {
    // Clamp so we can't accidentally collapse the window or go off-screen.
    figma.ui.resize(Math.max(200, Math.min(2000, width)), Math.max(200, Math.min(1400, height)));
  });

  on<SetLiteModeHandler>("SET_LITE_MODE", async ({ liteMode }) => {
    liteModeCache = liteMode;
    try {
      await figma.clientStorage.setAsync(LITE_MODE_STORAGE_KEY, liteMode);
    } catch {
      // clientStorage write is best-effort; the UI is already updated
      // optimistically, so a transient failure just means the preference
      // doesn't survive the next reload.
    }
  });

  on<SetOnboardingDismissedHandler>("SET_ONBOARDING_DISMISSED", async ({ dismissed }) => {
    onboardingDismissedCache = dismissed;
    try {
      await figma.clientStorage.setAsync(ONBOARDING_STORAGE_KEY, dismissed);
    } catch {
      // Same best-effort approach as lite mode.
    }
  });

  // ---------- image upload / load ----------

  on<UploadImageHandler>("UPLOAD_IMAGE", async ({ tempId, bytes, mimeType }) => {
    try {
      const { imageNodeId, width, height } = await createImageAsset(bytes, mimeType);
      emit<ImageUploadedHandler>("IMAGE_UPLOADED", {
        tempId,
        imageNodeId,
        width,
        height,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      emit<ImageUploadFailedHandler>("IMAGE_UPLOAD_FAILED", { tempId, message });
    }
  });

  on<RequestImageHandler>("REQUEST_IMAGE", async ({ imageNodeId }) => {
    try {
      const result = await getImageAssetBytes(imageNodeId);
      if (!result) {
        emit<ImageNotFoundHandler>("IMAGE_NOT_FOUND", { imageNodeId });
        return;
      }
      emit<ImageLoadedHandler>("IMAGE_LOADED", {
        imageNodeId,
        bytes: result.bytes,
        mimeType: result.mimeType,
      });
    } catch {
      emit<ImageNotFoundHandler>("IMAGE_NOT_FOUND", { imageNodeId });
    }
  });
}

// ---------- push helpers ----------

function pushPageNotes(): void {
  const notes = listNotesForPage(figma.currentPage.id);
  const nodeNames = resolveAttachedNodeNames(notes);
  const allNotes: Record<NoteId, GoldmineNote> = {};
  for (const note of listAllNotes()) {
    allNotes[note.id] = note;
  }
  emit<NotesLoadedHandler>("NOTES_LOADED", { notes, nodeNames, allNotes });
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
    liteMode: liteModeCache,
    onboardingDismissed: onboardingDismissedCache,
  });
}

async function readLiteMode(): Promise<boolean> {
  try {
    const value = await figma.clientStorage.getAsync(LITE_MODE_STORAGE_KEY);
    return value === true;
  } catch {
    return false;
  }
}

async function readOnboardingDismissed(): Promise<boolean> {
  try {
    const value = await figma.clientStorage.getAsync(ONBOARDING_STORAGE_KEY);
    return value === true;
  } catch {
    return false;
  }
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
