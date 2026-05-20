// Typed event contracts between the plugin main thread and the UI iframe.
//
// We use `@create-figma-plugin/utilities`'s `EventHandler` shape so the
// `emit` and `on` calls are checked at compile time on both sides.

import type { EventHandler } from "@create-figma-plugin/utilities";
import type {
  FigmaNodeId,
  GoldmineNote,
  NoteAuthor,
  NoteContent,
  NoteId,
  PinAnchor,
  SelectionSummary,
  SlotLabels,
  TagName,
} from "./types";

// ---------- UI -> main ----------

export interface CreateNoteHandler extends EventHandler {
  name: "CREATE_NOTE";
  handler: (payload: {
    attachedNodeIds: FigmaNodeId[];
    content: NoteContent[];
    parentNoteId?: NoteId | null;
    pinAnchor?: PinAnchor;
    tag?: TagName;
  }) => void;
}

/** Update non-attachment fields on a note. Attachment changes go through
 *  ADD_ATTACHMENTS / REMOVE_ATTACHMENT so the per-node caches stay in sync. */
export interface UpdateNoteHandler extends EventHandler {
  name: "UPDATE_NOTE";
  handler: (payload: {
    id: NoteId;
    patch: Partial<
      Omit<GoldmineNote, "id" | "createdAt" | "attachedNodeIds" | "pageIds">
    >;
  }) => void;
}

export interface DeleteNoteHandler extends EventHandler {
  name: "DELETE_NOTE";
  handler: (payload: { id: NoteId }) => void;
}

export interface AddAttachmentsHandler extends EventHandler {
  name: "ADD_ATTACHMENTS";
  handler: (payload: { id: NoteId; nodeIds: FigmaNodeId[] }) => void;
}

export interface RemoveAttachmentHandler extends EventHandler {
  name: "REMOVE_ATTACHMENT";
  handler: (payload: { id: NoteId; nodeId: FigmaNodeId }) => void;
}

export interface ConnectNotesHandler extends EventHandler {
  name: "CONNECT_NOTES";
  handler: (payload: { a: NoteId; b: NoteId }) => void;
}

export interface DisconnectNotesHandler extends EventHandler {
  name: "DISCONNECT_NOTES";
  handler: (payload: { a: NoteId; b: NoteId }) => void;
}

/** Tell the main thread to focus and scroll a node into view. */
export interface SelectNodeHandler extends EventHandler {
  name: "SELECT_NODE";
  handler: (payload: { nodeId: FigmaNodeId }) => void;
}

/** Multi-element variant: selects all of `nodeIds` on the current page and
 *  zooms the viewport to the bounding box covering them. */
export interface SelectNodesHandler extends EventHandler {
  name: "SELECT_NODES";
  handler: (payload: { nodeIds: FigmaNodeId[] }) => void;
}

/** Switch pages if needed, then select+zoom the note's first attached
 *  element. Used to jump from a connected-nugget chip to its target. */
export interface JumpToNoteHandler extends EventHandler {
  name: "JUMP_TO_NOTE";
  handler: (payload: { noteId: NoteId }) => void;
}

/** UI is ready, please send initial state. */
export interface UiReadyHandler extends EventHandler {
  name: "UI_READY";
  handler: () => void;
}

/** UI -> main: flip the pin visibility flag. */
export interface TogglePinsVisibilityHandler extends EventHandler {
  name: "TOGGLE_PINS_VISIBILITY";
  handler: (payload: { visible: boolean }) => void;
}

/** UI -> main: resize the plugin window. Used by the image lightbox so the
 *  full-size view has somewhere to live. */
export interface ResizeUiHandler extends EventHandler {
  name: "RESIZE_UI";
  handler: (payload: { width: number; height: number }) => void;
}

// ---------- main -> UI ----------

