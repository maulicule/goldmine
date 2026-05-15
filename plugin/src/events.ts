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
} from "./types";

// ---------- UI -> main ----------

export interface CreateNoteHandler extends EventHandler {
  name: "CREATE_NOTE";
  handler: (payload: {
    attachedNodeIds: FigmaNodeId[];
    content: NoteContent[];
    parentNoteId?: NoteId | null;
    pinAnchor?: PinAnchor;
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

// ---------- main -> UI ----------

export interface NotesLoadedHandler extends EventHandler {
  name: "NOTES_LOADED";
  handler: (payload: {
    notes: GoldmineNote[];
    /** Resolved display names for every attached node referenced by any of
     *  these notes. Lets the UI render "Attached to: Button, Heading"
     *  without a round-trip per ID. */
    nodeNames: Record<FigmaNodeId, string>;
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
 *  Currently the file key (used for generating Figma deep links). */
export interface PluginContextHandler extends EventHandler {
  name: "PLUGIN_CONTEXT";
  handler: (payload: { fileKey: string | null }) => void;
}
