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
  }) => void;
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