export interface NotesLoadedHandler extends EventHandler {
  name: "NOTES_LOADED";
  handler: (payload: {
    notes: GoldmineNote[];
    /** Resolved display names for every attached node referenced by any of
     *  these notes. Lets the UI render "Attached to: Button, Heading"
     *  without a round-trip per ID. */
    nodeNames: Record<FigmaNodeId, string>;
    /** Every note in the file, keyed by id. Used by the UI when a note on
     *  the current page is linked to a note on another page — we need the
     *  target's nugget number and page hint to render the link chip. */
    allNotes: Record<NoteId, GoldmineNote>;
    /** Resolved display names for every page in the file. Used by
     *  cross-page features (the off-page link-mode candidate list and
     *  the "other page" hint on linked-nugget chips). */
    pageNames: Record<FigmaNodeId, string>;
    /** Page ids in the order they appear in the file. Lets the UI group
     *  cross-page candidates by their host page in a stable order. */
    pageOrder: FigmaNodeId[];
    /** Id of the currently open page. Lets the UI mark the "(current)"
     *  page group + skip the Switch button on its header. */
    currentPageId: FigmaNodeId;
    /** Note ids whose every attached element has been deleted from the
     *  file entirely (not "lives on another page" — actually missing).
     *  Computed in main with figma.getNodeById so we can distinguish
     *  the two cases; the UI's nodeNames map is current-page-scoped,
     *  which makes "every name is (missing)" produce false positives
     *  for cross-page nuggets shown in the All-pages tab. */
    orphanNoteIds: NoteId[];
  }) => void;
}

export interface SelectionChangedHandler extends EventHandler {
  name: "SELECTION_CHANGED";
  handler: (payload: { selection: SelectionSummary[] }) => void;
}

export interface CurrentUserHandler extends EventHandler {
  name: "CURRENT_USER";
  handler: (payload: { author: NoteAuthor | null }) => void;
}

/** Main -> UI: current pin visibility state. */
export interface PinsVisibilityHandler extends EventHandler {
  name: "PINS_VISIBILITY";
  handler: (payload: { visible: boolean }) => void;
}

/** Surface a transient error to the UI. */
export interface ErrorHandler extends EventHandler {
  name: "ERROR";
  handler: (payload: { message: string }) => void;
}

/** Main -> UI: file-level context that doesn't change during plugin life.
 *  Currently the file key (used for generating Figma deep links), the
 *  user's per-device `liteMode` preference, and whether the 3-step
 *  onboarding intro has already been dismissed. Both prefs are persisted
 *  to `figma.clientStorage`. */
export interface PluginContextHandler extends EventHandler {
  name: "PLUGIN_CONTEXT";
  handler: (payload: {
    fileKey: string | null;
    liteMode: boolean;
    onboardingDismissed: boolean;
    /** File-scoped slot labels — the human-readable name shown for each
     *  color tag in the picker, in pickers, in callouts, and anywhere
     *  else a slot is named in the UI. Persisted under figma.root
     *  sharedPluginData so every contributor to the file shares one
     *  taxonomy. */
    slotLabels: SlotLabels;
  }) => void;
}

/** UI -> main: persist a new slot-label mapping. Empty / whitespace-only
 *  labels reset to the default for that tag. After the write, main re-emits
 *  PLUGIN_CONTEXT so every open instance picks up the change. */
export interface SaveSlotLabelsHandler extends EventHandler {
  name: "SAVE_SLOT_LABELS";
  handler: (payload: { slotLabels: SlotLabels }) => void;
}

/** UI -> main: pairwise-connect every nugget in the given list (fully
 *  connected mesh). Used by the multi-select bulk-link flow. Existing
 *  pairwise connections are preserved (the underlying connectNotes call
 *  is idempotent). */
export interface BulkLinkNotesHandler extends EventHandler {
  name: "BULK_LINK_NOTES";
  handler: (payload: { noteIds: NoteId[] }) => void;
}

/** UI -> main: apply the given tag to every nugget in the list. */
export interface BulkRetagNotesHandler extends EventHandler {
  name: "BULK_RETAG_NOTES";
  handler: (payload: { noteIds: NoteId[]; tag: import("./types").TagName }) => void;
}

