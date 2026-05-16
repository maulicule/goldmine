// Plugin UI (Preact, runs in an iframe).
//
// Direction: Notion-soft playful. All visual styling lives in ui.css
// (which imports ./design/tokens.css). This file owns state and event
// wiring; component rendering is delegated to ./components/.
//
// Theme is driven by prefers-color-scheme — Figma's iframe inherits
// the user's OS color scheme by default and updates when Figma's
// internal theme toggles. The `applyTheme` helper writes the
// data-theme attribute so the CSS variables in tokens.css cascade.
//
// First-time users see a 3-step onboarding intro; returning users
// (per figma.clientStorage) skip straight to the main panel.

import { render } from "@create-figma-plugin/ui";
import { emit, on } from "@create-figma-plugin/utilities";
import { Fragment, h, JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";

import { cssText } from "./styles";
import { EmptyState } from "./components/EmptyState";
import { EyeIcon } from "./components/EyeIcon";
import { ImageEditor } from "./components/ImageEditor";
import { ImageLightbox } from "./components/ImageLightbox";
import { NoteComposer } from "./components/NoteComposer";
import { NoteRow } from "./components/NoteRow";
import { Onboarding } from "./components/Onboarding";
import {
  applyToImage,
  buildShareUrl,
  copyToClipboard,
  generateTempId,
  imagesOf,
  linksOf,
  tagForNote,
  textOf,
} from "./components/helpers";
import { draftImageToContent } from "./components/imageTransform";
import type {
  DraftImage,
  ImageCache,
  OnboardingState,
  Rotation,
} from "./components/types";
import { applyTheme } from "./design/tokens";
import type {
  AddAttachmentsHandler,
  CreateNoteHandler,
  DeleteNoteHandler,
  ErrorHandler,
  ImageLoadedHandler,
  ImageNotFoundHandler,
  ImageUploadFailedHandler,
  ImageUploadedHandler,
  NotesLoadedHandler,
  PinsVisibilityHandler,
  PluginContextHandler,
  RemoveAttachmentHandler,
  RequestImageHandler,
  ResizeUiHandler,
  SelectionChangedHandler,
  SelectNodeHandler,
  SelectNodesHandler,
  SetOnboardingDismissedHandler,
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
  NoteContent,
  NoteId,
  SelectionSummary,
  TagName,
  UrlContent,
} from "./types";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_UI_SIZE = { width: 380, height: 620 };
const LIGHTBOX_UI_SIZE = { width: 900, height: 700 };

// Inject our stylesheet once, at module load, before any rendering. The
// build pipeline doesn't bundle side-effect `import "./ui.css"` calls
// (esbuild treats them as separate CSS output, which Figma plugins can't
// load), so we ship the CSS as a string and append it to <head> here.
if (typeof document !== "undefined" && !document.getElementById("goldmine-styles")) {
  const styleEl = document.createElement("style");
  styleEl.id = "goldmine-styles";
  styleEl.textContent = cssText;
  document.head.appendChild(styleEl);
}

function Plugin(): JSX.Element {
  const [notes, setNotes] = useState<GoldmineNote[]>([]);
  const [nodeNames, setNodeNames] = useState<Record<FigmaNodeId, string>>({});
  const [selection, setSelection] = useState<SelectionSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [draftText, setDraftText] = useState<string>("");
  const [draftLinks, setDraftLinks] = useState<UrlContent[]>([]);
  const [draftImages, setDraftImages] = useState<DraftImage[]>([]);
  const [draftTag, setDraftTag] = useState<TagName>("butter");

  const [editingNoteId, setEditingNoteId] = useState<NoteId | null>(null);
  const [editingText, setEditingText] = useState<string>("");
  const [editingLinks, setEditingLinks] = useState<UrlContent[]>([]);
  const [editingImages, setEditingImages] = useState<DraftImage[]>([]);
  const [editingTag, setEditingTag] = useState<TagName>("butter");

  const [managingNoteId, setManagingNoteId] = useState<NoteId | null>(null);
  const [pinsVisible, setPinsVisible] = useState<boolean>(true);
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<NoteId | null>(null);

  const [imageCache, setImageCache] = useState<ImageCache>({});
  const [viewingImage, setViewingImage] = useState<{
    src: string;
    imageNodeId?: FigmaNodeId;
  } | null>(null);
  const [imageEditorTarget, setImageEditorTarget] = useState<
    { tempId: string; source: "draft" | "editing" } | null
  >(null);
  const [confirmingDeleteNoteId, setConfirmingDeleteNoteId] = useState<NoteId | null>(null);

  // Onboarding gating. Stays "unknown" until PLUGIN_CONTEXT arrives, at
  // which point we either jump to "showing" (first-time user) or "done"
  // (returning user).
  const [onboardingState, setOnboardingState] = useState<OnboardingState>("unknown");
  const [onboardingStep, setOnboardingStep] = useState<number>(0);

  // Ticks every 60 s so formatRelative timestamps stay fresh without
  // requiring any other state change to trigger a re-render.
  const [, setTick] = useState(0);

  // Increments on every successful click of the CTA / Copy buttons. We
  // pass it as the `key` of the burst element so Preact re-mounts it,
  // restarting the CSS animation.
  const [ctaBurstKey, setCtaBurstKey] = useState(0);
  const [copiedBurstKey, setCopiedBurstKey] = useState(0);

  // ---------- Timestamp tick ----------
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  // ---------- Error auto-dismiss ----------
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 8_000);
    return () => clearTimeout(id);
  }, [error]);

  // ---------- Theme observer ----------
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = (): void => applyTheme(mql.matches ? "dark" : "light");
    apply();
    if (mql.addEventListener) {
      mql.addEventListener("change", apply);
      return () => mql.removeEventListener("change", apply);
    }
    mql.addListener(apply);
    return () => mql.removeListener(apply);
  }, []);

  // ---------- Cursor halo ----------
  // One document-level listener finds the closest note row and writes
  // its --mx/--my CSS custom properties.
  useEffect(() => {
    function handle(e: MouseEvent): void {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const row = target.closest(".gm-note-row") as HTMLElement | null;
      if (!row) return;
      const rect = row.getBoundingClientRect();
      row.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      row.style.setProperty("--my", `${e.clientY - rect.top}px`);
    }
    document.addEventListener("mousemove", handle);
    return () => document.removeEventListener("mousemove", handle);
  }, []);

  // ---------- Main-thread event wiring ----------
  useEffect(() => {
    const offNotes = on<NotesLoadedHandler>("NOTES_LOADED", ({ notes, nodeNames }) => {
      setNotes(notes);
      setNodeNames(nodeNames);
    });
    const offSel = on<SelectionChangedHandler>("SELECTION_CHANGED", ({ selection }) =>
      setSelection(selection),
    );
    const offErr = on<ErrorHandler>("ERROR", ({ message }) => setError(message));
    const offVis = on<PinsVisibilityHandler>("PINS_VISIBILITY", ({ visible }) =>
      setPinsVisible(visible),
    );
    const offCtx = on<PluginContextHandler>(
      "PLUGIN_CONTEXT",
      ({ fileKey, onboardingDismissed }) => {
        setFileKey(fileKey);
        setOnboardingState((current) =>
          current === "unknown"
            ? onboardingDismissed
              ? "done"
              : "showing"
            : current,
        );
      },
    );
    const offImgUp = on<ImageUploadedHandler>("IMAGE_UPLOADED", ({ tempId, imageNodeId }) => {
      applyToImage(setDraftImages, tempId, (img) => ({ ...img, status: "ready", imageNodeId }));
      applyToImage(setEditingImages, tempId, (img) => ({ ...img, status: "ready", imageNodeId }));
    });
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
        setError(message);
      },
    );
    const offImgLoaded = on<ImageLoadedHandler>(
      "IMAGE_LOADED",
      ({ imageNodeId, bytes, mimeType }) => {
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
      offErr();
      offVis();
      offCtx();
      offImgUp();
      offImgFail();
      offImgLoaded();
      offImgMissing();
    };
  }, []);

  // ---------- Handlers ----------

  function handleTogglePins(): void {
    const next = !pinsVisible;
    setPinsVisible(next);
    emit<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", { visible: next });
  }

  function handleViewFullSize(src: string, imageNodeId?: FigmaNodeId): void {
    setViewingImage({ src, imageNodeId });
    emit<ResizeUiHandler>("RESIZE_UI", LIGHTBOX_UI_SIZE);
  }
  function handleCloseLightbox(): void {
    setViewingImage(null);
    emit<ResizeUiHandler>("RESIZE_UI", DEFAULT_UI_SIZE);
  }
  function handleViewAsset(imageNodeId: FigmaNodeId): void {
    emit<SelectNodeHandler>("SELECT_NODE", { nodeId: imageNodeId });
    handleCloseLightbox();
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
    const setter = imageEditorTarget.source === "draft" ? setDraftImages : setEditingImages;
    const targetId = imageEditorTarget.tempId;
    setter((prev) => prev.map((i) => (i.tempId === targetId ? { ...i, rotation, crop } : i)));
    setImageEditorTarget(null);
    emit<ResizeUiHandler>("RESIZE_UI", DEFAULT_UI_SIZE);
  }

  const imageBeingEdited = useMemo(() => {
    if (!imageEditorTarget) return null;
    const list = imageEditorTarget.source === "draft" ? draftImages : editingImages;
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
        `That image is ${(file.size / 1024 / 1024).toFixed(1)} MB. Goldmine caps at ${
          MAX_IMAGE_BYTES / 1024 / 1024
        } MB.`,
      );
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const blobUrl = URL.createObjectURL(file);
    const tempId = generateTempId();
    setter((prev) => [
      ...prev,
      { tempId, status: "uploading", blobUrl, mimeType: file.type, rotation: 0, crop: null },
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
    setCtaBurstKey((k) => k + 1);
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
      tag: draftTag,
    });
    for (const img of draftImages) {
      if (img.blobUrl) URL.revokeObjectURL(img.blobUrl);
    }
    setDraftText("");
    setDraftLinks([]);
    setDraftImages([]);
    setDraftTag("butter");
  }

  function handleStartEdit(note: GoldmineNote): void {
    setManagingNoteId(null);
    setEditingNoteId(note.id);
    setEditingText(textOf(note));
    setEditingLinks(linksOf(note));
    setEditingTag(tagForNote(note));
    setEditingImages(
      imagesOf(note).map<DraftImage>((block) => ({
        tempId: `existing:${block.imageNodeId}`,
        status: "ready",
        imageNodeId: block.imageNodeId,
        rotation: block.rotation ?? 0,
        crop: block.crop ?? null,
      })),
    );
    for (const block of imagesOf(note)) {
      requestImageIfNeeded(block.imageNodeId);
    }
  }
  function handleCancelEdit(): void {
    for (const img of editingImages) {
      if (img.blobUrl) URL.revokeObjectURL(img.blobUrl);
    }
    setEditingNoteId(null);
    setEditingText("");
    setEditingLinks([]);
    setEditingImages([]);
    setEditingTag("butter");
  }
  function handleSaveEdit(note: GoldmineNote): void {
    const text = editingText.trim();
    const readyImages = editingImages.filter((i) => i.status === "ready" && i.imageNodeId);
    if (text.length === 0 && editingLinks.length === 0 && readyImages.length === 0) return;
    const content: NoteContent[] = [];
    if (text.length > 0) content.push({ type: "text", text });
    content.push(...editingLinks);
    content.push(...readyImages.map<ImageContent>((i) => draftImageToContent(i)));
    content.push(
      ...note.content.filter(
        (c) => c.type !== "text" && c.type !== "url" && c.type !== "image",
      ),
    );
    emit<UpdateNoteHandler>("UPDATE_NOTE", {
      id: note.id,
      patch: { content, tag: editingTag },
    });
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
  function handleAddAttachments(note: GoldmineNote): void {
    const newIds = selection
      .map((s) => s.id)
      .filter((id) => !note.attachedNodeIds.includes(id));
    if (newIds.length === 0) return;
    emit<AddAttachmentsHandler>("ADD_ATTACHMENTS", { id: note.id, nodeIds: newIds });
  }
  function handleRemoveAttachment(note: GoldmineNote, nodeId: FigmaNodeId): void {
    if (note.attachedNodeIds.length <= 1) {
      setError("Can't remove the last attachment. Delete the nugget instead.");
      return;
    }
    emit<RemoveAttachmentHandler>("REMOVE_ATTACHMENT", { id: note.id, nodeId });
  }

  async function handleCopyShareLink(note: GoldmineNote): Promise<void> {
    if (!fileKey) {
      setError("Can't generate a share link — save the file first so Figma assigns it a key.");
      return;
    }
    const url = buildShareUrl(fileKey, note.attachedNodeIds[0]);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedNoteId(note.id);
      setCopiedBurstKey((k) => k + 1);
      setTimeout(() => {
        setCopiedNoteId((current) => (current === note.id ? null : current));
      }, 2000);
    } else {
      setError("Couldn't copy to clipboard. Try again or copy manually.");
    }
  }

  // ---------- Onboarding handlers ----------

  function handleOnboardNext(): void {
    if (onboardingStep < 2) setOnboardingStep(onboardingStep + 1);
    else handleOnboardFinish();
  }
  function handleOnboardBack(): void {
    if (onboardingStep > 0) setOnboardingStep(onboardingStep - 1);
  }
  function handleOnboardFinish(): void {
    setOnboardingState("done");
    emit<SetOnboardingDismissedHandler>("SET_ONBOARDING_DISMISSED", { dismissed: true });
  }

  // ---------- Derived values ----------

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
    selection.length <= 1 ? "Drop a nugget" : `Drop a nugget on ${selection.length} elements`;

  // ---------- Render ----------

  if (onboardingState === "unknown") {
    return <div class="gm-plugin" aria-busy="true"></div>;
  }
  if (onboardingState === "showing") {
    return (
      <Onboarding step={onboardingStep} onNext={handleOnboardNext} onBack={handleOnboardBack} />
    );
  }

  return (
    <div class="gm-plugin">
      <header class="gm-head">
        <div class="gm-brand">
          <span class="gm-brand-bullet" aria-hidden="true"></span>
          Goldmine
          <span class="gm-count">
            · {notes.length} {notes.length === 1 ? "nugget" : "nuggets"}
          </span>
        </div>
        <button type="button" class="gm-ghost-pill" onClick={handleTogglePins}>
          <EyeIcon visible={pinsVisible} />
          {pinsVisible ? "Pins on" : "Pins off"}
        </button>
      </header>

      {selectionTargetLabel ? (
        <Fragment>
          <div class="gm-panel-label">What you've picked</div>
          <div class="gm-panel-sub">{selectionTargetLabel}</div>
          <NoteComposer
            text={draftText}
            links={draftLinks}
            images={draftImages}
            imageCache={imageCache}
            tag={draftTag}
            onTagChange={setDraftTag}
            onTextChange={setDraftText}
            onLinksChange={setDraftLinks}
            onAddImage={(file) => handleAddImageTo(setDraftImages, file)}
            onRemoveImage={(tempId) => handleRemoveDraftImage(setDraftImages, tempId)}
            onRequestImage={requestImageIfNeeded}
            onViewFullSize={handleViewFullSize}
            onEditImage={(tempId) => handleStartImageEdit(tempId, "draft")}
            placeholder="Write a note for the selected element(s)…"
          />
          <button
            type="button"
            class="gm-primary-btn"
            disabled={!canCreate}
            aria-disabled={!canCreate}
            onClick={handleCreate}
          >
            {addButtonLabel}
            <span key={ctaBurstKey} class="gm-cta-burst" aria-hidden="true">
              <span></span>
              <span></span>
              <span></span>
              <span></span>
              <span></span>
              <span></span>
              <span></span>
              <span></span>
            </span>
          </button>
        </Fragment>
      ) : (
        <EmptyState />
      )}

      {notesForSelection.length > 0 && (
        <Fragment>
          <div class="gm-panel-label" style={{ marginTop: "var(--gm-space-8)" }}>
            {notesForSelection.length === 1
              ? "Nugget on this selection"
              : `${notesForSelection.length} nuggets on this selection`}
          </div>
          {notesForSelection.map((n) => (
            <NoteRow
              key={n.id}
              note={n}
              tag={tagForNote(n)}
              active={true}
              nodeNames={nodeNames}
              selection={selection}
              imageCache={imageCache}
              onRequestImage={requestImageIfNeeded}
              editing={editingNoteId === n.id}
              editingText={editingText}
              editingLinks={editingLinks}
              editingImages={editingImages}
              editingTag={editingTag}
              onEditingTextChange={setEditingText}
              onEditingLinksChange={setEditingLinks}
              onEditingTagChange={setEditingTag}
              onAddEditingImage={(file) => handleAddImageTo(setEditingImages, file)}
              onRemoveEditingImage={(tempId) => handleRemoveDraftImage(setEditingImages, tempId)}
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
              onAddAttachments={() => handleAddAttachments(n)}
              onRemoveAttachment={(nodeId) => handleRemoveAttachment(n, nodeId)}
              onCopyShareLink={() => handleCopyShareLink(n)}
              copied={copiedNoteId === n.id}
              copiedBurstKey={copiedBurstKey}
              canShare={fileKey !== null}
            />
          ))}
        </Fragment>
      )}

      {otherNotes.length > 0 && (
        <Fragment>
          <div class="gm-panel-label" style={{ marginTop: "var(--gm-space-9)" }}>
            Everything else on this page
          </div>
          <div class="gm-panel-sub">
            {otherNotes.length} {otherNotes.length === 1 ? "nugget" : "nuggets"} attached to
            {" "}other elements
          </div>
          {otherNotes.map((n) => (
            <NoteRow
              key={n.id}
              note={n}
              tag={tagForNote(n)}
              active={false}
              nodeNames={nodeNames}
              selection={selection}
              imageCache={imageCache}
              onRequestImage={requestImageIfNeeded}
              editing={editingNoteId === n.id}
              editingText={editingText}
              editingLinks={editingLinks}
              editingImages={editingImages}
              editingTag={editingTag}
              onEditingTextChange={setEditingText}
              onEditingLinksChange={setEditingLinks}
              onEditingTagChange={setEditingTag}
              onAddEditingImage={(file) => handleAddImageTo(setEditingImages, file)}
              onRemoveEditingImage={(tempId) => handleRemoveDraftImage(setEditingImages, tempId)}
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
              onAddAttachments={() => handleAddAttachments(n)}
              onRemoveAttachment={(nodeId) => handleRemoveAttachment(n, nodeId)}
              onCopyShareLink={() => handleCopyShareLink(n)}
              copied={copiedNoteId === n.id}
              copiedBurstKey={copiedBurstKey}
              canShare={fileKey !== null}
            />
          ))}
        </Fragment>
      )}

      {error && (
        <div class="gm-error" role="alert">
          <span class="gm-error-bullet" aria-hidden="true">!</span>
          <div style={{ flex: 1 }}>
            <strong class="gm-error-headline">Something didn't work</strong>
            <span class="gm-error-detail">{error}</span>
          </div>
          <button
            type="button"
            class="gm-error-dismiss"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {viewingImage !== null && (
        <ImageLightbox
          src={viewingImage.src}
          imageNodeId={viewingImage.imageNodeId}
          onClose={handleCloseLightbox}
          onViewAsset={handleViewAsset}
        />
      )}

      {imageBeingEdited !== null && (
        <ImageEditor
          image={imageBeingEdited}
          imageCache={imageCache}
          onConfirm={handleConfirmImageEdit}
          onCancel={handleCancelImageEdit}
        />
      )}
    </div>
  );
}

export default render(Plugin);
