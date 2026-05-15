// Plugin UI (Preact, runs in an iframe).
//
// Scope as of this build: text + URL + image notes attached to one or many
// Figma elements; show/hide canvas pins; edit, delete, manage attachments
// per note; copy a Figma deep-link share URL. Note-to-note linking +
// connector lines come next; the data model already supports them.

import {
  Button,
  Container,
  Divider,
  IconButton,
  IconCheck24,
  IconCopySmall24,
  IconInsertSmall24,
  IconLinkSmall24,
  IconLinkedobjectSmall24,
  IconPencilSmall24,
  IconTrash24,
  Muted,
  render,
  Text,
  Textbox,
  TextboxMultiline,
  VerticalSpace,
} from "@create-figma-plugin/ui";
import { emit, on } from "@create-figma-plugin/utilities";
import { Fragment, h, JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";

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
  TogglePinsVisibilityHandler,
  UiReadyHandler,
  UpdateNoteHandler,
  UploadImageHandler,
} from "./events";
import type {
  FigmaNodeId,
  GoldmineNote,
  ImageContent,
  ImageCropRect,
  NoteAuthor,
  NoteContent,
  NoteId,
  SelectionSummary,
  UrlContent,
} from "./types";

type Rotation = 0 | 90 | 180 | 270;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_UI_SIZE = { width: 380, height: 620 };
const LIGHTBOX_UI_SIZE = { width: 900, height: 700 };

/** A composer-side image entry. New uploads have a `blobUrl` for preview;
 *  existing images (when editing a saved note) have only `imageNodeId` and
 *  rely on `imageCache` for their preview. `rotation` and `crop` are the
 *  non-destructive edits applied to the source on display. */
interface DraftImage {
  tempId: string;
  status: "uploading" | "ready" | "failed";
  imageNodeId?: FigmaNodeId;
  blobUrl?: string;
  mimeType?: string;
  error?: string;
  rotation: Rotation;
  crop: ImageCropRect | null;
}

type ImageCache = Record<FigmaNodeId, string | "loading" | "failed">;

