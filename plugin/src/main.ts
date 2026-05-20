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
  BulkDeleteNotesHandler,
  BulkLinkNotesHandler,
  BulkRetagNotesHandler,
  ConnectNotesHandler,
  CreateNoteHandler,
  CurrentUserHandler,
  DeleteNoteHandler,
  DisconnectNotesHandler,
  ErrorHandler,
  FocusNoteHandler,
  HighlightPinHandler,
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
  SaveSlotLabelsHandler,
  SelectionChangedHandler,
  SelectNodeHandler,
  SelectNodesHandler,
  SetLiteModeHandler,
  SetOnboardingDismissedHandler,
  SwitchPageHandler,
  TogglePinsVisibilityHandler,
  UiReadyHandler,
  UpdateNoteHandler,
  UploadImageHandler,
} from "./events";
import {
  arePinsVisible,
  markerInfoFor,
  pinInfoFor,
  renderPins,
  setPinHover,
  setPinsVisible,
} from "./pins";
import type { MarkerSelectionInfo, PinSelectionInfo } from "./pins";
import {
  addAttachments,
  assignMissingNoteNumbers,
  bulkDeleteNotes,
  bulkLinkNotes,
  bulkRetagNotes,
  claimImageAsset,
  cleanupOrphanedAssets,
  connectNotes,
  createImageAsset,
  createNote,
  deleteNote,
  disconnectNotes,
  getImageAssetBytes,
  getNote,
  getSlotLabels,
  listAllNotes,
  listNotesForPage,
  migrateLooseAssetsIntoFrames,
  reconcileImageAssets,
  relayoutAssetFrames,
  refreshRelaunchHints,
  removeAttachment,
  setSlotLabels,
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
    // Re-stack every asset at the canonical 40px gap so legacy files
    // (created with tighter spacing) display correctly without manual
    // fix-up. Idempotent on already-tidy pages.
    relayoutAssetFrames();
    pushPageNotes();
    pushSelection();
    pushPinsVisibility();
    await safeRenderPins();
    // If the plugin was launched by clicking a pin's relaunch button,
    // selection already contains that pin. Swap it for the underlying
    // element and tell the UI to focus the nugget. Markers are checked
    // first for the same reason as the selectionchange handler.
    if (!(await handleMarkerSelectionIfAny())) {
      handlePinSelectionIfAny();
    }
  });

  // ---------- selection / page change wiring ----------

  figma.on("selectionchange", () => {
    // Marker selection is checked first because a marker click never
    // happens "by accident" — it always means "take me to the linked
    // nugget on its page". Pins are checked next: selecting one swaps
    // to the underlying element + focuses the row. Any other selection
    // falls through to the standard push.
    void (async () => {
      if (await handleMarkerSelectionIfAny()) return;
      if (handlePinSelectionIfAny()) return;
      pushSelection();
    })();
  });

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
      // Note: we *don't* filter out changes inside our own pin / marker
      // frames anymore. Pins and markers are now unlocked (so canvas
      // single-clicks can select them), which means the user can also
      // drag them by accident. Allowing pin-geometry changes through
      // triggers a re-render, which snaps them back to the correct
      // position. The renderInProgress flag (set above) is the loop
      // guard for our own writes.
      return true;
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
      // Cascade: any threaded replies are deleted before the parent so
      // we don't leave orphaned children with a broken parentNoteId.
      // listAllNotes is iterated once here; recursive cascade would
      // matter for deeper threads but isn't necessary at v1's 1-level
      // nesting.
      const parent = getNote(id);
      const parentNumber = parent?.noteNumber ?? null;
      const replies = listAllNotes().filter((n) => n.parentNoteId === id);
      for (const reply of replies) {
        deleteNote(reply.id);
      }
      deleteNote(id);
      pushPageNotes();
      await safeRenderPins();
      // Cascade-aware confirmation toast — surfaces the reply count so
      // the user sees exactly what was removed (especially important
      // when a single Delete press wipes a multi-reply thread).
      const subject =
        parentNumber !== null ? `nugget ${parentNumber}` : "nugget";
      const message =
        replies.length === 0
          ? `Deleted ${subject}`
          : `Deleted ${subject} and ${replies.length} ${
              replies.length === 1 ? "reply" : "replies"
            }`;
      figma.notify(message, { timeout: 2400 });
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

  on<BulkLinkNotesHandler>("BULK_LINK_NOTES", async ({ noteIds }) => {
    try {
      bulkLinkNotes(noteIds);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<BulkRetagNotesHandler>("BULK_RETAG_NOTES", async ({ noteIds, tag }) => {
    try {
      bulkRetagNotes(noteIds, tag);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<BulkDeleteNotesHandler>("BULK_DELETE_NOTES", async ({ noteIds }) => {
    try {
      bulkDeleteNotes(noteIds);
      pushPageNotes();
      await safeRenderPins();
    } catch (err) {
      pushError(err);
    }
  });

  on<SwitchPageHandler>("SWITCH_PAGE", ({ pageId }) => {
    const page = figma.getNodeById(pageId);
    if (page && page.type === "PAGE") {
      figma.currentPage = page;
    }
  });

  on<HighlightPinHandler>("HIGHLIGHT_PIN", ({ noteId }) => {
    setPinHover(noteId);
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
    // Only keep the nodes that actually live on the current page —
    // notes can be attached across pages, and assigning a cross-page
    // node to `currentPage.selection` throws Figma's "selection of a
    // page can only include nodes in that page" runtime error. The
    // panel-side affordance is scoped to the current page, so this
    // matches user expectation: clicking Select N on a nugget shows
    // the N-on-this-page subset, silently ignoring the rest.
    const nodes: SceneNode[] = [];
    for (const id of nodeIds) {
      const node = figma.getNodeById(id);
      if (!node || !("visible" in node)) continue;
      let parent: BaseNode | null = node;
      while (parent && parent.type !== "PAGE") parent = parent.parent;
      if (parent && parent.id === figma.currentPage.id) {
        nodes.push(node as SceneNode);
      }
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
    // Select every attached element that lives on the (now-)current page
    // and zoom the viewport to the bounding box covering them. Notes can
    // be attached to multiple elements — selecting all of them at once is
    // the natural "jump to this nugget" behavior.
    const targets: SceneNode[] = [];
    for (const nodeId of note.attachedNodeIds) {
      const node = figma.getNodeById(nodeId);
      if (!node || !("visible" in node)) continue;
      // Walk up to verify the node is on the current page (some attached
      // ids may point to elements on other pages for cross-page nuggets).
      let parent: BaseNode | null = node;
      while (parent && parent.type !== "PAGE") parent = parent.parent;
      if (parent && parent.id === figma.currentPage.id) {
        targets.push(node);
      }
    }
    if (targets.length === 0) return;
    figma.currentPage.selection = targets;
    figma.viewport.scrollAndZoomIntoView(targets);
  });

  on<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", async ({ visible }) => {
    setPinsVisible(visible);
    pushPinsVisibility();
    await safeRenderPins();
    figma.notify(visible ? "Pins shown on canvas" : "Pins hidden", { timeout: 2000 });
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
    figma.notify(
      liteMode ? "Lite mode on — motion reduced" : "Lite mode off — effects restored",
      { timeout: 2000 },
    );
  });

  on<SetOnboardingDismissedHandler>("SET_ONBOARDING_DISMISSED", async ({ dismissed }) => {
    onboardingDismissedCache = dismissed;
    try {
      await figma.clientStorage.setAsync(ONBOARDING_STORAGE_KEY, dismissed);
    } catch {
      // Same best-effort approach as lite mode.
    }
  });

  on<SaveSlotLabelsHandler>("SAVE_SLOT_LABELS", ({ slotLabels }) => {
    try {
      setSlotLabels(slotLabels);
      // Re-push context so the UI's slotLabels state reflects the
      // normalized values (blanks reset to defaults, long inputs are
      // truncated). pushPageNotes doesn't carry slot labels, so we
      // explicitly bounce context here.
      pushPluginContext();
      figma.notify("Slot labels saved", { timeout: 1800 });
    } catch (err) {
      pushError(err);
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
  // Page directory — name lookup + canonical order — used by the
  // cross-page link-mode candidate list and the "other page" chip hint.
  const pageNames: Record<FigmaNodeId, string> = {};
  const pageOrder: FigmaNodeId[] = [];
  for (const page of figma.root.children) {
    if (page.type !== "PAGE") continue;
    pageNames[page.id] = page.name;
    pageOrder.push(page.id);
  }
  // Orphan detection runs against ALL notes (not just current-page
  // notes) so the All-pages tab gets accurate badges. A nugget is
  // orphan only when every one of its attached node ids fails to
  // resolve via figma.getNodeById — which is the genuine "deleted
  // from the file" signal. Cross-page attachments resolve fine here,
  // so they no longer trigger the badge.
  const orphanNoteIds: NoteId[] = [];
  for (const note of Object.values(allNotes)) {
    if (note.attachedNodeIds.length === 0) continue;
    const everyMissing = note.attachedNodeIds.every(
      (id) => figma.getNodeById(id) === null,
    );
    if (everyMissing) orphanNoteIds.push(note.id);
  }
  emit<NotesLoadedHandler>("NOTES_LOADED", {
    notes,
    nodeNames,
    allNotes,
    pageNames,
    pageOrder,
    currentPageId: figma.currentPage.id,
    orphanNoteIds,
  });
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
    slotLabels: getSlotLabels(),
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

/** Walks the current page's selection looking for a Goldmine pin. If one
 *  is found, swaps selection to the pin's attached element (pins are
 *  decorative; the user's "real" intent is the underlying element), tells
 *  the UI to focus the matching nugget, and returns true so the caller
 *  knows it doesn't need to push selection (the swap triggers another
 *  selectionchange that handles it). Returns false when no pin is in
 *  the selection. */
function handlePinSelectionIfAny(): boolean {
  let pinHit: PinSelectionInfo | null = null;
  for (const node of figma.currentPage.selection) {
    const info = pinInfoFor(node);
    if (info) {
      pinHit = info;
      break;
    }
  }
  if (!pinHit) return false;
  const attached = figma.getNodeById(pinHit.attachedNodeId);
  // `"visible" in attached` narrows to SceneNode — exactly what selection
  // expects, and excludes Page/Document automatically.
  // Also verify the attached node actually lives on the current page;
  // if it was moved to another page since the pin was drawn, assigning
  // it to `currentPage.selection` would throw "selection of a page can
  // only include nodes in that page". In that case we still emit the
  // focus event so the panel scrolls to the row.
  if (attached && "visible" in attached) {
    let p: BaseNode | null = attached;
    while (p && p.type !== "PAGE") p = p.parent;
    if (p && p.id === figma.currentPage.id) {
      figma.currentPage.selection = [attached];
    }
  }
  // Push the selection synchronously BEFORE the focus event so the UI
  // receives SELECTION_CHANGED first. Otherwise the row in the
  // "Nuggets on this selection" section isn't rendered yet when the
  // focus useEffect runs document.querySelector, and the scroll lands
  // on the duplicate row deep in the main page list instead.
  pushSelection();
  emit<FocusNoteHandler>("FOCUS_NOTE", { noteId: pinHit.noteId });
  return true;
}

/** Walks the current page's selection looking for a Goldmine cross-page
 *  link marker. If one is found: switches Figma to the target nugget's
 *  page (if not already there), waits one tick for the page swap to
 *  settle, selects the target's first attached element, and emits
 *  FOCUS_NOTE so the panel scrolls + flashes the target row. Returns
 *  true so the selectionchange caller skips its normal push-selection
 *  path (the page switch will re-fire selectionchange on the new page
 *  and push from there). */
async function handleMarkerSelectionIfAny(): Promise<boolean> {
  let markerHit: MarkerSelectionInfo | null = null;
  for (const node of figma.currentPage.selection) {
    const info = markerInfoFor(node);
    if (info) {
      markerHit = info;
      break;
    }
  }
  if (!markerHit) return false;
  const target = getNote(markerHit.targetNoteId);
  if (!target) {
    figma.notify("Linked nugget no longer exists.", { timeout: 1800 });
    figma.currentPage.selection = [];
    return true;
  }

  // Pick the target page. Prefer the note's cached pageIds[0]; fall
  // back to walking up from the first resolvable attached node so a
  // stale cache (element moved between pages since last write) doesn't
  // strand us. If neither resolves to a real page, we still emit
  // FOCUS_NOTE so the panel can react.
  let targetPage: PageNode | null = null;
  const cachedPageId = target.pageIds[0];
  if (cachedPageId) {
    const candidate = figma.getNodeById(cachedPageId);
    if (candidate && candidate.type === "PAGE") {
      targetPage = candidate;
    }
  }
  if (!targetPage) {
    for (const nodeId of target.attachedNodeIds) {
      const node = figma.getNodeById(nodeId);
      if (!node) continue;
      let p: BaseNode | null = node;
      while (p && p.type !== "PAGE") p = p.parent;
      if (p && p.type === "PAGE") {
        targetPage = p;
        break;
      }
    }
  }

  if (targetPage) {
    if (figma.currentPage.id !== targetPage.id) {
      // setCurrentPageAsync is the supported way to switch pages in
      // Figma's typed plugin API. The await keeps us from selecting
      // before the page swap has resolved.
      await figma.setCurrentPageAsync(targetPage);
    }
    // Gather every attachment that *actually* lives on the now-current
    // page. Skipping cross-page strays avoids the "selection of a page
    // can only include nodes in that page" runtime error, which fires
    // whenever the cached pageIds drift from where the nodes live.
    const onPageTargets: SceneNode[] = [];
    for (const nodeId of target.attachedNodeIds) {
      const node = figma.getNodeById(nodeId);
      if (!node || !("visible" in node)) continue;
      let p: BaseNode | null = node;
      while (p && p.type !== "PAGE") p = p.parent;
      if (p && p.id === figma.currentPage.id) {
        onPageTargets.push(node as SceneNode);
      }
    }
    if (onPageTargets.length > 0) {
      figma.currentPage.selection = onPageTargets;
      figma.viewport.scrollAndZoomIntoView(onPageTargets);
    }
  }
  // Push selection synchronously before the focus event — same race-
  // condition reasoning as handlePinSelectionIfAny. Ensures the
  // "Nuggets on this selection" row has rendered in the UI by the
  // time the scroll-into-view effect runs.
  pushSelection();
  emit<FocusNoteHandler>("FOCUS_NOTE", { noteId: markerHit.targetNoteId });
  return true;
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