/** UI -> main: delete every nugget in the list (and clean up their
 *  attachments / image assets, same as a single delete). */
export interface BulkDeleteNotesHandler extends EventHandler {
  name: "BULK_DELETE_NOTES";
  handler: (payload: { noteIds: NoteId[] }) => void;
}

/** UI -> main: switch Figma's `currentPage` to the given page id. Used
 *  by the All-pages view's "Switch" button. */
export interface SwitchPageHandler extends EventHandler {
  name: "SWITCH_PAGE";
  handler: (payload: { pageId: FigmaNodeId }) => void;
}

/** Main -> UI: a pin on canvas was clicked (or the plugin was launched
 *  via the pin's relaunch button). The UI scrolls to + highlights the
 *  matching note row, with edge-case behavior for multi-select and link
 *  modes (toggle in bulk selection, or complete the link). */
export interface FocusNoteHandler extends EventHandler {
  name: "FOCUS_NOTE";
  handler: (payload: { noteId: NoteId }) => void;
}

/** UI -> main: temporarily halo every canvas pin tied to `noteId`.
 *  Sent on row hover. `noteId: null` clears any existing halo. The
 *  effect is applied via the pin frame's `effects` array, so it doesn't
 *  trigger a re-render (documentchange filter already ignores
 *  pin-internal changes). */
export interface HighlightPinHandler extends EventHandler {
  name: "HIGHLIGHT_PIN";
  handler: (payload: { noteId: NoteId | null }) => void;
}

/** UI -> main: write the user's lite-mode preference to clientStorage.
 *  Lite mode suppresses motion and decorative effects (grain, cursor-glow,
 *  confetti, draw-on animations) for users who want a quieter or
 *  lower-overhead plugin window. Stored per-user, per-device. */
export interface SetLiteModeHandler extends EventHandler {
  name: "SET_LITE_MODE";
  handler: (payload: { liteMode: boolean }) => void;
}

/** UI -> main: mark the 3-step onboarding intro as dismissed, so returning
 *  users skip straight to the main panel on next open. Stored per-user,
 *  per-device in clientStorage. */
export interface SetOnboardingDismissedHandler extends EventHandler {
  name: "SET_ONBOARDING_DISMISSED";
  handler: (payload: { dismissed: boolean }) => void;
}

// ---------- image events ----------
//
// Uploading: UI reads file bytes, emits UPLOAD_IMAGE with a temp id; main
// creates an asset rectangle on the Goldmine Assets page and emits
// IMAGE_UPLOADED with the permanent imageNodeId. The temp id lets the UI
// match the response back to the right placeholder while the user might
// be uploading multiple images at once.
//
// Loading (for display): UI emits REQUEST_IMAGE; main reads the image
// bytes off the asset rectangle's fill hash and emits IMAGE_LOADED.

export interface UploadImageHandler extends EventHandler {
  name: "UPLOAD_IMAGE";
  handler: (payload: {
    tempId: string;
    bytes: Uint8Array;
    mimeType: string;
    alt?: string;
  }) => void;
}

export interface ImageUploadedHandler extends EventHandler {
  name: "IMAGE_UPLOADED";
  handler: (payload: {
    tempId: string;
    imageNodeId: FigmaNodeId;
    width: number;
    height: number;
  }) => void;
}

export interface ImageUploadFailedHandler extends EventHandler {
  name: "IMAGE_UPLOAD_FAILED";
  handler: (payload: { tempId: string; message: string }) => void;
}

export interface RequestImageHandler extends EventHandler {
  name: "REQUEST_IMAGE";
  handler: (payload: { imageNodeId: FigmaNodeId }) => void;
}

export interface ImageLoadedHandler extends EventHandler {
  name: "IMAGE_LOADED";
  handler: (payload: {
    imageNodeId: FigmaNodeId;
    bytes: Uint8Array;
    mimeType: string;
  }) => void;
}

export interface ImageNotFoundHandler extends EventHandler {
  name: "IMAGE_NOT_FOUND";
  handler: (payload: { imageNodeId: FigmaNodeId }) => void;
}