function Plugin(): JSX.Element {
  const [notes, setNotes] = useState<GoldmineNote[]>([]);
  const [allNotes, setAllNotes] = useState<Record<NoteId, GoldmineNote>>({});
  const [nodeNames, setNodeNames] = useState<Record<FigmaNodeId, string>>({});
  const [selection, setSelection] = useState<SelectionSummary[]>([]);
  const [, setAuthor] = useState<NoteAuthor | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [draftText, setDraftText] = useState<string>("");
  const [draftLinks, setDraftLinks] = useState<UrlContent[]>([]);
  const [draftImages, setDraftImages] = useState<DraftImage[]>([]);

  const [editingNoteId, setEditingNoteId] = useState<NoteId | null>(null);
  const [editingText, setEditingText] = useState<string>("");
  const [editingLinks, setEditingLinks] = useState<UrlContent[]>([]);
  const [editingImages, setEditingImages] = useState<DraftImage[]>([]);

  const [managingNoteId, setManagingNoteId] = useState<NoteId | null>(null);
  const [pinsVisible, setPinsVisible] = useState<boolean>(true);
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<NoteId | null>(null);
  /** When true, motion + decorative effects (grain, glow, confetti,
   *  draw-on animations) are suppressed. Persisted to clientStorage; loaded
   *  once on UI_READY and toggled by the lite-mode button in the header. */
  const [liteMode, setLiteMode] = useState<boolean>(false);

  const [imageCache, setImageCache] = useState<ImageCache>({});
  const [viewingImageSrc, setViewingImageSrc] = useState<string | null>(null);
  const [imageEditorTarget, setImageEditorTarget] = useState<
    { tempId: string; source: "draft" | "editing" } | null
  >(null);
  const [confirmingDeleteNoteId, setConfirmingDeleteNoteId] = useState<NoteId | null>(null);
  const [linkingFromNoteId, setLinkingFromNoteId] = useState<NoteId | null>(null);

  useEffect(() => {
    const offNotes = on<NotesLoadedHandler>(
      "NOTES_LOADED",
      ({ notes, nodeNames, allNotes }) => {
        setNotes(notes);
        setNodeNames(nodeNames);
        setAllNotes(allNotes);
      },
    );
    const offSel = on<SelectionChangedHandler>("SELECTION_CHANGED", ({ selection }) =>
      setSelection(selection),
    );
    const offUser = on<CurrentUserHandler>("CURRENT_USER", ({ author }) => setAuthor(author));
    const offErr = on<ErrorHandler>("ERROR", ({ message }) => setError(message));
    const offVis = on<PinsVisibilityHandler>("PINS_VISIBILITY", ({ visible }) =>
      setPinsVisible(visible),
    );
    const offCtx = on<PluginContextHandler>("PLUGIN_CONTEXT", (ctx) => {
      setFileKey(ctx.fileKey);
      setLiteMode(ctx.liteMode);
    });
    const offImgUp = on<ImageUploadedHandler>(
      "IMAGE_UPLOADED",
      ({ tempId, imageNodeId }) => {
        applyToImage(setDraftImages, tempId, (img) => ({
          ...img,
          status: "ready",
          imageNodeId,
        }));
        applyToImage(setEditingImages, tempId, (img) => ({
          ...img,
          status: "ready",
          imageNodeId,
        }));
      },
    );
    const offImgFail = on<ImageUploadFailedHandler>(
      "IMAGE_UPLOAD_FAILED",
      ({ tempId, message }) => {
        applyToImage(setDraftImages, tempId, (img) => ({
          ...img,
          status: "failed",
          error: message,
        }));
        applyToImage(setEditingImages, tempId, (img) => ({
          ...img,
          status: "failed",
          error: message,
        }));
      },
    );
    const offImgLoaded = on<ImageLoadedHandler>(
      "IMAGE_LOADED",
      ({ imageNodeId, bytes, mimeType }) => {
        // Cast: TS 5.x widened Uint8Array to permit SharedArrayBuffer
        // backings, but Blob's signature only accepts plain ArrayBuffer.
        // The bytes here are always plain — they came through structured
        // clone from main.
        const blob = new Blob([bytes as unknown as BlobPart], { type: mimeType });
        const url = URL.createObjectURL(blob);
        setImageCache((prev) => {
          const existing = prev[imageNodeId];
          if (typeof existing === "string" && existing.startsWith("blob:")) {
            URL.revokeObjectURL(existing);
          }
          return { ...prev, [imageNodeId]: url };
        });
      },
    );
    const offImgMissing = on<ImageNotFoundHandler>("IMAGE_NOT_FOUND", ({ imageNodeId }) => {
      setImageCache((prev) => ({ ...prev, [imageNodeId]: "failed" }));
    });

    emit<UiReadyHandler>("UI_READY");
    return () => {
      offNotes();
      offSel();
      offUser();
      offErr();
      offVis();
      offCtx();
      offImgUp();
      offImgFail();
      offImgLoaded();
      offImgMissing();
    };
  }, []);

  function handleTogglePins(): void {
    const next = !pinsVisible;
    setPinsVisible(next);
    emit<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", { visible: next });
  }

  function handleToggleLiteMode(): void {
    // Optimistic update: flip the UI state immediately, then ask main to
    // persist. We don't wait for a confirmation; a failed write just means
    // the preference doesn't survive the next reload.
    const next = !liteMode;
    setLiteMode(next);
    emit<SetLiteModeHandler>("SET_LITE_MODE", { liteMode: next });
  }

  function handleViewFullSize(src: string): void {
    setViewingImageSrc(src);
    emit<ResizeUiHandler>("RESIZE_UI", LIGHTBOX_UI_SIZE);
  }

  function handleCloseLightbox(): void {
    setViewingImageSrc(null);
    emit<ResizeUiHandler>("RESIZE_UI", DEFAULT_UI_SIZE);
  }

  function handleStartImageEdit(tempId: string, source: "draft" | "editing"): void {
    setImageEditorTarget({ tempId, source });
    emit<ResizeUiHandler>("RESIZE_UI", LIGHTBOX_UI_SIZE);
  }

  function handleCancelImageEdit(): void {
    setImageEditorTarget(null);
    emit<ResizeUiHandler>("RESIZE_UI", DEFAULT_UI_SIZE);
  }

  function handleConfirmImageEdit(rotation: Rotation, crop: ImageCropRect | null): void {
    if (!imageEditorTarget) return;
    const setter =
      imageEditorTarget.source === "draft" ? setDraftImages : setEditingImages;
    const targetId = imageEditorTarget.tempId;
    setter((prev) =>
      prev.map((i) => (i.tempId === targetId ? { ...i, rotation, crop } : i)),
    );
    setImageEditorTarget(null);
    emit<ResizeUiHandler>("RESIZE_UI", DEFAULT_UI_SIZE);
  }

  const imageBeingEdited = useMemo(() => {
    if (!imageEditorTarget) return null;
    const list =
      imageEditorTarget.source === "draft" ? draftImages : editingImages;
    return list.find((i) => i.tempId === imageEditorTarget.tempId) ?? null;
  }, [imageEditorTarget, draftImages, editingImages]);

  function requestImageIfNeeded(imageNodeId: FigmaNodeId): void {
    setImageCache((prev) => {
      if (prev[imageNodeId] !== undefined) return prev;
      emit<RequestImageHandler>("REQUEST_IMAGE", { imageNodeId });
      return { ...prev, [imageNodeId]: "loading" };
    });
  }

  async function handleAddImageTo(
    setter: (updater: (prev: DraftImage[]) => DraftImage[]) => void,
    file: File,
  ): Promise<void> {
    if (!file.type.startsWith("image/")) {
      setError("Please pick an image file.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError(
        `That image is ${(file.size / 1024 / 1024).toFixed(1)}MB. Max is ${MAX_IMAGE_BYTES / 1024 / 1024}MB.`,
      );
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const blobUrl = URL.createObjectURL(file);
    const tempId = generateTempId();
    setter((prev) => [
      ...prev,
      {
        tempId,
        status: "uploading",
        blobUrl,
        mimeType: file.type,
        rotation: 0,
        crop: null,
      },
    ]);
    emit<UploadImageHandler>("UPLOAD_IMAGE", { tempId, bytes, mimeType: file.type });
  }

  function handleRemoveDraftImage(
    setter: (updater: (prev: DraftImage[]) => DraftImage[]) => void,
    tempId: string,
  ): void {
    setter((prev) => {
      const target = prev.find((i) => i.tempId === tempId);
      if (target?.blobUrl) URL.revokeObjectURL(target.blobUrl);
      return prev.filter((i) => i.tempId !== tempId);
    });
  }

  const canCreate =
    selection.length > 0 &&
    (draftText.trim().length > 0 ||
      draftLinks.length > 0 ||
      draftImages.some((i) => i.status === "ready"));

  function handleCreate(): void {
    if (!canCreate) return;
    const text = draftText.trim();
    const content: NoteContent[] = [];
    if (text.length > 0) content.push({ type: "text", text });
    content.push(...draftLinks);
    content.push(
      ...draftImages
        .filter((i) => i.status === "ready" && i.imageNodeId)
        .map<ImageContent>((i) => draftImageToContent(i)),
    );
    emit<CreateNoteHandler>("CREATE_NOTE", {
      attachedNodeIds: selection.map((s) => s.id),
      content,
    });
    // Revoke local Blob URLs we made for the preview thumbnails.
    for (const img of draftImages) {
      if (img.blobUrl) URL.revokeObjectURL(img.blobUrl);
    }
    setDraftText("");
    setDraftLinks([]);
    setDraftImages([]);
  }

  function handleStartEdit(note: GoldmineNote): void {
    setManagingNoteId(null);
    setEditingNoteId(note.id);
    setEditingText(textOf(note));
    setEditingLinks(linksOf(note));
    setEditingImages(
      imagesOf(note).map<DraftImage>((block) => ({
        tempId: `existing:${block.imageNodeId}`,
        status: "ready",
        imageNodeId: block.imageNodeId,
        rotation: block.rotation ?? 0,
        crop: block.crop ?? null,
      })),
    );
    // Pre-warm the cache so previews appear immediately.
    for (const block of imagesOf(note)) {
      requestImageIfNeeded(block.imageNodeId);
    }
  }

  function handleCancelEdit(): void {
    // Revoke any blob URLs created during this edit session.
    for (const img of editingImages) {
      if (img.blobUrl) URL.revokeObjectURL(img.blobUrl);
    }
    setEditingNoteId(null);
    setEditingText("");
    setEditingLinks([]);
    setEditingImages([]);
  }

  function handleSaveEdit(note: GoldmineNote): void {
    const text = editingText.trim();
    const readyImages = editingImages.filter((i) => i.status === "ready" && i.imageNodeId);
    if (text.length === 0 && editingLinks.length === 0 && readyImages.length === 0) return;
    const content: NoteContent[] = [];
    if (text.length > 0) content.push({ type: "text", text });
    content.push(...editingLinks);
    content.push(...readyImages.map<ImageContent>((i) => draftImageToContent(i)));
    // Preserve any non-text / non-url / non-image blocks (note-link, figma-link).
    content.push(
      ...note.content.filter(
        (c) => c.type !== "text" && c.type !== "url" && c.type !== "image",
      ),
    );
    emit<UpdateNoteHandler>("UPDATE_NOTE", { id: note.id, patch: { content } });
    handleCancelEdit();
  }

  function handleStartManage(note: GoldmineNote): void {
    handleCancelEdit();
    setManagingNoteId(note.id);
  }

  function handleEndManage(): void {
    setManagingNoteId(null);
  }

  function handleAskDelete(note: GoldmineNote): void {
    setConfirmingDeleteNoteId(note.id);
  }

  function handleCancelDelete(): void {
    setConfirmingDeleteNoteId(null);
  }

  function handleConfirmDelete(note: GoldmineNote): void {
    emit<DeleteNoteHandler>("DELETE_NOTE", { id: note.id });
    setConfirmingDeleteNoteId(null);
    if (editingNoteId === note.id) handleCancelEdit();
    if (managingNoteId === note.id) setManagingNoteId(null);
  }

  function handleJump(nodeId: FigmaNodeId): void {
    emit<SelectNodeHandler>("SELECT_NODE", { nodeId });
  }

  function handleSelectAttached(note: GoldmineNote): void {
    if (note.attachedNodeIds.length === 1) {
      emit<SelectNodeHandler>("SELECT_NODE", { nodeId: note.attachedNodeIds[0] });
    } else {
      emit<SelectNodesHandler>("SELECT_NODES", { nodeIds: note.attachedNodeIds });
    }
  }

  function handleStartLinking(note: GoldmineNote): void {
    setLinkingFromNoteId(note.id);
  }

  function handleCancelLinking(): void {
    setLinkingFromNoteId(null);
  }

  function handleConfirmLink(target: GoldmineNote): void {
    if (!linkingFromNoteId || linkingFromNoteId === target.id) {
      setLinkingFromNoteId(null);
      return;
    }
    emit<ConnectNotesHandler>("CONNECT_NOTES", {
      a: linkingFromNoteId,
      b: target.id,
    });
    setLinkingFromNoteId(null);
  }

  function handleUnlinkNote(source: GoldmineNote, connectedId: NoteId): void {
    emit<DisconnectNotesHandler>("DISCONNECT_NOTES", {
      a: source.id,
      b: connectedId,
    });
  }

  function handleJumpToNote(noteId: NoteId): void {
    emit<JumpToNoteHandler>("JUMP_TO_NOTE", { noteId });
  }

  function handleAddAttachments(note: GoldmineNote): void {
    const newIds = selection
      .map((s) => s.id)
      .filter((id) => !note.attachedNodeIds.includes(id));
    if (newIds.length === 0) return;
    emit<AddAttachmentsHandler>("ADD_ATTACHMENTS", { id: note.id, nodeIds: newIds });
  }

  function handleRemoveAttachment(note: GoldmineNote, nodeId: FigmaNodeId): void {
    if (note.attachedNodeIds.length <= 1) {
      setError("Can't remove the last attachment. Delete the note instead.");
      return;
    }
    emit<RemoveAttachmentHandler>("REMOVE_ATTACHMENT", { id: note.id, nodeId });
  }

  async function handleCopyShareLink(note: GoldmineNote): Promise<void> {
    if (!fileKey) {
      setError(
        "Can't generate a share link — save the file first so Figma assigns it a key.",
      );
      return;
    }
    const url = buildShareUrl(fileKey, note.attachedNodeIds[0]);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedNoteId(note.id);
      setTimeout(() => {
        setCopiedNoteId((current) => (current === note.id ? null : current));
      }, 2000);
    } else {
      setError("Couldn't copy to clipboard. Try again or copy manually.");
    }
  }

  const notesForSelection = useMemo(() => {
    if (selection.length === 0) return [];
    const sel = new Set(selection.map((s) => s.id));
    return notes.filter((n) => n.attachedNodeIds.some((id) => sel.has(id)));
  }, [notes, selection]);

  const otherNotes = useMemo(
    () => notes.filter((n) => !notesForSelection.includes(n)),
    [notes, notesForSelection],
  );

  const selectionTargetLabel =
    selection.length === 0
      ? null
      : selection.length === 1
        ? `${selection[0].name} · ${selection[0].type}`
        : `${selection.length} elements selected`;

  const addButtonLabel =
    selection.length <= 1 ? "Add note" : `Add note to ${selection.length} elements`;

  return (
    <Container
      space="medium"
      class={`goldmine-root${liteMode ? " theme-lite" : ""}`}
    >
      <VerticalSpace space="medium" />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Text>
          <strong>Goldmine</strong>{" "}
          <Muted>· {notes.length} note{notes.length === 1 ? "" : "s"} on this page</Muted>
        </Text>
        <div style={{ display: "flex", gap: 6 }}>
          <Button
            secondary
            onClick={handleToggleLiteMode}
            title={
              liteMode
                ? "Lite mode on — motion + effects reduced. Click to enable full effects."
                : "Lite mode off — full motion + effects. Click to reduce."
            }
          >
            {liteMode ? "Lite: on" : "Lite: off"}
          </Button>
          <Button secondary onClick={handleTogglePins}>
            {pinsVisible ? "Hide pins" : "Show pins"}
          </Button>
        </div>
      </div>

      <VerticalSpace space="medium" />
      <Divider />
      <VerticalSpace space="medium" />

      <Text>
        <strong>Selected</strong>
      </Text>
      <VerticalSpace space="small" />
      {selectionTargetLabel ? (
        <Fragment>
          <Text>{selectionTargetLabel}</Text>
          <VerticalSpace space="small" />
          <NoteComposer
            text={draftText}
            links={draftLinks}
            images={draftImages}
            imageCache={imageCache}
            onTextChange={setDraftText}
            onLinksChange={setDraftLinks}
            onAddImage={(file) => handleAddImageTo(setDraftImages, file)}
            onRemoveImage={(tempId) => handleRemoveDraftImage(setDraftImages, tempId)}
            onRequestImage={requestImageIfNeeded}
            onViewFullSize={handleViewFullSize}
            onEditImage={(tempId) => handleStartImageEdit(tempId, "draft")}
            placeholder="Write a note for the selected element(s)…"
          />
          <VerticalSpace space="small" />
          <Button fullWidth disabled={!canCreate} onClick={handleCreate}>
            {addButtonLabel}
          </Button>
        </Fragment>
      ) : (
        <Muted>Select one or more elements on the canvas to attach a note.</Muted>
      )}

      {notesForSelection.length > 0 && (
        <Fragment>
          <VerticalSpace space="medium" />
          <Text>
            <Muted>
              {notesForSelection.length} note{notesForSelection.length === 1 ? "" : "s"} on this
              selection
            </Muted>
          </Text>
          <VerticalSpace space="small" />
          {notesForSelection.map((n) => (
            <NoteRow
              key={n.id}
              note={n}
              nodeNames={nodeNames}
              selection={selection}
              imageCache={imageCache}
              onRequestImage={requestImageIfNeeded}
              editing={editingNoteId === n.id}
              editingText={editingText}
              editingLinks={editingLinks}
              editingImages={editingImages}
              onEditingTextChange={setEditingText}
              onEditingLinksChange={setEditingLinks}
              onAddEditingImage={(file) => handleAddImageTo(setEditingImages, file)}
              onRemoveEditingImage={(tempId) =>
                handleRemoveDraftImage(setEditingImages, tempId)
              }
              onViewFullSize={handleViewFullSize}
              onEditEditingImage={(tempId) => handleStartImageEdit(tempId, "editing")}
              onStartEdit={() => handleStartEdit(n)}
              onSaveEdit={() => handleSaveEdit(n)}
              onCancelEdit={handleCancelEdit}
              managing={managingNoteId === n.id}
              onStartManage={() => handleStartManage(n)}
              onEndManage={handleEndManage}
              confirmingDelete={confirmingDeleteNoteId === n.id}
              onAskDelete={() => handleAskDelete(n)}
              onCancelDelete={handleCancelDelete}
              onConfirmDelete={() => handleConfirmDelete(n)}
              onSelectAttached={() => handleSelectAttached(n)}
              onJump={handleJump}
              allNotes={allNotes}
              currentPageNoteIds={notes.map((nn) => nn.id)}
              linkingFromNoteId={linkingFromNoteId}
              onStartLinking={() => handleStartLinking(n)}
              onCancelLinking={handleCancelLinking}
              onConfirmLink={() => handleConfirmLink(n)}
              onUnlinkNote={(connectedId) => handleUnlinkNote(n, connectedId)}
              onJumpToNote={handleJumpToNote}
              onAddAttachments={() => handleAddAttachments(n)}
              onRemoveAttachment={(nodeId) => handleRemoveAttachment(n, nodeId)}
              onCopyShareLink={() => handleCopyShareLink(n)}
              copied={copiedNoteId === n.id}
              canShare={fileKey !== null}
            />
          ))}
        </Fragment>
      )}

      <VerticalSpace space="medium" />
      <Divider />
      <VerticalSpace space="medium" />

      <Text>
        <strong>All other notes on this page</strong>
      </Text>
      <VerticalSpace space="small" />
      {otherNotes.length === 0 ? (
        <Muted>No other notes yet.</Muted>
      ) : (
        otherNotes.map((n) => (
          <NoteRow
            key={n.id}
            note={n}
            nodeNames={nodeNames}
            selection={selection}
            imageCache={imageCache}
            onRequestImage={requestImageIfNeeded}
            editing={editingNoteId === n.id}
            editingText={editingText}
            editingLinks={editingLinks}
            editingImages={editingImages}
            onEditingTextChange={setEditingText}
            onEditingLinksChange={setEditingLinks}
            onAddEditingImage={(file) => handleAddImageTo(setEditingImages, file)}
            onRemoveEditingImage={(tempId) =>
              handleRemoveDraftImage(setEditingImages, tempId)
            }
            onViewFullSize={handleViewFullSize}
            onEditEditingImage={(tempId) => handleStartImageEdit(tempId, "editing")}
            onStartEdit={() => handleStartEdit(n)}
            onSaveEdit={() => handleSaveEdit(n)}
            onCancelEdit={handleCancelEdit}
            managing={managingNoteId === n.id}
            onStartManage={() => handleStartManage(n)}
            onEndManage={handleEndManage}
            confirmingDelete={confirmingDeleteNoteId === n.id}
            onAskDelete={() => handleAskDelete(n)}
            onCancelDelete={handleCancelDelete}
            onConfirmDelete={() => handleConfirmDelete(n)}
            onSelectAttached={() => handleSelectAttached(n)}
            onJump={handleJump}
            allNotes={allNotes}
            currentPageNoteIds={notes.map((nn) => nn.id)}
            linkingFromNoteId={linkingFromNoteId}
            onStartLinking={() => handleStartLinking(n)}
            onCancelLinking={handleCancelLinking}
            onConfirmLink={() => handleConfirmLink(n)}
            onUnlinkNote={(connectedId) => handleUnlinkNote(n, connectedId)}
            onJumpToNote={handleJumpToNote}
            onAddAttachments={() => handleAddAttachments(n)}
            onRemoveAttachment={(nodeId) => handleRemoveAttachment(n, nodeId)}
            onCopyShareLink={() => handleCopyShareLink(n)}
            copied={copiedNoteId === n.id}
            canShare={fileKey !== null}
          />
        ))
      )}

      {error && (
        <Fragment>
          <VerticalSpace space="medium" />
          <Text>
            <Muted>Error: {error}</Muted>
          </Text>
        </Fragment>
      )}

      <VerticalSpace space="medium" />

      {viewingImageSrc !== null && (
        <ImageLightbox src={viewingImageSrc} onClose={handleCloseLightbox} />
      )}

      {imageBeingEdited !== null && (
        <ImageEditor
          image={imageBeingEdited}
          imageCache={imageCache}
          onConfirm={handleConfirmImageEdit}
          onCancel={handleCancelImageEdit}
        />
      )}
    </Container>
  );
}

