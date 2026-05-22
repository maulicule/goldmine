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
import { useEffect, useMemo, useRef, useState } from "preact/hooks";

import { cssText } from "./styles";
import { LinkIcon, TagIcon, TrashIcon } from "./components/ActionIcons";
import { CrossPageCandidate } from "./components/CrossPageCandidate";
import { EmptyState } from "./components/EmptyState";
import { EyeIcon } from "./components/EyeIcon";
import { FilterToolbar, type TagFilter } from "./components/FilterToolbar";
import { GearIcon } from "./components/GearIcon";
import { PageGroupHeader } from "./components/PageGroupHeader";
import { SelectIcon } from "./components/SelectIcon";
import { SettingsPanel } from "./components/SettingsPanel";
import { SparkleIcon } from "./components/SparkleIcon";
import { TAG_LIST } from "./components/helpers";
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
import { DEFAULT_SLOT_LABELS } from "./types";
import type {
  FigmaNodeId,
  GoldmineNote,
  ImageContent,
  ImageCropRect,
  NoteAuthor,
  NoteContent,
  NoteId,
  SelectionSummary,
  SlotLabels,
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

/** Matches a nugget against an active filter. Query string is matched
 *  case-insensitively against text content, URL labels + hosts, author
 *  name, and the nugget number (including a leading "#"). Tag filter
 *  passes when set to "all" or when it matches the note's tag. */
function noteMatchesFilter(
  note: GoldmineNote,
  query: string,
  tag: TagFilter,
): boolean {
  if (tag !== "all" && tagForNote(note) !== tag) return false;
  if (query.length === 0) return true;

  if (textOf(note).toLowerCase().includes(query)) return true;
  for (const link of linksOf(note)) {
    if (link.label && link.label.toLowerCase().includes(query)) return true;
    if (link.url.toLowerCase().includes(query)) return true;
  }
  if (note.author.name.toLowerCase().includes(query)) return true;
  // "7" matches nugget 7; "#7" too. Numbers are tested as substrings so
  // "1" also matches 11, 21 — same behavior as the other text matches.
  const numQuery = query.replace(/^#/, "");
  if (String(note.noteNumber).includes(numQuery)) return true;

  return false;
}

/** Tab button for the "This page" / "All pages" segmented control.
 *  Renders as a flat text button with a colored bottom border when
 *  active. Sits on top of the toolbar's bottom border. */
interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}
function TabButton(props: TabButtonProps): JSX.Element {
  return (
    <button
      type="button"
      class={`gm-tab${props.active ? " gm-tab-active" : ""}`}
      role="tab"
      aria-selected={props.active}
      onClick={props.onClick}
      style={{
        padding: "8px 14px",
        background: "transparent",
        border: "none",
        borderBottom: props.active
          ? "2px solid var(--gm-ink)"
          : "2px solid transparent",
        color: props.active ? "var(--gm-ink)" : "var(--gm-muted)",
        fontFamily: "inherit",
        fontSize: "var(--gm-text-xs)",
        fontWeight: 500,
        cursor: "pointer",
        marginBottom: "-1px",
      }}
    >
      {props.label}{" "}
      <span style={{ opacity: 0.7 }}>· {props.count}</span>
    </button>
  );
}

/** Square icon-only button for the header utility row. Inherits
 *  `.gm-ghost-pill` styling but overrides padding so it stays square,
 *  and uses `aria-pressed` to expose its toggle state. The visual state
 *  (filled vs outlined icon) comes from each icon component. */
interface IconToggleButtonProps {
  label: string;
  pressed: boolean;
  onClick: () => void;
  children: preact.ComponentChildren;
}
function IconToggleButton(props: IconToggleButtonProps): JSX.Element {
  return (
    <button
      type="button"
      class="gm-ghost-pill gm-icon-btn"
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.label}
      onClick={props.onClick}
      style={{
        padding: "6px",
        width: "28px",
        height: "28px",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {props.children}
    </button>
  );
}

function Plugin(): JSX.Element {
  const [notes, setNotes] = useState<GoldmineNote[]>([]);
  const [allNotes, setAllNotes] = useState<Record<NoteId, GoldmineNote>>({});
  const [nodeNames, setNodeNames] = useState<Record<FigmaNodeId, string>>({});
  /** Notes whose every attached element has been deleted from the file.
   *  Computed authoritatively in main (via figma.getNodeById) and
   *  shipped in NOTES_LOADED — the UI can't tell "deleted" from "on
   *  another page" by inspecting nodeNames alone since that map is
   *  current-page-scoped. */
  const [orphanNoteIds, setOrphanNoteIds] = useState<Set<NoteId>>(new Set());
  /** Page-name lookup + canonical page order. Used by the cross-page
   *  link-mode candidate list. */
  const [pageNames, setPageNames] = useState<Record<FigmaNodeId, string>>({});
  const [pageOrder, setPageOrder] = useState<FigmaNodeId[]>([]);
  const [currentPageId, setCurrentPageId] = useState<FigmaNodeId>("");
  /** Top-level tab: "page" = the page-context view (composer + sections),
   *  "all" = a file-wide view grouped by page. */
  const [activeTab, setActiveTab] = useState<"page" | "all">("page");
  /** Sub-state of multi-select mode. "default" shows the action buttons,
   *  "retag-picker" swaps in 5 color swatches, "delete-confirm" shows a
   *  destructive confirm row. */
  const [bulkActionState, setBulkActionState] = useState<
    "default" | "retag-picker" | "delete-confirm"
  >("default");
  /** Threaded reply state. When `replyingToNoteId` is set, that note
   *  shows an inline reply composer below its replies. `replyDraft` is
   *  the text being typed; the composer is text-only for v1. */
  const [replyingToNoteId, setReplyingToNoteId] = useState<NoteId | null>(null);
  const [replyDraft, setReplyDraft] = useState<string>("");
  const [selection, setSelection] = useState<SelectionSummary[]>([]);
  const [, setAuthor] = useState<NoteAuthor | null>(null);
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
  /** Source of the active link operation. `null` outside link mode;
   *  equals the source note's id while the user is picking a target. */
  const [linkingFromNoteId, setLinkingFromNoteId] = useState<NoteId | null>(null);
  /** Persisted to figma.clientStorage; suppresses motion + decorative
   *  effects when true (CSS via `theme-lite` on the root). */
  const [liteMode, setLiteMode] = useState<boolean>(false);
  /** File-scoped slot labels — overrides the default {Idea,Bug,...}
   *  taxonomy when this file's admins have renamed slots. Lives under
   *  figma.root sharedPluginData; arrives in PLUGIN_CONTEXT and is
   *  re-pushed after every SAVE_SLOT_LABELS round-trip. */
  const [slotLabels, setSlotLabels] = useState<SlotLabels>({
    ...DEFAULT_SLOT_LABELS,
  });
  /** When true, the SettingsPanel overlay covers the plugin viewport.
   *  Toggled from the header gear button. Closed on save / cancel. */
  const [showSettings, setShowSettings] = useState<boolean>(false);
  /** Multi-select mode for bulk operations. When true, each note row
   *  becomes a toggleable checkbox; the action bar at the bottom enables
   *  "Link N together" once 2+ are selected. */
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [multiSelected, setMultiSelected] = useState<Set<NoteId>>(new Set());
  /** Briefly set when a canvas pin click maps to a nugget. Drives the
   *  scroll-into-view useEffect + the gm-focused class on the row. */
  const [focusedNoteId, setFocusedNoteId] = useState<NoteId | null>(null);
  /** Filter + search state. When `searchQuery` is non-empty or
   *  `tagFilter` !== "all", the two-section split collapses into one
   *  filtered list. */
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [tagFilter, setTagFilter] = useState<TagFilter>("all");

  // Onboarding gating. Stays "unknown" until PLUGIN_CONTEXT arrives, at
  // which point we either jump to "showing" (first-time user) or "done"
  // (returning user).
  const [onboardingState, setOnboardingState] = useState<OnboardingState>("unknown");
  const [onboardingStep, setOnboardingStep] = useState<number>(0);

  // Increments on every successful click of the CTA / Copy buttons. We
  // pass it as the `key` of the burst element so Preact re-mounts it,
  // restarting the CSS animation.
  const [ctaBurstKey, setCtaBurstKey] = useState(0);
  const [copiedBurstKey, setCopiedBurstKey] = useState(0);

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

  // ---------- FOCUS_NOTE handler ----------
  // Registered separately so the closure sees fresh values of the modes
  // that change its behavior. Re-binds when any of those change.
  useEffect(() => {
    const off = on<FocusNoteHandler>("FOCUS_NOTE", ({ noteId }) => {
      // Multi-select active → toggle the nugget into the bulk-link
      // selection instead of focusing.
      if (multiSelectMode) {
        setMultiSelected((prev) => {
          const next = new Set(prev);
          if (next.has(noteId)) next.delete(noteId);
          else next.add(noteId);
          return next;
        });
        return;
      }
      // Linking from a different nugget → confirm the link with this
      // nugget as the target. Lets the user wire connections from the
      // canvas, which is a big productivity win.
      if (linkingFromNoteId !== null && linkingFromNoteId !== noteId) {
        emit<ConnectNotesHandler>("CONNECT_NOTES", {
          a: linkingFromNoteId,
          b: noteId,
        });
        setLinkingFromNoteId(null);
        return;
      }
      // Linking source clicked its own pin → cancel link mode.
      if (linkingFromNoteId === noteId) {
        setLinkingFromNoteId(null);
        return;
      }
      // Default: highlight + scroll.
      setFocusedNoteId(noteId);
    });
    return off;
  }, [multiSelectMode, linkingFromNoteId]);

  // Scroll the focused row into view and clear the focus after a beat.
  useEffect(() => {
    if (focusedNoteId === null) return;
    const el = document.querySelector(
      `[data-note-id="${focusedNoteId}"]`,
    ) as HTMLElement | null;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    const timer = setTimeout(() => {
      setFocusedNoteId((current) => (current === focusedNoteId ? null : current));
    }, 1800);
    return () => clearTimeout(timer);
  }, [focusedNoteId]);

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
    const offNotes = on<NotesLoadedHandler>(
      "NOTES_LOADED",
      ({
        notes,
        nodeNames,
        allNotes,
        pageNames,
        pageOrder,
        currentPageId,
        orphanNoteIds,
      }) => {
        setNotes(notes);
        setNodeNames(nodeNames);
        setAllNotes(allNotes);
        setPageNames(pageNames);
        setPageOrder(pageOrder);
        setCurrentPageId(currentPageId);
        setOrphanNoteIds(new Set(orphanNoteIds));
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
    const offCtx = on<PluginContextHandler>(
      "PLUGIN_CONTEXT",
      ({
        fileKey,
        liteMode: liteModeFromCtx,
        onboardingDismissed,
        slotLabels: slotLabelsFromCtx,
      }) => {
        setFileKey(fileKey);
        setLiteMode(liteModeFromCtx);
        setSlotLabels(slotLabelsFromCtx);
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
    // FOCUS_NOTE listener is registered separately (in a useEffect with the
    // relevant state in its dependency array) because its behavior branches
    // on multiSelectMode / linkingFromNoteId / allNotes — all of which
    // would be captured stale here.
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

  // ---------- Handlers ----------

  function handleTogglePins(): void {
    const next = !pinsVisible;
    setPinsVisible(next);
    emit<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", { visible: next });
  }

  function handleToggleLiteMode(): void {
    // Optimistic flip — main writes to clientStorage asynchronously. A
    // failed write just means the preference doesn't survive the next
    // reload; the UI state is already correct for this session.
    const next = !liteMode;
    setLiteMode(next);
    emit<SetLiteModeHandler>("SET_LITE_MODE", { liteMode: next });
  }

  function handleOpenSettings(): void {
    setShowSettings(true);
  }
  function handleCloseSettings(): void {
    setShowSettings(false);
  }
  function handleSaveSettings(nextLabels: SlotLabels): void {
    // Optimistic update so the picker reflects the new wording before
    // main has finished normalizing + re-pushing PLUGIN_CONTEXT.
    setSlotLabels(nextLabels);
    emit<SaveSlotLabelsHandler>("SAVE_SLOT_LABELS", { slotLabels: nextLabels });
    setShowSettings(false);
  }

  // ---------- Linking handlers ----------

  function handleStartLinking(note: GoldmineNote): void {
    setLinkingFromNoteId(note.id);
  }
  function handleCancelLinking(): void {
    setLinkingFromNoteId(null);
  }
  function handleConfirmLink(target: GoldmineNote): void {
    if (linkingFromNoteId === null || linkingFromNoteId === target.id) {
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

  // ---------- Multi-select handlers ----------

  function handleEnterMultiSelect(): void {
    setMultiSelectMode(true);
    setMultiSelected(new Set());
    // Cancel any in-progress per-note modes — they don't compose with
    // bulk selection.
    setEditingNoteId(null);
    setManagingNoteId(null);
    setLinkingFromNoteId(null);
    setConfirmingDeleteNoteId(null);
  }
  function handleExitMultiSelect(): void {
    setMultiSelectMode(false);
    setMultiSelected(new Set());
    setBulkActionState("default");
  }
  function handleToggleMultiSelectMode(): void {
    if (multiSelectMode) handleExitMultiSelect();
    else handleEnterMultiSelect();
  }
  function handleToggleSelectInBulk(noteId: NoteId): void {
    setMultiSelected((prev) => {
      const next = new Set(prev);
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
  }
  function handleBulkLink(): void {
    if (multiSelected.size < 2) return;
    emit<BulkLinkNotesHandler>("BULK_LINK_NOTES", {
      noteIds: Array.from(multiSelected),
    });
    handleExitMultiSelect();
  }
  function handleStartBulkRetag(): void {
    if (multiSelected.size === 0) return;
    setBulkActionState("retag-picker");
  }
  function handleBulkRetag(tag: TagName): void {
    if (multiSelected.size === 0) return;
    emit<BulkRetagNotesHandler>("BULK_RETAG_NOTES", {
      noteIds: Array.from(multiSelected),
      tag,
    });
    handleExitMultiSelect();
  }
  function handleAskBulkDelete(): void {
    if (multiSelected.size === 0) return;
    setBulkActionState("delete-confirm");
  }
  function handleConfirmBulkDelete(): void {
    if (multiSelected.size === 0) return;
    emit<BulkDeleteNotesHandler>("BULK_DELETE_NOTES", {
      noteIds: Array.from(multiSelected),
    });
    handleExitMultiSelect();
  }
  function handleCancelBulkAction(): void {
    setBulkActionState("default");
  }

  function handleSwitchPage(pageId: FigmaNodeId): void {
    if (pageId === currentPageId) return;
    emit<SwitchPageHandler>("SWITCH_PAGE", { pageId });
  }

  // Hover halos. A 60ms grace on leave lets the cursor cross from one
  // row to the next without flicker — the timer is cleared the moment
  // a new row's enter fires.
  const hoverLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleHoverRow(noteId: NoteId): void {
    if (hoverLeaveTimerRef.current !== null) {
      clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
    emit<HighlightPinHandler>("HIGHLIGHT_PIN", { noteId });
  }
  function handleUnhoverRow(): void {
    if (hoverLeaveTimerRef.current !== null) {
      clearTimeout(hoverLeaveTimerRef.current);
    }
    hoverLeaveTimerRef.current = setTimeout(() => {
      emit<HighlightPinHandler>("HIGHLIGHT_PIN", { noteId: null });
      hoverLeaveTimerRef.current = null;
    }, 60);
  }

  // ---------- Reply handlers ----------

  function handleStartReply(parent: GoldmineNote): void {
    setReplyingToNoteId(parent.id);
    setReplyDraft("");
    // Reply is mutually exclusive with other compose-y modes.
    setEditingNoteId(null);
    setManagingNoteId(null);
    setLinkingFromNoteId(null);
    setConfirmingDeleteNoteId(null);
  }
  function handleCancelReply(): void {
    setReplyingToNoteId(null);
    setReplyDraft("");
  }
  function handleSubmitReply(): void {
    if (replyingToNoteId === null) return;
    const parent = allNotes[replyingToNoteId];
    if (!parent) return;
    const text = replyDraft.trim();
    if (text.length === 0) return;
    emit<CreateNoteHandler>("CREATE_NOTE", {
      attachedNodeIds: parent.attachedNodeIds,
      content: [{ type: "text", text }],
      tag: tagForNote(parent),
      parentNoteId: parent.id,
    });
    setReplyingToNoteId(null);
    setReplyDraft("");
  }

  // Reply edit/delete reuse the existing editingNoteId / confirmingDeleteNoteId
  // single-target state — only one note (parent or reply) can be in any
  // of those modes at a time.
  function handleStartEditReply(replyId: NoteId): void {
    const reply = allNotes[replyId];
    if (!reply) return;
    setManagingNoteId(null);
    setLinkingFromNoteId(null);
    setReplyingToNoteId(null);
    setEditingNoteId(replyId);
    setEditingText(textOf(reply));
    setEditingLinks([]);
    setEditingImages([]);
    setEditingTag(tagForNote(reply));
  }
  function handleSaveEditReply(replyId: NoteId): void {
    const reply = allNotes[replyId];
    if (!reply) return;
    const text = editingText.trim();
    if (text.length === 0) return;
    // Replies are text-only for v1, but preserve any non-text content
    // blocks just in case a future version added them.
    const newContent: NoteContent[] = [{ type: "text", text }];
    for (const c of reply.content) {
      if (c.type !== "text") newContent.push(c);
    }
    emit<UpdateNoteHandler>("UPDATE_NOTE", {
      id: replyId,
      patch: { content: newContent },
    });
    handleCancelEdit();
  }
  function handleAskDeleteReply(replyId: NoteId): void {
    setConfirmingDeleteNoteId(replyId);
  }
  function handleConfirmDeleteReply(replyId: NoteId): void {
    emit<DeleteNoteHandler>("DELETE_NOTE", { id: replyId });
    setConfirmingDeleteNoteId(null);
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

  // Group all replies by their parent's id. Used to feed each NoteRow
  // its threaded children. Replies that come back from the data layer
  // are not necessarily on the current page — we use the file-wide
  // `allNotes` map so threads survive cross-page parents.
  const repliesByParent = useMemo(() => {
    const map = new Map<NoteId, GoldmineNote[]>();
    for (const note of Object.values(allNotes)) {
      if (!note.parentNoteId) continue;
      const list = map.get(note.parentNoteId) ?? [];
      list.push(note);
      map.set(note.parentNoteId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.createdAt - b.createdAt);
    }
    return map;
  }, [allNotes]);

  // Top-level notes (no `parentNoteId`) are the only thing rendered in
  // the main list — replies render inline under their parent.
  const topLevelNotes = useMemo(
    () => notes.filter((n) => !n.parentNoteId),
    [notes],
  );

  const notesForSelection = useMemo(() => {
    if (selection.length === 0) return [];
    const sel = new Set(selection.map((s) => s.id));
    return topLevelNotes.filter((n) =>
      n.attachedNodeIds.some((id) => sel.has(id)),
    );
  }, [topLevelNotes, selection]);
  const otherNotes = useMemo(
    () => notes.filter((n) => !notesForSelection.includes(n)),
    [notes, notesForSelection],
  );
  const currentPageNoteIds = useMemo(
    () => new Set(notes.map((n) => n.id)),
    [notes],
  );

  // ---------- Filtering ----------
  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filterActive = trimmedQuery.length > 0 || tagFilter !== "all";
  const filteredNotes = useMemo(() => {
    if (!filterActive) return topLevelNotes;
    return topLevelNotes.filter((n) =>
      noteMatchesFilter(n, trimmedQuery, tagFilter),
    );
  }, [topLevelNotes, trimmedQuery, tagFilter, filterActive]);
  const filteredForSelection = useMemo(
    () => filteredNotes.filter((n) => notesForSelection.includes(n)),
    [filteredNotes, notesForSelection],
  );
  const filteredOther = useMemo(
    () => filteredNotes.filter((n) => !notesForSelection.includes(n)),
    [filteredNotes, notesForSelection],
  );

  // All-pages tab grouping: every nugget in the file, filtered, grouped
  // by host page, sorted within each group by nugget number. Pages are
  // listed in Figma's canonical pages-panel order.
  const notesByPage = useMemo(() => {
    const groups = new Map<FigmaNodeId, GoldmineNote[]>();
    for (const note of Object.values(allNotes)) {
      if (!noteMatchesFilter(note, trimmedQuery, tagFilter)) continue;
      const pageId = note.pageIds[0];
      if (!pageId) continue;
      const list = groups.get(pageId) ?? [];
      list.push(note);
      groups.set(pageId, list);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => a.noteNumber - b.noteNumber);
    }
    return pageOrder
      .filter((id) => groups.has(id))
      .map((id) => ({
        pageId: id,
        pageName: pageNames[id] ?? "Unknown page",
        notes: groups.get(id)!,
      }));
  }, [allNotes, pageOrder, pageNames, trimmedQuery, tagFilter]);
  const allFileMatchCount = useMemo(
    () => notesByPage.reduce((sum, g) => sum + g.notes.length, 0),
    [notesByPage],
  );

  // Cross-page candidates for link mode: every nugget in the file that
  // (a) isn't on the current page, (b) isn't the link source itself,
  // and (c) passes the active filter. Sorted by page order (matching
  // Figma's pages panel), then by nugget number within each page.
  const offPageCandidates = useMemo(() => {
    if (linkingFromNoteId === null) return [];
    const pageRank = new Map<FigmaNodeId, number>(
      pageOrder.map((id, i) => [id, i]),
    );
    return Object.values(allNotes)
      .filter(
        (n) =>
          !currentPageNoteIds.has(n.id) &&
          n.id !== linkingFromNoteId &&
          noteMatchesFilter(n, trimmedQuery, tagFilter),
      )
      .sort((a, b) => {
        const ar = pageRank.get(a.pageIds[0]) ?? Number.MAX_SAFE_INTEGER;
        const br = pageRank.get(b.pageIds[0]) ?? Number.MAX_SAFE_INTEGER;
        if (ar !== br) return ar - br;
        return a.noteNumber - b.noteNumber;
      });
  }, [allNotes, currentPageNoteIds, linkingFromNoteId, pageOrder, trimmedQuery, tagFilter]);
  const selectionTargetLabel =
    selection.length === 0
      ? null
      : selection.length === 1
        ? `${selection[0].name} · ${selection[0].type}`
        : `${selection.length} elements selected`;
  // Derived: does the user have *any* draft content right now? Used to
  // tailor the empty-selection hint copy and to gate the friendly
  // empty-state illustration (we tuck the illustration away the moment
  // they start typing so it doesn't distract from their writing).
  const hasDraft =
    draftText.trim().length > 0 ||
    draftLinks.length > 0 ||
    draftImages.some((i) => i.status === "ready");
  const addButtonLabel =
    selection.length === 0
      ? "Select an element to attach"
      : selection.length === 1
        ? "Drop a nugget"
        : `Drop a nugget on ${selection.length} elements`;

  // ---------- Render ----------

  const rootClass = `gm-plugin${liteMode ? " theme-lite" : ""}`;

  if (onboardingState === "unknown") {
    return <div class={rootClass} aria-busy="true"></div>;
  }
  if (onboardingState === "showing") {
    return (
      <Onboarding step={onboardingStep} onNext={handleOnboardNext} onBack={handleOnboardBack} />
    );
  }

  return (
    <div class={rootClass} style={{ position: "relative", minHeight: "100vh" }}>
      {showSettings && (
        <SettingsPanel
          slotLabels={slotLabels}
          onSave={handleSaveSettings}
          onClose={handleCloseSettings}
        />
      )}
      <header class="gm-head">
        <div class="gm-brand">
          <span class="gm-brand-bullet" aria-hidden="true"></span>
          Goldmine
          <span
            class="gm-count"
            title={`${notes.length} ${notes.length === 1 ? "nugget" : "nuggets"} on this page`}
          >
            · {notes.length}
          </span>
        </div>
        <div
          class="gm-head-actions"
          style={{ display: "flex", gap: "4px", flexShrink: 0 }}
        >
          <IconToggleButton
            label={multiSelectMode ? "Exit multi-select" : "Bulk-select nuggets"}
            pressed={multiSelectMode}
            onClick={handleToggleMultiSelectMode}
          >
            <SelectIcon active={multiSelectMode} />
          </IconToggleButton>
          <IconToggleButton
            label={
              liteMode
                ? "Lite mode on — click to enable full motion + effects"
                : "Lite mode off — click to reduce motion + effects"
            }
            pressed={liteMode}
            onClick={handleToggleLiteMode}
          >
            <SparkleIcon active={liteMode} />
          </IconToggleButton>
          <IconToggleButton
            label={pinsVisible ? "Pins visible — click to hide" : "Pins hidden — click to show"}
            pressed={pinsVisible}
            onClick={handleTogglePins}
          >
            <EyeIcon visible={pinsVisible} />
          </IconToggleButton>
          <IconToggleButton
            label="Settings"
            pressed={showSettings}
            onClick={handleOpenSettings}
          >
            <GearIcon active={showSettings} />
          </IconToggleButton>
        </div>
      </header>

      <FilterToolbar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        tagFilter={tagFilter}
        onTagFilterChange={setTagFilter}
        slotLabels={slotLabels}
        totalCount={notes.length}
        matchCount={filteredNotes.length}
        active={filterActive}
      />

      {/* Tab strip — "This page" / "All pages". A two-pill segmented
          control. Active tab gets a darker bottom border + ink color. */}
      <div
        class="gm-tabs"
        role="tablist"
        style={{
          display: "flex",
          gap: "2px",
          borderBottom: "1px solid var(--gm-line)",
          margin: "8px 0",
        }}
      >
        <TabButton
          active={activeTab === "page"}
          onClick={() => setActiveTab("page")}
          label="This page"
          count={notes.length}
        />
        <TabButton
          active={activeTab === "all"}
          onClick={() => setActiveTab("all")}
          label="All pages"
          count={Object.keys(allNotes).length}
        />
      </div>

      {activeTab === "all" ? (
        <Fragment>
          <div
            class="gm-panel-sub"
            style={{ marginTop: "4px", marginBottom: "12px" }}
          >
            Browse + bulk-act across every page. Switch to a page to drop a new
            nugget there.
          </div>
          {allFileMatchCount === 0 ? (
            <div class="gm-empty-filter">
              <p>
                {filterActive
                  ? "No nuggets match these filters."
                  : "No nuggets in this file yet."}
              </p>
            </div>
          ) : (
            notesByPage.map((group) => (
              <Fragment key={group.pageId}>
                <PageGroupHeader
                  pageName={group.pageName}
                  count={group.notes.length}
                  isCurrent={group.pageId === currentPageId}
                  onSwitch={() => handleSwitchPage(group.pageId)}
                />
                {group.notes.map((n) => (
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
                    slotLabels={slotLabels}
                    isOrphan={orphanNoteIds.has(n.id)}
                    onEditingTextChange={setEditingText}
                    onEditingLinksChange={setEditingLinks}
                    onEditingTagChange={setEditingTag}
                    onAddEditingImage={(file) =>
                      handleAddImageTo(setEditingImages, file)
                    }
                    onRemoveEditingImage={(tempId) =>
                      handleRemoveDraftImage(setEditingImages, tempId)
                    }
                    onViewFullSize={handleViewFullSize}
                    onEditEditingImage={(tempId) =>
                      handleStartImageEdit(tempId, "editing")
                    }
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
                    onRemoveAttachment={(nodeId) =>
                      handleRemoveAttachment(n, nodeId)
                    }
                    onCopyShareLink={() => handleCopyShareLink(n)}
                    copied={copiedNoteId === n.id}
                    copiedBurstKey={copiedBurstKey}
                    canShare={fileKey !== null}
                    allNotes={allNotes}
                    currentPageNoteIds={currentPageNoteIds}
                    linkingFromNoteId={linkingFromNoteId}
                    onStartLinking={() => handleStartLinking(n)}
                    onCancelLinking={handleCancelLinking}
                    onConfirmLink={() => handleConfirmLink(n)}
                    onUnlinkNote={(connectedId) => handleUnlinkNote(n, connectedId)}
                    onJumpToNote={handleJumpToNote}
                    multiSelectMode={multiSelectMode}
                    multiSelected={multiSelected.has(n.id)}
                    onToggleMultiSelect={() => handleToggleSelectInBulk(n.id)}
                    focused={focusedNoteId === n.id}
                    replies={repliesByParent.get(n.id) ?? []}
                    isReplying={replyingToNoteId === n.id}
                    replyDraft={replyDraft}
                    onReplyDraftChange={setReplyDraft}
                    onStartReply={() => handleStartReply(n)}
                    onCancelReply={handleCancelReply}
                    onSubmitReply={handleSubmitReply}
                    editingReplyId={editingNoteId}
                    editingReplyText={editingText}
                    confirmingDeleteReplyId={confirmingDeleteNoteId}
                    onStartEditReply={handleStartEditReply}
                    onEditReplyTextChange={setEditingText}
                    onSaveEditReply={handleSaveEditReply}
                    onCancelEditReply={handleCancelEdit}
                    onAskDeleteReply={handleAskDeleteReply}
                    onCancelDeleteReply={handleCancelDelete}
                    onConfirmDeleteReply={handleConfirmDeleteReply}
                    focusedReplyId={focusedNoteId}
                    onHover={() => handleHoverRow(n.id)}
                    onUnhover={handleUnhoverRow}
                  />
                ))}
              </Fragment>
            ))
          )}
        </Fragment>
      ) : (
        <Fragment>
          {/* Composer is ALWAYS available on the page tab now. The
              header copy adapts to whichever half of the flow the user
              starts with — selection first (today's path) or thought
              first (the new path). canCreate still gates on both
              content AND selection being present, so the button is the
              single point of commitment regardless of order. */}
          {selectionTargetLabel ? (
            <Fragment>
              <div class="gm-panel-label">What you've picked</div>
              <div class="gm-panel-sub">{selectionTargetLabel}</div>
            </Fragment>
          ) : (
            <Fragment>
              <div class="gm-panel-label">Capture a thought</div>
              <div class="gm-panel-sub">
                {hasDraft
                  ? "Now pick an element on canvas — the button will light up."
                  : "Start typing, or pick an element on canvas first. Either order works."}
              </div>
            </Fragment>
          )}
          <NoteComposer
            text={draftText}
            links={draftLinks}
            images={draftImages}
            imageCache={imageCache}
            tag={draftTag}
            slotLabels={slotLabels}
            onTagChange={setDraftTag}
            onTextChange={setDraftText}
            onLinksChange={setDraftLinks}
            onAddImage={(file) => handleAddImageTo(setDraftImages, file)}
            onRemoveImage={(tempId) => handleRemoveDraftImage(setDraftImages, tempId)}
            onRequestImage={requestImageIfNeeded}
            onViewFullSize={handleViewFullSize}
            onEditImage={(tempId) => handleStartImageEdit(tempId, "draft")}
            placeholder={
              selectionTargetLabel
                ? "Write a note for the selected element(s)…"
                : "Jot it down. Pick the target on canvas when you're ready."
            }
          />
          <button
            type="button"
            class="gm-primary-btn"
            disabled={!canCreate}
            aria-disabled={!canCreate}
            onClick={handleCreate}
            title={
              !canCreate && hasDraft && selection.length === 0
                ? "Select an element on canvas to attach this nugget."
                : undefined
            }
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
          {/* Show the illustrated empty state only when the page has
              no nuggets AND the user has no draft AND no selection —
              i.e. a true clean-slate landing. The moment they engage
              (type or select), we tuck it away so it doesn't compete
              with the composer for attention. */}
          {notes.length === 0 &&
            !hasDraft &&
            selection.length === 0 && <EmptyState />}
        </Fragment>
      )}

      {filteredForSelection.length > 0 && (
        <Fragment>
          <div class="gm-panel-label" style={{ marginTop: "20px" }}>
            {filterActive
              ? filteredForSelection.length === 1
                ? "Matching nugget on this selection"
                : `${filteredForSelection.length} matching nuggets on this selection`
              : filteredForSelection.length === 1
                ? "Nugget on this selection"
                : `${filteredForSelection.length} nuggets on this selection`}
          </div>
          {filteredForSelection.map((n) => (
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
              slotLabels={slotLabels}
              isOrphan={orphanNoteIds.has(n.id)}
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
              allNotes={allNotes}
              currentPageNoteIds={currentPageNoteIds}
              linkingFromNoteId={linkingFromNoteId}
              onStartLinking={() => handleStartLinking(n)}
              onCancelLinking={handleCancelLinking}
              onConfirmLink={() => handleConfirmLink(n)}
              onUnlinkNote={(connectedId) => handleUnlinkNote(n, connectedId)}
              onJumpToNote={handleJumpToNote}
              multiSelectMode={multiSelectMode}
              multiSelected={multiSelected.has(n.id)}
              onToggleMultiSelect={() => handleToggleSelectInBulk(n.id)}
              focused={focusedNoteId === n.id}
              replies={repliesByParent.get(n.id) ?? []}
              isReplying={replyingToNoteId === n.id}
              replyDraft={replyDraft}
              onReplyDraftChange={setReplyDraft}
              onStartReply={() => handleStartReply(n)}
              onCancelReply={handleCancelReply}
              onSubmitReply={handleSubmitReply}
              editingReplyId={editingNoteId}
              editingReplyText={editingText}
              confirmingDeleteReplyId={confirmingDeleteNoteId}
              onStartEditReply={handleStartEditReply}
              onEditReplyTextChange={setEditingText}
              onSaveEditReply={handleSaveEditReply}
              onCancelEditReply={handleCancelEdit}
              onAskDeleteReply={handleAskDeleteReply}
              onCancelDeleteReply={handleCancelDelete}
              onConfirmDeleteReply={handleConfirmDeleteReply}
              focusedReplyId={focusedNoteId}
              onHover={() => handleHoverRow(n.id)}
              onUnhover={handleUnhoverRow}
            />
          ))}
        </Fragment>
      )}

      {filteredOther.length > 0 && (
        <Fragment>
          <div class="gm-panel-label" style={{ marginTop: "24px" }}>
            {filterActive ? "Other matches on this page" : "Everything else on this page"}
          </div>
          <div class="gm-panel-sub">
            {filteredOther.length}{" "}
            {filteredOther.length === 1 ? "nugget" : "nuggets"} attached to other elements
          </div>
          {filteredOther.map((n) => (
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
              slotLabels={slotLabels}
              isOrphan={orphanNoteIds.has(n.id)}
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
              allNotes={allNotes}
              currentPageNoteIds={currentPageNoteIds}
              linkingFromNoteId={linkingFromNoteId}
              onStartLinking={() => handleStartLinking(n)}
              onCancelLinking={handleCancelLinking}
              onConfirmLink={() => handleConfirmLink(n)}
              onUnlinkNote={(connectedId) => handleUnlinkNote(n, connectedId)}
              onJumpToNote={handleJumpToNote}
              multiSelectMode={multiSelectMode}
              multiSelected={multiSelected.has(n.id)}
              onToggleMultiSelect={() => handleToggleSelectInBulk(n.id)}
              focused={focusedNoteId === n.id}
              replies={repliesByParent.get(n.id) ?? []}
              isReplying={replyingToNoteId === n.id}
              replyDraft={replyDraft}
              onReplyDraftChange={setReplyDraft}
              onStartReply={() => handleStartReply(n)}
              onCancelReply={handleCancelReply}
              onSubmitReply={handleSubmitReply}
              editingReplyId={editingNoteId}
              editingReplyText={editingText}
              confirmingDeleteReplyId={confirmingDeleteNoteId}
              onStartEditReply={handleStartEditReply}
              onEditReplyTextChange={setEditingText}
              onSaveEditReply={handleSaveEditReply}
              onCancelEditReply={handleCancelEdit}
              onAskDeleteReply={handleAskDeleteReply}
              onCancelDeleteReply={handleCancelDelete}
              onConfirmDeleteReply={handleConfirmDeleteReply}
              focusedReplyId={focusedNoteId}
              onHover={() => handleHoverRow(n.id)}
              onUnhover={handleUnhoverRow}
            />
          ))}
        </Fragment>
      )}

      {linkingFromNoteId !== null && (
        <Fragment>
          <div class="gm-panel-label" style={{ marginTop: "24px" }}>
            {offPageCandidates.length === 1
              ? "1 nugget on other pages"
              : `${offPageCandidates.length} nuggets on other pages`}
          </div>
          <div class="gm-panel-sub">
            Or switch pages in Figma and click a pin on canvas.
          </div>
          {offPageCandidates.length === 0 ? (
            <div class="gm-empty-filter" style={{ marginTop: "8px" }}>
              <p>
                {filterActive
                  ? "No off-page nuggets match the filter."
                  : "No nuggets on other pages yet."}
              </p>
            </div>
          ) : (
            offPageCandidates.map((n) => {
              const sourceNote =
                linkingFromNoteId !== null
                  ? allNotes[linkingFromNoteId] ?? null
                  : null;
              const alreadyLinked =
                sourceNote !== null &&
                sourceNote.connectedNoteIds.includes(n.id);
              return (
                <CrossPageCandidate
                  key={n.id}
                  note={n}
                  pageName={pageNames[n.pageIds[0]] ?? "Unknown page"}
                  alreadyLinked={alreadyLinked}
                  sourceNoteNumber={sourceNote?.noteNumber ?? null}
                  onLink={() => handleConfirmLink(n)}
                  onUnlink={() => {
                    if (sourceNote) {
                      handleUnlinkNote(sourceNote, n.id);
                    }
                    handleCancelLinking();
                  }}
                />
              );
            })
          )}
        </Fragment>
      )}

      {filterActive && filteredNotes.length === 0 && (
        <div class="gm-empty-filter">
          <p>No nuggets match these filters.</p>
        </div>
      )}

      {error && (
        <div class="gm-error" role="alert">
          <span class="gm-error-bullet" aria-hidden="true">!</span>
          <div>
            <strong class="gm-error-headline">Something didn't work</strong>
            <span class="gm-error-detail">{error}</span>
          </div>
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

      {multiSelectMode && (
        <div
          class="gm-multi-bar"
          role="region"
          aria-label="Bulk actions"
          style={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            padding: "12px 16px",
            background: "var(--gm-surface, #FFFFFF)",
            borderTop: "1px solid var(--gm-line, #EDE6DB)",
            boxShadow: "0 -4px 14px rgba(80, 60, 30, 0.06)",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            flexWrap: "wrap",
            zIndex: 100,
          }}
        >
          {bulkActionState === "retag-picker" ? (
            <Fragment>
              <span style={{ fontSize: "12px", color: "var(--gm-ink)" }}>
                <strong>
                  Re-tag {multiSelected.size}{" "}
                  {multiSelected.size === 1 ? "nugget" : "nuggets"}:
                </strong>
              </span>
              <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                {TAG_LIST.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    class={`gm-tag-btn gm-tag-btn-${tag}`}
                    onClick={() => handleBulkRetag(tag)}
                    aria-label={`Apply ${slotLabels[tag]} to ${multiSelected.size} ${
                      multiSelected.size === 1 ? "nugget" : "nuggets"
                    }`}
                    title={`Apply ${slotLabels[tag]}`}
                  ></button>
                ))}
              </div>
              <span style={{ flex: 1 }}></span>
              <button
                type="button"
                class="gm-action-btn"
                onClick={handleCancelBulkAction}
              >
                Cancel
              </button>
            </Fragment>
          ) : bulkActionState === "delete-confirm" ? (
            <Fragment>
              <span style={{ fontSize: "12px", color: "var(--gm-ink)" }}>
                <strong>
                  Delete {multiSelected.size}{" "}
                  {multiSelected.size === 1 ? "nugget" : "nuggets"}?
                </strong>
              </span>
              <span style={{ fontSize: "11px", color: "var(--gm-muted)" }}>
                Can't undo.
              </span>
              <span style={{ flex: 1 }}></span>
              <button
                type="button"
                class="gm-filled-btn gm-filled-danger"
                onClick={handleConfirmBulkDelete}
              >
                Delete
              </button>
              <button
                type="button"
                class="gm-action-btn"
                onClick={handleCancelBulkAction}
              >
                Cancel
              </button>
            </Fragment>
          ) : (
            <Fragment>
              <span style={{ fontSize: "12px", color: "var(--gm-ink)" }}>
                <strong>
                  {multiSelected.size === 0
                    ? "Pick one or more nuggets"
                    : `${multiSelected.size} selected`}
                </strong>
              </span>
              <span style={{ flex: 1 }}></span>
              <button
                type="button"
                class="gm-filled-btn gm-filled-sky"
                disabled={multiSelected.size < 2}
                aria-disabled={multiSelected.size < 2}
                onClick={handleBulkLink}
              >
                <LinkIcon />
                Link{multiSelected.size >= 2 ? ` ${multiSelected.size}` : ""} together
              </button>
              <button
                type="button"
                class="gm-action-btn"
                disabled={multiSelected.size === 0}
                aria-disabled={multiSelected.size === 0}
                onClick={handleStartBulkRetag}
              >
                <TagIcon />
                Re-tag
              </button>
              <button
                type="button"
                class="gm-action-btn gm-danger"
                disabled={multiSelected.size === 0}
                aria-disabled={multiSelected.size === 0}
                onClick={handleAskBulkDelete}
              >
                <TrashIcon />
                Delete{multiSelected.size > 0 ? ` ${multiSelected.size}` : ""}
              </button>
              <button
                type="button"
                class="gm-action-btn"
                onClick={handleExitMultiSelect}
              >
                Cancel
              </button>
            </Fragment>
          )}
        </div>
      )}
    </div>
  );
}

export default render(Plugin);