// ---------- NoteRow ----------

interface NoteRowProps {
  note: GoldmineNote;
  nodeNames: Record<FigmaNodeId, string>;
  selection: SelectionSummary[];
  imageCache: ImageCache;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  editing: boolean;
  editingText: string;
  editingLinks: UrlContent[];
  editingImages: DraftImage[];
  onEditingTextChange: (v: string) => void;
  onEditingLinksChange: (v: UrlContent[]) => void;
  onAddEditingImage: (file: File) => void;
  onRemoveEditingImage: (tempId: string) => void;
  onViewFullSize: (src: string) => void;
  onEditEditingImage: (tempId: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  managing: boolean;
  onStartManage: () => void;
  onEndManage: () => void;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onSelectAttached: () => void;
  onJump: (nodeId: FigmaNodeId) => void;
  onAddAttachments: () => void;
  onRemoveAttachment: (nodeId: FigmaNodeId) => void;
  onCopyShareLink: () => void;
  copied: boolean;
  canShare: boolean;
  /** Look-up table for linked-note rendering — gives us nugget number + page
   *  membership for cross-page targets. */
  allNotes: Record<NoteId, GoldmineNote>;
  /** Note ids that are on the current Figma page. Used to tell the link
   *  chip whether the target lives on this page or another one. */
  currentPageNoteIds: NoteId[];
  /** Active link-mode source (across the whole plugin). Null when not in
   *  link mode. */
  linkingFromNoteId: NoteId | null;
  onStartLinking: () => void;
  onCancelLinking: () => void;
  onConfirmLink: () => void;
  onUnlinkNote: (connectedId: NoteId) => void;
  onJumpToNote: (noteId: NoteId) => void;
}

function NoteRow(props: NoteRowProps): JSX.Element {
  const { note, editing, managing } = props;

  const candidatesToAdd = props.selection.filter(
    (s) => !note.attachedNodeIds.includes(s.id),
  );

  const noteLinks = linksOf(note);
  const noteImages = imagesOf(note);

  const linkMode: "none" | "source" | "candidate" =
    props.linkingFromNoteId === null
      ? "none"
      : props.linkingFromNoteId === note.id
        ? "source"
        : "candidate";
  const currentPageSet = useMemo(
    () => new Set(props.currentPageNoteIds),
    [props.currentPageNoteIds],
  );
  const readyEditingImages = props.editingImages.filter((i) => i.status === "ready");
  const canSave =
    props.editingText.trim().length > 0 ||
    props.editingLinks.length > 0 ||
    readyEditingImages.length > 0;

  return (
    <Fragment>
      <VerticalSpace space="small" />

      {editing ? (
        <Fragment>
          <NoteComposer
            text={props.editingText}
            links={props.editingLinks}
            images={props.editingImages}
            imageCache={props.imageCache}
            onTextChange={props.onEditingTextChange}
            onLinksChange={props.onEditingLinksChange}
            onAddImage={props.onAddEditingImage}
            onRemoveImage={props.onRemoveEditingImage}
            onRequestImage={props.onRequestImage}
            onViewFullSize={props.onViewFullSize}
            onEditImage={props.onEditEditingImage}
            placeholder="Note text…"
          />
          <VerticalSpace space="small" />
          <div style={{ display: "flex", gap: 8 }}>
            <Button disabled={!canSave} onClick={props.onSaveEdit}>
              Save
            </Button>
            <Button secondary onClick={props.onCancelEdit}>
              Cancel
            </Button>
          </div>
        </Fragment>
      ) : managing ? (
        <Fragment>
          <Text>{textOf(note)}</Text>
          {noteLinks.length > 0 && (
            <Fragment>
              <VerticalSpace space="extraSmall" />
              <LinkChipRow links={noteLinks} />
            </Fragment>
          )}
          {noteImages.length > 0 && (
            <Fragment>
              <VerticalSpace space="extraSmall" />
              <ImageThumbRow
                images={noteImages.map<DraftImage>((b) => ({
                  tempId: `existing:${b.imageNodeId}`,
                  status: "ready",
                  imageNodeId: b.imageNodeId,
                  rotation: b.rotation ?? 0,
                  crop: b.crop ?? null,
                }))}
                imageCache={props.imageCache}
                onRequestImage={props.onRequestImage}
                onViewFullSize={props.onViewFullSize}
              />
            </Fragment>
          )}
          <VerticalSpace space="small" />
          <Text>
            <Muted>Attached to:</Muted>
          </Text>
          <VerticalSpace space="extraSmall" />
          {note.attachedNodeIds.map((nodeId) => (
            <div
              key={nodeId}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "4px 0",
              }}
            >
              <Text>{props.nodeNames[nodeId] ?? "(missing)"}</Text>
              <div style={{ display: "flex", gap: 6 }}>
                <Button secondary onClick={() => props.onJump(nodeId)}>
                  Jump
                </Button>
                <Button
                  secondary
                  disabled={note.attachedNodeIds.length <= 1}
                  onClick={() => props.onRemoveAttachment(nodeId)}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
          <VerticalSpace space="small" />
          <Text>
            <Muted>
              {candidatesToAdd.length === 0
                ? "Select element(s) on canvas to attach more."
                : `${candidatesToAdd.length} new selection${candidatesToAdd.length === 1 ? "" : "s"} ready to add.`}
            </Muted>
          </Text>
          <VerticalSpace space="small" />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button disabled={candidatesToAdd.length === 0} onClick={props.onAddAttachments}>
              Add{candidatesToAdd.length > 0 ? ` ${candidatesToAdd.length}` : ""} selection
              {candidatesToAdd.length === 1 ? "" : "s"}
            </Button>
            <Button secondary onClick={props.onEndManage}>
              Done
            </Button>
          </div>
        </Fragment>
      ) : (
        <Fragment>
          {/* Meta row at top: nugget number · author · time · clickable
              element-count badge (replaces the old Jump/Select button). */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <Text>
              <Muted>
                Nugget {note.noteNumber} · {note.author.name} ·{" "}
                {formatRelative(note.updatedAt)} ·
              </Muted>
            </Text>
            <span
              role="button"
              onClick={props.onSelectAttached}
              title={`Select ${note.attachedNodeIds.length} attached element${
                note.attachedNodeIds.length === 1 ? "" : "s"
              } on canvas`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: 18,
                height: 16,
                padding: "0 5px",
                borderRadius: 3,
                fontSize: 10,
                fontWeight: 600,
                backgroundColor: "var(--figma-color-bg-secondary, #eee)",
                color: "var(--figma-color-text, #000)",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              {note.attachedNodeIds.length}
            </span>
          </div>

          {/* Content: image → text → links → linked-nugget chips. */}
          {noteImages.length > 0 && (
            <Fragment>
              <VerticalSpace space="small" />
              <ImageThumbRow
                images={noteImages.map<DraftImage>((b) => ({
                  tempId: `existing:${b.imageNodeId}`,
                  status: "ready",
                  imageNodeId: b.imageNodeId,
                  rotation: b.rotation ?? 0,
                  crop: b.crop ?? null,
                }))}
                imageCache={props.imageCache}
                onRequestImage={props.onRequestImage}
                onViewFullSize={props.onViewFullSize}
              />
            </Fragment>
          )}
          {textOf(note).length > 0 && (
            <Fragment>
              <VerticalSpace space="small" />
              <Text>{textOf(note)}</Text>
            </Fragment>
          )}
          {noteLinks.length > 0 && (
            <Fragment>
              <VerticalSpace space="extraSmall" />
              <LinkChipRow links={noteLinks} />
            </Fragment>
          )}
          {note.connectedNoteIds.length > 0 && (
            <Fragment>
              <VerticalSpace space="extraSmall" />
              <LinkedNuggetRow
                connectedNoteIds={note.connectedNoteIds}
                allNotes={props.allNotes}
                currentPageNoteIds={currentPageSet}
                onJumpToNote={props.onJumpToNote}
                onUnlink={props.onUnlinkNote}
              />
            </Fragment>
          )}

          <VerticalSpace space="small" />

          {/* Action row: delete-confirm and link-mode take over the row;
              otherwise show the icon button bar. */}
          {props.confirmingDelete ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Text>
                <Muted>Delete nugget {note.noteNumber}?</Muted>
              </Text>
              <Button onClick={props.onConfirmDelete}>Delete</Button>
              <Button secondary onClick={props.onCancelDelete}>
                Cancel
              </Button>
            </div>
          ) : linkMode === "source" ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Text>
                <Muted>Pick a note to link with nugget {note.noteNumber}…</Muted>
              </Text>
              <Button secondary onClick={props.onCancelLinking}>
                Cancel
              </Button>
            </div>
          ) : linkMode === "candidate" ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button onClick={props.onConfirmLink}>Link here</Button>
              <Button secondary onClick={props.onCancelLinking}>
                Cancel
              </Button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 2, alignItems: "center" }}>
              <IconButton onClick={props.onStartEdit}>
                <IconPencilSmall24 />
              </IconButton>
              <IconButton
                disabled={candidatesToAdd.length === 0}
                onClick={props.onAddAttachments}
              >
                <IconInsertSmall24 />
              </IconButton>
              <IconButton onClick={props.onStartManage}>
                <IconLinkedobjectSmall24 />
              </IconButton>
              <IconButton onClick={props.onStartLinking}>
                <IconLinkSmall24 />
              </IconButton>
              <IconButton
                disabled={!props.canShare}
                onClick={props.onCopyShareLink}
              >
                {props.copied ? <IconCheck24 /> : <IconCopySmall24 />}
              </IconButton>
              <IconButton onClick={props.onAskDelete}>
                <IconTrash24 />
              </IconButton>
            </div>
          )}
        </Fragment>
      )}

      <VerticalSpace space="small" />
      <Divider />
    </Fragment>
  );
}

// ---------- NoteComposer ----------

interface NoteComposerProps {
  text: string;
  links: UrlContent[];
  images: DraftImage[];
  imageCache: ImageCache;
  onTextChange: (text: string) => void;
  onLinksChange: (links: UrlContent[]) => void;
  onAddImage: (file: File) => void;
  onRemoveImage: (tempId: string) => void;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  onViewFullSize: (src: string) => void;
  onEditImage: (tempId: string) => void;
  placeholder?: string;
}

function NoteComposer(props: NoteComposerProps): JSX.Element {
  const [showLinkForm, setShowLinkForm] = useState<boolean>(false);
  const [linkUrl, setLinkUrl] = useState<string>("");
  const [linkLabel, setLinkLabel] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedUrl = normalizeUrl(linkUrl);

  function resetLinkForm(): void {
    setLinkUrl("");
    setLinkLabel("");
    setShowLinkForm(false);
  }

  function handleAddLink(): void {
    if (!normalizedUrl) return;
    const label = linkLabel.trim();
    props.onLinksChange([
      ...props.links,
      { type: "url", url: normalizedUrl, label: label.length > 0 ? label : undefined },
    ]);
    resetLinkForm();
  }

  function handleRemoveLink(index: number): void {
    props.onLinksChange(props.links.filter((_, i) => i !== index));
  }

  function handleFilePickerClick(): void {
    fileInputRef.current?.click();
  }

  function handleFileChange(event: Event): void {
    const target = event.currentTarget as HTMLInputElement;
    const file = target.files?.[0];
    if (file) props.onAddImage(file);
    // Reset so picking the same file again still fires onChange.
    target.value = "";
  }

  function handlePaste(event: ClipboardEvent): void {
    const data = event.clipboardData;
    if (!data || !data.items) return;
    // Walk every clipboard item; route image files through the same pipeline
    // the file picker uses. We don't preventDefault — when the clipboard
    // also carries text the textarea should still get its normal paste.
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) props.onAddImage(file);
      }
    }
  }

  return (
    <div onPaste={handlePaste}>
      <TextboxMultiline
        placeholder={props.placeholder ?? "Note text… (paste images with ⌘V)"}
        value={props.text}
        onValueInput={props.onTextChange}
        rows={3}
      />
      {props.links.length > 0 && (
        <Fragment>
          <VerticalSpace space="extraSmall" />
          <LinkChipRow links={props.links} onRemove={handleRemoveLink} />
        </Fragment>
      )}
      {props.images.length > 0 && (
        <Fragment>
          <VerticalSpace space="extraSmall" />
          <ImageThumbRow
            images={props.images}
            imageCache={props.imageCache}
            onRequestImage={props.onRequestImage}
            onRemove={props.onRemoveImage}
            onViewFullSize={props.onViewFullSize}
            onEdit={props.onEditImage}
          />
        </Fragment>
      )}
      <VerticalSpace space="extraSmall" />
      {showLinkForm ? (
        <Fragment>
          <Textbox
            placeholder="https://… (Linear, GitHub, anything)"
            value={linkUrl}
            onValueInput={setLinkUrl}
          />
          <VerticalSpace space="extraSmall" />
          <Textbox
            placeholder="Optional label (e.g. ENG-1234)"
            value={linkLabel}
            onValueInput={setLinkLabel}
          />
          <VerticalSpace space="extraSmall" />
          <div style={{ display: "flex", gap: 8 }}>
            <Button disabled={!normalizedUrl} onClick={handleAddLink}>
              Add link
            </Button>
            <Button secondary onClick={resetLinkForm}>
              Cancel
            </Button>
          </div>
        </Fragment>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button secondary onClick={() => setShowLinkForm(true)}>
            + Add link
          </Button>
          <Button secondary onClick={handleFilePickerClick}>
            + Add image
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </div>
      )}
    </div>
  );
}

// ---------- LinkChip ----------

interface LinkChipRowProps {
  links: UrlContent[];
  onRemove?: (index: number) => void;
}

function LinkChipRow(props: LinkChipRowProps): JSX.Element {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {props.links.map((link, index) => (
        <LinkChip
          key={`${link.url}-${index}`}
          link={link}
          onRemove={props.onRemove ? () => props.onRemove!(index) : undefined}
        />
      ))}
    </div>
  );
}

interface LinkChipProps {
  link: UrlContent;
  onRemove?: () => void;
}

function LinkChip(props: LinkChipProps): JSX.Element {
  const { link, onRemove } = props;
  const display = (link.label && link.label.length > 0) ? link.label : urlHost(link.url);

  function handleOpen(event: MouseEvent): void {
    event.preventDefault();
    window.open(link.url, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        border: "1px solid var(--figma-color-border, #e5e5e5)",
        borderRadius: 4,
        fontSize: 11,
        backgroundColor: "var(--figma-color-bg-secondary, #f5f5f5)",
        maxWidth: "100%",
      }}
      title={link.url}
    >
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleOpen}
        style={{
          color: "var(--figma-color-text, #000)",
          textDecoration: "none",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: 220,
        }}
      >
        {display} ↗
      </a>
      {onRemove !== undefined && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove link"
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "0 2px",
            fontSize: 12,
            lineHeight: 1,
            color: "var(--figma-color-text-secondary, #888)",
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

// ---------- LinkedNuggetRow ----------
//
// Chips for each note connected to the current one. Same-page targets get
// a "nugget N" label; cross-page targets get "nugget N · other page" to
// hint at the leads-out arrow they'll see on the canvas. Clicking a chip
// jumps to the target (switching pages if needed). The × removes the
// link.

interface LinkedNuggetRowProps {
  connectedNoteIds: NoteId[];
  allNotes: Record<NoteId, GoldmineNote>;
  currentPageNoteIds: Set<NoteId>;
  onJumpToNote: (noteId: NoteId) => void;
  onUnlink: (connectedId: NoteId) => void;
}

function LinkedNuggetRow(props: LinkedNuggetRowProps): JSX.Element {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
      <Text>
        <Muted>Linked:</Muted>
      </Text>
      {props.connectedNoteIds.map((id) => {
        const target = props.allNotes[id];
        if (!target) {
          return (
            <NuggetChip
              key={id}
              label="(missing nugget)"
              onClick={() => undefined}
              onRemove={() => props.onUnlink(id)}
              dim
            />
          );
        }
        const onCurrentPage = props.currentPageNoteIds.has(id);
        const label = onCurrentPage
          ? `Nugget ${target.noteNumber}`
          : `Nugget ${target.noteNumber} · other page`;
        return (
          <NuggetChip
            key={id}
            label={label}
            onClick={() => props.onJumpToNote(id)}
            onRemove={() => props.onUnlink(id)}
          />
        );
      })}
    </div>
  );
}

interface NuggetChipProps {
  label: string;
  onClick: () => void;
  onRemove: () => void;
  dim?: boolean;
}

function NuggetChip(props: NuggetChipProps): JSX.Element {
  function handleRemove(event: MouseEvent): void {
    event.stopPropagation();
    props.onRemove();
  }
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        border: "1px solid var(--figma-color-border, #e5e5e5)",
        borderRadius: 4,
        fontSize: 11,
        backgroundColor: "var(--figma-color-bg-secondary, #f5f5f5)",
        opacity: props.dim ? 0.6 : 1,
        cursor: "pointer",
      }}
      onClick={props.onClick}
      title="Click to jump · × to unlink"
    >
      <span style={{ color: "var(--figma-color-text, #000)" }}>{props.label} →</span>
      <button
        type="button"
        onClick={handleRemove}
        aria-label="Unlink"
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: "0 2px",
          fontSize: 12,
          lineHeight: 1,
          color: "var(--figma-color-text-secondary, #888)",
        }}
      >
        ×
      </button>
    </div>
  );
}

// ---------- ImageThumb ----------

interface ImageThumbRowProps {
  images: DraftImage[];
  imageCache: ImageCache;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  onViewFullSize: (src: string) => void;
  /** When provided, clicking a thumb opens the image editor instead of
   *  the full-size viewer. Provided in compose/edit modes only. */
  onEdit?: (tempId: string) => void;
  onRemove?: (tempId: string) => void;
}

function ImageThumbRow(props: ImageThumbRowProps): JSX.Element {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {props.images.map((img) => (
        <ImageThumb
          key={img.tempId}
          image={img}
          imageCache={props.imageCache}
          onRequestImage={props.onRequestImage}
          onViewFullSize={props.onViewFullSize}
          onEdit={props.onEdit ? () => props.onEdit!(img.tempId) : undefined}
          onRemove={props.onRemove ? () => props.onRemove!(img.tempId) : undefined}
        />
      ))}
    </div>
  );
}

interface ImageThumbProps {
  image: DraftImage;
  imageCache: ImageCache;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  onViewFullSize: (src: string) => void;
  onEdit?: () => void;
  onRemove?: () => void;
}

function ImageThumb(props: ImageThumbProps): JSX.Element {
  const { image, imageCache } = props;
  const rawSrc = previewSrc(image, imageCache);
  const transformedSrc = useTransformedSrc(rawSrc, image.rotation, image.crop);

  useEffect(() => {
    if (!image.blobUrl && image.imageNodeId) {
      props.onRequestImage(image.imageNodeId);
    }
  }, [image.imageNodeId, image.blobUrl]);

  const displaySrc = transformedSrc ?? rawSrc;
  const showSpinner = image.status === "uploading" || (displaySrc === null && image.status === "ready");
  const showFailed = image.status === "failed" || (image.imageNodeId && imageCache[image.imageNodeId] === "failed");

  const containerStyle = {
    position: "relative" as const,
    width: 80,
    height: 80,
    border: "1px solid var(--figma-color-border, #e5e5e5)",
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "var(--figma-color-bg-secondary, #f5f5f5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 10,
    color: "var(--figma-color-text-secondary, #888)",
  };

  function handleImageClick(event: MouseEvent): void {
    event.preventDefault();
    // In editable contexts the primary action is "edit"; in display the
    // primary action is "view full size".
    if (props.onEdit) {
      props.onEdit();
    } else if (displaySrc) {
      props.onViewFullSize(displaySrc);
    }
  }

  function handleRemoveClick(event: MouseEvent): void {
    event.stopPropagation();
    props.onRemove?.();
  }

  return (
    <div style={containerStyle}>
      {displaySrc ? (
        <img
          src={displaySrc}
          alt={image.error ?? "Goldmine image"}
          title={props.onEdit ? "Click to edit (rotate / crop)" : "Click to view full size"}
          onClick={handleImageClick}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            cursor: props.onEdit ? "pointer" : "zoom-in",
          }}
        />
      ) : showFailed ? (
        <span>Failed</span>
      ) : showSpinner ? (
        <span>Uploading…</span>
      ) : (
        <span>Loading…</span>
      )}
      {props.onRemove && (
        <button
          type="button"
          onClick={handleRemoveClick}
          aria-label="Remove image"
          style={{
            position: "absolute",
            top: 2,
            right: 2,
            width: 18,
            height: 18,
            borderRadius: 9,
            border: "none",
            background: "rgba(0,0,0,0.55)",
            color: "white",
            cursor: "pointer",
            fontSize: 12,
            lineHeight: 1,
            padding: 0,
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

// ---------- ImageLightbox ----------

interface ImageLightboxProps {
  src: string;
  onClose: () => void;
}

function ImageLightbox(props: ImageLightboxProps): JSX.Element {
  // `fit` = scaled to fit the plugin window; `actual` = native pixel size
  // with scrolling. Clicking the image toggles between the two.
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");

  // Escape closes. We listen on window because the lightbox isn't focused
  // by default and we want this to work the moment it opens.
  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") props.onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.onClose]);

  function handleImageClick(event: MouseEvent): void {
    event.stopPropagation();
    setZoomMode((prev) => (prev === "fit" ? "actual" : "fit"));
  }

  const imgStyle =
    zoomMode === "fit"
      ? {
          display: "block",
          // Subtract padding (32 on each side) from the viewport to leave
          // breathing room around the image.
          maxWidth: "calc(100vw - 64px)",
          maxHeight: "calc(100vh - 64px)",
          cursor: "zoom-in",
        }
      : {
          display: "block",
          cursor: "zoom-out",
        };

  return (
    <div
      onClick={props.onClose}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.92)",
        overflow: "auto",
        zIndex: 1000,
      }}
    >
      <div
        style={{
          minHeight: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 32,
          boxSizing: "border-box",
        }}
      >
        <img
          src={props.src}
          alt="Goldmine attachment (full size)"
          onClick={handleImageClick}
          style={imgStyle}
        />
      </div>
      <div
        style={{
          position: "fixed",
          top: 12,
          left: 12,
          padding: "4px 10px",
          borderRadius: 12,
          background: "rgba(255, 255, 255, 0.9)",
          color: "#000",
          fontSize: 11,
          fontWeight: 500,
          pointerEvents: "none",
          zIndex: 1001,
        }}
      >
        {zoomMode === "fit" ? "Click image to zoom in" : "Click image to fit"}
      </div>
      <button
        type="button"
        onClick={props.onClose}
        aria-label="Close full-size view"
        style={{
          position: "fixed",
          top: 12,
          right: 12,
          width: 32,
          height: 32,
          borderRadius: 16,
          border: "none",
          background: "rgba(255, 255, 255, 0.95)",
          color: "#000",
          cursor: "pointer",
          fontSize: 20,
          lineHeight: 1,
          padding: 0,
          zIndex: 1001,
        }}
      >
        ×
      </button>
    </div>
  );
}

// ---------- ImageEditor ----------
//
// Non-destructive editor: the user adjusts a `rotation` value (0/90/180/270)
// and an optional `crop` rectangle. The image bytes never change. The
// displayed preview is rendered through a canvas (rotation applied) so the
// drag-to-crop overlay sits in the rotated coordinate space — that's also
// the coordinate space we persist `crop` in.

interface ImageEditorProps {
  image: DraftImage;
  imageCache: ImageCache;
  onConfirm: (rotation: Rotation, crop: ImageCropRect | null) => void;
  onCancel: () => void;
}

function ImageEditor(props: ImageEditorProps): JSX.Element {
  const [rotation, setRotation] = useState<Rotation>(props.image.rotation);
  const [crop, setCrop] = useState<ImageCropRect | null>(props.image.crop);
  // Drag state is in display-pixel coords relative to the image element.
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const rawSrc = previewSrc(props.image, props.imageCache);
  // Rotation-only render — the user crops on the rotated view.
  const rotatedSrc = useTransformedSrc(rawSrc, rotation, null);
  const displaySrc = rotatedSrc ?? rawSrc;

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") props.onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.onCancel]);

  // If rotation changes, any existing crop is in stale coordinates. Drop it.
  function handleRotate(delta: 90 | -90): void {
    setRotation((current) => {
      const next = (((current + delta) % 360) + 360) % 360;
      return next as Rotation;
    });
    setCrop(null);
    setDragStart(null);
    setDragEnd(null);
  }

  function imageCoordsFromEvent(event: MouseEvent): { x: number; y: number } | null {
    const el = imgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    return { x, y };
  }

  function handleMouseDown(event: MouseEvent): void {
    if (event.button !== 0) return;
    const point = imageCoordsFromEvent(event);
    if (!point) return;
    event.preventDefault();
    setDragStart(point);
    setDragEnd(point);
    setCrop(null);
  }

  function handleMouseMove(event: MouseEvent): void {
    if (!dragStart) return;
    const point = imageCoordsFromEvent(event);
    if (!point) return;
    setDragEnd(point);
  }

  function handleMouseUp(): void {
    if (!dragStart || !dragEnd || !imgRef.current) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }
    const el = imgRef.current;
    const displayW = el.clientWidth;
    const displayH = el.clientHeight;
    const naturalW = el.naturalWidth;
    const naturalH = el.naturalHeight;
    if (displayW === 0 || displayH === 0 || naturalW === 0 || naturalH === 0) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }
    const scaleX = naturalW / displayW;
    const scaleY = naturalH / displayH;
    const dx = Math.min(dragStart.x, dragEnd.x);
    const dy = Math.min(dragStart.y, dragEnd.y);
    const dw = Math.abs(dragEnd.x - dragStart.x);
    const dh = Math.abs(dragEnd.y - dragStart.y);
    // Reject too-small drags (likely a click).
    if (dw < 6 || dh < 6) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }
    setCrop({
      x: Math.round(dx * scaleX),
      y: Math.round(dy * scaleY),
      width: Math.round(dw * scaleX),
      height: Math.round(dh * scaleY),
    });
    setDragStart(null);
    setDragEnd(null);
  }

  // Geometry for the crop overlay (display coords, not natural coords).
  const overlayRect = (() => {
    if (dragStart && dragEnd) {
      return {
        left: Math.min(dragStart.x, dragEnd.x),
        top: Math.min(dragStart.y, dragEnd.y),
        width: Math.abs(dragEnd.x - dragStart.x),
        height: Math.abs(dragEnd.y - dragStart.y),
      };
    }
    if (crop && imgRef.current) {
      const el = imgRef.current;
      const displayW = el.clientWidth;
      const displayH = el.clientHeight;
      const naturalW = el.naturalWidth;
      const naturalH = el.naturalHeight;
      if (naturalW && naturalH) {
        const sx = displayW / naturalW;
        const sy = displayH / naturalH;
        return {
          left: crop.x * sx,
          top: crop.y * sy,
          width: crop.width * sx,
          height: crop.height * sy,
        };
      }
    }
    return null;
  })();

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.92)",
        zIndex: 1000,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "10px 12px",
          background: "rgba(0,0,0,0.6)",
          color: "white",
          fontSize: 12,
        }}
      >
        <button
          type="button"
          onClick={() => handleRotate(-90)}
          style={editorButtonStyle}
          title="Rotate 90° counter-clockwise"
        >
          ↺ Rotate
        </button>
        <button
          type="button"
          onClick={() => handleRotate(90)}
          style={editorButtonStyle}
          title="Rotate 90° clockwise"
        >
          ↻ Rotate
        </button>
        <button
          type="button"
          onClick={() => setCrop(null)}
          disabled={crop === null}
          style={{ ...editorButtonStyle, opacity: crop === null ? 0.5 : 1 }}
          title="Remove the crop region"
        >
          Reset crop
        </button>
        <span style={{ opacity: 0.7, fontSize: 11 }}>
          Drag on the image to crop · rotation {rotation}°
          {crop ? ` · crop ${crop.width}×${crop.height}` : ""}
        </span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button type="button" onClick={props.onCancel} style={editorButtonStyle}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => props.onConfirm(rotation, crop)}
            style={{
              ...editorButtonStyle,
              background: "var(--figma-color-bg-brand, #18a0fb)",
              color: "white",
              borderColor: "transparent",
            }}
          >
            Done
          </button>
        </div>
      </div>

      {/* Image surface */}
      <div
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          overflow: "hidden",
        }}
      >
        {displaySrc ? (
          <div style={{ position: "relative", display: "inline-block" }}>
            <img
              ref={imgRef}
              src={displaySrc}
              alt="Editing"
              onMouseDown={handleMouseDown}
              draggable={false}
              style={{
                display: "block",
                maxWidth: "calc(100vw - 80px)",
                maxHeight: "calc(100vh - 120px)",
                cursor: "crosshair",
                userSelect: "none",
              }}
            />
            {overlayRect && (
              <div
                style={{
                  position: "absolute",
                  left: overlayRect.left,
                  top: overlayRect.top,
                  width: overlayRect.width,
                  height: overlayRect.height,
                  boxShadow: "0 0 0 9999px rgba(0,0,0,0.5)",
                  border: "1.5px dashed white",
                  pointerEvents: "none",
                  boxSizing: "border-box",
                }}
              />
            )}
          </div>
        ) : (
          <div style={{ color: "white" }}>Loading image…</div>
        )}
      </div>
    </div>
  );
}

const editorButtonStyle: h.JSX.CSSProperties = {
  padding: "6px 12px",
  borderRadius: 4,
  border: "1px solid rgba(255,255,255,0.3)",
  background: "rgba(255,255,255,0.08)",
  color: "white",
  cursor: "pointer",
  fontSize: 12,
};

/** Renders the source through a canvas with rotation+crop applied. Returns
 *  null while the canvas work is pending, then a data URL. */
function useTransformedSrc(
  src: string | null,
  rotation: Rotation,
  crop: ImageCropRect | null,
): string | null {
  const [out, setOut] = useState<string | null>(null);
  useEffect(() => {
    if (src === null) {
      setOut(null);
      return;
    }
    if (rotation === 0 && !crop) {
      setOut(src);
      return;
    }
    let cancelled = false;
    renderTransformed(src, rotation, crop)
      .then((dataUrl) => {
        if (!cancelled) setOut(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setOut(null);
      });
    return () => {
      cancelled = true;
    };
  }, [src, rotation, crop ? `${crop.x},${crop.y},${crop.width},${crop.height}` : ""]);
  return out;
}

async function renderTransformed(
  src: string,
  rotation: Rotation,
  crop: ImageCropRect | null,
): Promise<string> {
  if (rotation === 0 && !crop) return src;
  const img = await loadHtmlImage(src);
  const rotatedSwap = rotation === 90 || rotation === 270;
  const rotatedW = rotatedSwap ? img.naturalHeight : img.naturalWidth;
  const rotatedH = rotatedSwap ? img.naturalWidth : img.naturalHeight;

  const rotatedCanvas = document.createElement("canvas");
  rotatedCanvas.width = rotatedW;
  rotatedCanvas.height = rotatedH;
  const rctx = rotatedCanvas.getContext("2d");
  if (!rctx) throw new Error("Canvas 2D context unavailable");
  switch (rotation) {
    case 0:
      rctx.drawImage(img, 0, 0);
      break;
    case 90:
      rctx.translate(rotatedW, 0);
      rctx.rotate(Math.PI / 2);
      rctx.drawImage(img, 0, 0);
      break;
    case 180:
      rctx.translate(rotatedW, rotatedH);
      rctx.rotate(Math.PI);
      rctx.drawImage(img, 0, 0);
      break;
    case 270:
      rctx.translate(0, rotatedH);
      rctx.rotate(-Math.PI / 2);
      rctx.drawImage(img, 0, 0);
      break;
  }
  if (!crop) return rotatedCanvas.toDataURL("image/png");

  const cw = Math.max(1, Math.min(rotatedW, Math.round(crop.width)));
  const ch = Math.max(1, Math.min(rotatedH, Math.round(crop.height)));
  const cx = Math.max(0, Math.min(rotatedW - cw, Math.round(crop.x)));
  const cy = Math.max(0, Math.min(rotatedH - ch, Math.round(crop.y)));
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = cw;
  finalCanvas.height = ch;
  const fctx = finalCanvas.getContext("2d");
  if (!fctx) throw new Error("Canvas 2D context unavailable");
  fctx.drawImage(rotatedCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
  return finalCanvas.toDataURL("image/png");
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (event) => reject(event);
    img.src = src;
  });
}

function draftImageToContent(img: DraftImage): ImageContent {
  const out: ImageContent = { type: "image", imageNodeId: img.imageNodeId! };
  if (img.rotation !== 0) out.rotation = img.rotation;
  if (img.crop) out.crop = img.crop;
  return out;
}

// ---------- helpers ----------

function textOf(note: GoldmineNote): string {
  const block = note.content.find((c) => c.type === "text");
  return block && block.type === "text" ? block.text : "";
}

function linksOf(note: GoldmineNote): UrlContent[] {
  return note.content.filter((c): c is UrlContent => c.type === "url");
}

function imagesOf(note: GoldmineNote): ImageContent[] {
  return note.content.filter((c): c is ImageContent => c.type === "image");
}

function previewSrc(image: DraftImage, imageCache: ImageCache): string | null {
  if (image.blobUrl) return image.blobUrl;
  if (image.imageNodeId) {
    const cached = imageCache[image.imageNodeId];
    if (typeof cached === "string" && cached !== "loading" && cached !== "failed") {
      return cached;
    }
  }
  return null;
}

function applyToImage(
  setter: (updater: (prev: DraftImage[]) => DraftImage[]) => void,
  tempId: string,
  patch: (img: DraftImage) => DraftImage,
): void {
  setter((prev) => prev.map((i) => (i.tempId === tempId ? patch(i) : i)));
}

function generateTempId(): string {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  const withProtocol = /^[a-z][a-z0-9+\-.]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (!parsed.hostname.includes(".")) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function urlHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function buildShareUrl(fileKey: string, nodeId: FigmaNodeId): string {
  return `https://www.figma.com/file/${encodeURIComponent(fileKey)}?node-id=${encodeURIComponent(nodeId)}`;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy execCommand approach
    }
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function formatRelative(ts: number): string {
  const diff = Date.now() - ts;
  const sec = Math.round(diff / 1000);
  if (sec < 60) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  return `${day}d ago`;
}

export default render(Plugin);
