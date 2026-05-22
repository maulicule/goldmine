// One nugget card. Carries the pin, content (text, chips, image thumbs,
// meta line), and the actions row. Switches between view, editing,
// managing-attachments, and confirming-delete modes via boolean props.
//
// data-tag drives the cursor halo color, the active border, the pin
// color, and the avatar color — all in CSS via attribute selectors.

import { Fragment, h, JSX } from "preact";
import { useState } from "preact/hooks";
import {
  CheckIcon,
  ConnectIcon,
  CopyIcon,
  CrosshairIcon,
  PencilIcon,
  ReplyIcon,
  TrashIcon,
} from "./ActionIcons";
import { AuthorAvatar } from "./AuthorAvatar";
import { ImageThumb } from "./ImageThumb";
import { LinkChip } from "./LinkChip";
import { NoteComposer } from "./NoteComposer";
import { NuggetChip } from "./NuggetChip";
import { PinSvg } from "./PinSvg";
import { ReplyRow } from "./ReplyRow";
import { imagesEqual, linksEqual, tagForNote } from "./helpers";
import { formatRelative, imagesOf, linksOf, textOf } from "./helpers";
import type { DraftImage, ImageCache } from "./types";
import type {
  FigmaNodeId,
  GoldmineNote,
  NoteId,
  SelectionSummary,
  SlotLabels,
  TagName,
  UrlContent,
} from "../types";

export interface NoteRowProps {
  note: GoldmineNote;
  tag: TagName;
  active: boolean;
  nodeNames: Record<FigmaNodeId, string>;
  selection: SelectionSummary[];
  imageCache: ImageCache;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  editing: boolean;
  editingText: string;
  editingLinks: UrlContent[];
  editingImages: DraftImage[];
  editingTag: TagName;
  /** File-scoped slot label mapping (Idea / Bug / ...) for the edit-mode
   *  TagPicker. Plumbed in from ui.tsx so every composer instance reads
   *  the same labels. */
  slotLabels: SlotLabels;
  /** True when every one of this note's attached elements has been
   *  deleted from the file entirely. Computed in main (via
   *  figma.getNodeById) so it's safe to render the badge regardless of
   *  which tab the row appears in — local heuristics over nodeNames
   *  would false-positive on cross-page nuggets shown in All-pages. */
  isOrphan: boolean;
  onEditingTextChange: (v: string) => void;
  onEditingLinksChange: (v: UrlContent[]) => void;
  onEditingTagChange: (tag: TagName) => void;
  onAddEditingImage: (file: File) => void;
  onRemoveEditingImage: (tempId: string) => void;
  onViewFullSize: (src: string, imageNodeId?: FigmaNodeId) => void;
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
  copiedBurstKey: number;
  canShare: boolean;
  /** Lookup table for linked-nugget chip rendering — we need the
   *  target's nugget number and (via currentPageNoteIds) whether it
   *  lives on the current page. */
  allNotes: Record<NoteId, GoldmineNote>;
  currentPageNoteIds: Set<NoteId>;
  /** Active link-mode source across the whole plugin. `null` when no
   *  linking is in progress; equals this note's id when this row is the
   *  source; equals some other id when this row is a candidate target. */
  linkingFromNoteId: NoteId | null;
  onStartLinking: () => void;
  onCancelLinking: () => void;
  onConfirmLink: () => void;
  onUnlinkNote: (connectedId: NoteId) => void;
  onJumpToNote: (noteId: NoteId) => void;
  /** When true, the row is read-only and clicking anywhere toggles its
   *  inclusion in the bulk-link group. Other modes (edit, manage, link,
   *  confirm-delete) are suppressed. */
  multiSelectMode: boolean;
  multiSelected: boolean;
  onToggleMultiSelect: () => void;
  /** True for ~1.8s after the user clicks the matching canvas pin (or
   *  relaunches the plugin from a pin). Drives the `gm-focused` class +
   *  the parent's scroll-into-view. */
  focused: boolean;
  /** Threaded replies under this nugget (children whose `parentNoteId`
   *  matches this note's id). Rendered inline below the main content. */
  replies: GoldmineNote[];
  /** True when this nugget is the active reply target (user clicked
   *  Reply on it). Renders the inline reply composer. */
  isReplying: boolean;
  replyDraft: string;
  onReplyDraftChange: (v: string) => void;
  onStartReply: () => void;
  onCancelReply: () => void;
  onSubmitReply: () => void;
  /** Edit / delete state for replies. Reuses the same single-target
   *  state from the parent — only one note (parent or reply) can be
   *  edited / pending-delete at a time. */
  editingReplyId: NoteId | null;
  editingReplyText: string;
  confirmingDeleteReplyId: NoteId | null;
  onStartEditReply: (replyId: NoteId) => void;
  onEditReplyTextChange: (v: string) => void;
  onSaveEditReply: (replyId: NoteId) => void;
  onCancelEditReply: () => void;
  onAskDeleteReply: (replyId: NoteId) => void;
  onCancelDeleteReply: () => void;
  onConfirmDeleteReply: (replyId: NoteId) => void;
  focusedReplyId: NoteId | null;
  /** Hover halo wiring. Fires on mouseenter into the row's bounding box
   *  (replies + composer included, since they're descendants) and on
   *  mouseleave. The parent debounces leave so cursor transitions
   *  between rows don't flicker the halo. */
  onHover: () => void;
  onUnhover: () => void;
}

export function NoteRow(props: NoteRowProps): JSX.Element {
  const { note, editing, managing, active, tag } = props;

  // Local "edit connections" mode: when on, every chip in the
  // Connected Nuggets group reveals its × for removal, AND an inline
  // "+ Add" affordance appears that drops the user into link mode to
  // wire up another nugget. Stays on until the user toggles it off.
  // (Does NOT auto-exit when connections drop to zero — the user may
  // have entered edit mode specifically to add new connections, and
  // bouncing them out would feel jarring.)
  const [editConnectionsMode, setEditConnectionsMode] = useState(false);

  const candidatesToAdd = props.selection.filter((s) => !note.attachedNodeIds.includes(s.id));
  const noteLinks = linksOf(note);
  const noteImages = imagesOf(note);
  const readyEditingImages = props.editingImages.filter((i) => i.status === "ready");

  // Orphan-ness is authoritatively computed in main and passed in as
  // a prop. Doing it here from nodeNames would false-positive for
  // cross-page nuggets shown in the All-pages tab (their nodes resolve
  // fine but aren't in this page-scoped nodeNames map).
  const isOrphan = props.isOrphan;

  // Save Changes is disabled until (a) there's at least some content and
  // (b) the composer's content differs from what's already saved. Without
  // (b), even clicking Edit and then Save (with no changes) would write a
  // new updatedAt and trigger downstream re-renders for nothing.
  const originalText = textOf(note).trim();
  const editingTextTrimmed = props.editingText.trim();
  const hasAnyContent =
    editingTextTrimmed.length > 0 ||
    props.editingLinks.length > 0 ||
    readyEditingImages.length > 0;
  const hasChanges =
    editingTextTrimmed !== originalText ||
    !linksEqual(noteLinks, props.editingLinks) ||
    !imagesEqual(noteImages, readyEditingImages) ||
    tagForNote(note) !== props.editingTag;
  const canSave = hasAnyContent && hasChanges;

  const rowClass = `gm-note-row${active ? " gm-active" : ""}${
    props.focused ? " gm-focused" : ""
  }${isOrphan ? " gm-orphan" : ""}`;

  // Three-way: "none" when nothing is linking; "source" when this row
  // initiated the link; "candidate" when another row is the source and
  // this row is a possible target. Drives which action surface renders
  // at the bottom of the card.
  const linkMode: "none" | "source" | "candidate" =
    props.linkingFromNoteId === null
      ? "none"
      : props.linkingFromNoteId === note.id
        ? "source"
        : "candidate";

  // Multi-select takes priority over every other mode. The row becomes a
  // big click target with a checkbox indicator and a read-only content
  // preview (pointer-events: none on the inner content layer routes all
  // clicks to the wrapper).
  if (props.multiSelectMode) {
    const wrapperClass =
      `${rowClass} gm-multi-clickable${props.multiSelected ? " gm-multi-on" : ""}`;
    return (
      <div
        class={wrapperClass}
        data-tag={tag}
        data-note-id={note.id}
        onMouseEnter={props.onHover}
        onMouseLeave={props.onUnhover}
        role="checkbox"
        aria-checked={props.multiSelected}
        tabIndex={0}
        onClick={props.onToggleMultiSelect}
        onKeyDown={(event: KeyboardEvent) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            props.onToggleMultiSelect();
          }
        }}
        style={{ cursor: "pointer", position: "relative" }}
      >
        <span
          class="gm-multi-check"
          aria-hidden="true"
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            width: "20px",
            height: "20px",
            borderRadius: "50%",
            border: "1.5px solid var(--gm-line, #DDD4C2)",
            background: props.multiSelected
              ? "var(--gm-ink, #2E2620)"
              : "var(--gm-bg, #FBF8F3)",
            color: "var(--gm-surface, #FFFFFF)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "12px",
            fontWeight: 600,
            lineHeight: 1,
            zIndex: 2,
            transition: "background 150ms ease, border-color 150ms ease",
          }}
        >
          {props.multiSelected ? "✓" : ""}
        </span>
        <div style={{ pointerEvents: "none" }}>
          <div class="gm-note-row-head">
            <PinSvg num={note.noteNumber} />
            <div class="gm-note-body">
              <div class="gm-note-text">{textOf(note)}</div>
              {noteLinks.length > 0 && (
                <div class="gm-chips">
                  {noteLinks.map((link, i) => (
                    <LinkChip key={`${link.url}-${i}`} link={link} />
                  ))}
                </div>
              )}
              {noteImages.length > 0 && (
                <div class="gm-thumb-row">
                  {noteImages.map((b) => (
                    <ImageThumb
                      key={b.imageNodeId}
                      image={{
                        tempId: `existing:${b.imageNodeId}`,
                        status: "ready",
                        imageNodeId: b.imageNodeId,
                        rotation: b.rotation ?? 0,
                        crop: b.crop ?? null,
                      }}
                      imageCache={props.imageCache}
                      onRequestImage={props.onRequestImage}
                      onViewFullSize={props.onViewFullSize}
                    />
                  ))}
                </div>
              )}
              {note.connectedNoteIds.length > 0 && (
                <div
                  class="gm-connected-section"
                  style={{ marginTop: "var(--gm-space-3, 10px)" }}
                >
                  <div
                    class="gm-connected-label"
                    style={{
                      fontSize: "11.5px",
                      color: "var(--gm-muted)",
                      fontWeight: 500,
                      marginBottom: "6px",
                      letterSpacing: "0.01em",
                    }}
                  >
                    Connected Nuggets
                  </div>
                  <div
                    class="gm-connected-chips"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "8px",
                      alignItems: "center",
                    }}
                  >
                    {note.connectedNoteIds.map((connectedId) => (
                      <NuggetChip
                        key={connectedId}
                        noteId={connectedId}
                        target={props.allNotes[connectedId] ?? null}
                        onCurrentPage={props.currentPageNoteIds.has(connectedId)}
                        compact
                      />
                    ))}
                  </div>
                </div>
              )}
              <div class="gm-meta">
                <span class="gm-meta-author">
                  <AuthorAvatar
                    name={note.author.name}
                    photoUrl={note.author.photoUrl}
                    tag={tag}
                  />
                  {note.author.name}
                </span>
                <span class="gm-meta-dot" aria-hidden="true"></span>
                <span>{formatRelative(note.updatedAt)}</span>
                <span class="gm-meta-dot" aria-hidden="true"></span>
                <span>
                  {note.attachedNodeIds.length}{" "}
                  {note.attachedNodeIds.length === 1 ? "element" : "elements"}
                </span>
                {props.replies.length > 0 && (
                  <Fragment>
                    <span class="gm-meta-dot" aria-hidden="true"></span>
                    <span>
                      {props.replies.length}{" "}
                      {props.replies.length === 1 ? "reply" : "replies"}
                    </span>
                  </Fragment>
                )}
                {isOrphan && (
                  <Fragment>
                    <span class="gm-meta-dot" aria-hidden="true"></span>
                    <span
                      class="gm-orphan-badge"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "1px 8px",
                        background: "var(--gm-danger-soft, #FBE4E0)",
                        color: "var(--gm-danger, #C8584A)",
                        borderRadius: "var(--gm-radius-pill, 999px)",
                        fontSize: "10.5px",
                        fontWeight: 600,
                        letterSpacing: "0.02em",
                        textTransform: "uppercase",
                      }}
                    >
                      Orphan
                    </span>
                  </Fragment>
                )}
              </div>
            </div>
          </div>
          {props.replies.length > 0 && (
            <div class="gm-replies" style={{ marginLeft: "36px", marginTop: "8px" }}>
              {props.replies.map((reply) => (
                <ReplyRow
                  key={reply.id}
                  reply={reply}
                  tag={tagForNote(reply)}
                  editing={false}
                  editingText=""
                  onEditingTextChange={() => undefined}
                  onStartEdit={() => undefined}
                  onSaveEdit={() => undefined}
                  onCancelEdit={() => undefined}
                  confirmingDelete={false}
                  onAskDelete={() => undefined}
                  onCancelDelete={() => undefined}
                  onConfirmDelete={() => undefined}
                  focused={false}
                  readOnly
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (editing) {
    return (
      <div
        class={rowClass}
        data-tag={tag}
        data-note-id={note.id}
        onMouseEnter={props.onHover}
        onMouseLeave={props.onUnhover}
      >
        <div class="gm-note-row-head">
          <PinSvg num={note.noteNumber} />
          <div class="gm-note-body">
            <NoteComposer
              text={props.editingText}
              links={props.editingLinks}
              images={props.editingImages}
              imageCache={props.imageCache}
              tag={props.editingTag}
              slotLabels={props.slotLabels}
              onTagChange={props.onEditingTagChange}
              onTextChange={props.onEditingTextChange}
              onLinksChange={props.onEditingLinksChange}
              onAddImage={props.onAddEditingImage}
              onRemoveImage={props.onRemoveEditingImage}
              onRequestImage={props.onRequestImage}
              onViewFullSize={props.onViewFullSize}
              onEditImage={props.onEditEditingImage}
              placeholder="Edit this nugget…"
            />
            <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                class="gm-primary-btn"
                style={{ width: "auto", margin: 0, padding: "9px 18px" }}
                disabled={!canSave}
                aria-disabled={!canSave}
                onClick={props.onSaveEdit}
              >
                Save changes
              </button>
              <button
                type="button"
                class="gm-action-btn"
                style={{ padding: "9px 14px" }}
                onClick={props.onCancelEdit}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (managing) {
    return (
      <div
        class={rowClass}
        data-tag={tag}
        data-note-id={note.id}
        onMouseEnter={props.onHover}
        onMouseLeave={props.onUnhover}
      >
        <div class="gm-note-row-head">
          <PinSvg num={note.noteNumber} />
          <div class="gm-note-body">
            <div class="gm-note-text">{textOf(note)}</div>
            {noteLinks.length > 0 && (
              <div class="gm-chips">
                {noteLinks.map((link, i) => (
                  <LinkChip key={`${link.url}-${i}`} link={link} />
                ))}
              </div>
            )}
            {noteImages.length > 0 && (
              <div class="gm-thumb-row">
                {noteImages.map((b) => (
                  <ImageThumb
                    key={b.imageNodeId}
                    image={{
                      tempId: `existing:${b.imageNodeId}`,
                      status: "ready",
                      imageNodeId: b.imageNodeId,
                      rotation: b.rotation ?? 0,
                      crop: b.crop ?? null,
                    }}
                    imageCache={props.imageCache}
                    onRequestImage={props.onRequestImage}
                    onViewFullSize={props.onViewFullSize}
                  />
                ))}
              </div>
            )}

            <div
              style={{
                marginTop: "12px",
                fontSize: "11.5px",
                color: "var(--gm-muted)",
                fontWeight: 500,
              }}
            >
              Attached to
            </div>
            {note.attachedNodeIds.map((nodeId) => (
              <div key={nodeId} class="gm-attach-row">
                <span class="gm-attach-row-name">
                  <span aria-hidden="true">▭</span>
                  {props.nodeNames[nodeId] ?? "(missing)"}
                </span>
                <span class="gm-attach-row-actions">
                  <button type="button" class="gm-action-btn" onClick={() => props.onJump(nodeId)}>
                    Jump
                  </button>
                  <button
                    type="button"
                    class="gm-action-btn gm-danger"
                    disabled={note.attachedNodeIds.length <= 1}
                    onClick={() => props.onRemoveAttachment(nodeId)}
                  >
                    Remove
                  </button>
                </span>
              </div>
            ))}

            {candidatesToAdd.length === 0 ? (
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "12px",
                  color: "var(--gm-muted)",
                }}
              >
                Select element(s) on canvas to attach more.
              </div>
            ) : (
              <div class="gm-attach-callout">
                <strong>{candidatesToAdd.length} more selected on canvas.</strong>
                <span class="gm-attach-callout-spacer"></span>
                <button
                  type="button"
                  class="gm-filled-btn gm-filled-sky"
                  onClick={props.onAddAttachments}
                >
                  Attach {candidatesToAdd.length === 1 ? "one" : "all"}
                </button>
              </div>
            )}

            <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
              <button type="button" class="gm-action-btn" onClick={props.onEndManage}>
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      class={rowClass}
      data-tag={tag}
      data-note-id={note.id}
      onMouseEnter={props.onHover}
      onMouseLeave={props.onUnhover}
    >
      {/* Delete-confirm banner. Lives at the TOP of the card now that
          the Delete affordance moved to the top-right corner — the user's
          eye stays in the same region as where they just clicked. */}
      {props.confirmingDelete && (
        <div
          class="gm-confirm-strip"
          role="alertdialog"
          style={{ marginBottom: "12px" }}
        >
          <strong>
            Delete nugget {note.noteNumber}
            {props.replies.length > 0
              ? ` + ${props.replies.length} ${
                  props.replies.length === 1 ? "reply" : "replies"
                }`
              : ""}
            ?
          </strong>
          <span class="gm-confirm-soft">Can't undo.</span>
          <span class="gm-confirm-spacer"></span>
          <button
            type="button"
            class="gm-filled-btn gm-filled-danger"
            onClick={props.onConfirmDelete}
          >
            Delete
          </button>
          <button type="button" class="gm-action-btn" onClick={props.onCancelDelete}>
            Keep
          </button>
        </div>
      )}
      {/* Corner icon-only actions for the secondary, high-stakes actions
          (Copy link, Delete). Only visible in the default view sub-state —
          hidden in delete-confirm + link-mode so the user's attention
          stays on the active prompt. */}
      {linkMode === "none" && !props.confirmingDelete && (
        <div
          class="gm-corner-actions"
          style={{
            position: "absolute",
            top: "10px",
            right: "10px",
            display: "flex",
            gap: "4px",
            zIndex: 2,
          }}
        >
          <button
            type="button"
            class={`gm-icon-only-btn${props.copied ? " gm-copied" : ""}`}
            disabled={!props.canShare}
            aria-label={props.copied ? "Share link copied" : "Copy share link"}
            title={props.copied ? "Copied!" : "Copy share link"}
            onClick={props.onCopyShareLink}
            style={{
              width: "28px",
              height: "28px",
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              border: "1px solid var(--gm-line)",
              borderRadius: "var(--gm-radius-pill, 999px)",
              background: "var(--gm-surface-soft)",
              color: "var(--gm-ink-soft)",
              cursor: props.canShare ? "pointer" : "not-allowed",
              position: "relative",
            }}
          >
            {props.copied ? <CheckIcon /> : <CopyIcon />}
            {props.copied && (
              <span
                key={props.copiedBurstKey}
                class="gm-copied-burst"
                aria-hidden="true"
              >
                <span></span>
                <span></span>
                <span></span>
                <span></span>
              </span>
            )}
          </button>
          <button
            type="button"
            class="gm-icon-only-btn gm-danger"
            aria-label={`Delete nugget ${note.noteNumber}`}
            title="Delete"
            onClick={props.onAskDelete}
            style={{
              width: "28px",
              height: "28px",
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              border: "1px solid var(--gm-line)",
              borderRadius: "var(--gm-radius-pill, 999px)",
              background: "var(--gm-surface-soft)",
              color: "var(--gm-danger, #C8584A)",
              cursor: "pointer",
            }}
          >
            <TrashIcon />
          </button>
        </div>
      )}
      <div class="gm-note-row-head">
        <PinSvg num={note.noteNumber} />
        <div class="gm-note-body">
          {/* Reserve room on the right so the text never slides under
              the absolute-positioned Copy + Delete corner buttons. */}
          <div
            class="gm-note-text"
            style={
              linkMode === "none" && !props.confirmingDelete
                ? { paddingRight: "76px" }
                : undefined
            }
          >
            {textOf(note)}
          </div>

          {noteLinks.length > 0 && (
            <div class="gm-chips">
              {noteLinks.map((link, i) => (
                <LinkChip key={`${link.url}-${i}`} link={link} />
              ))}
            </div>
          )}

          {noteImages.length > 0 && (
            <div class="gm-thumb-row">
              {noteImages.map((b) => (
                <ImageThumb
                  key={b.imageNodeId}
                  image={{
                    tempId: `existing:${b.imageNodeId}`,
                    status: "ready",
                    imageNodeId: b.imageNodeId,
                    rotation: b.rotation ?? 0,
                    crop: b.crop ?? null,
                  }}
                  imageCache={props.imageCache}
                  onRequestImage={props.onRequestImage}
                  onViewFullSize={props.onViewFullSize}
                />
              ))}
            </div>
          )}

          {note.connectedNoteIds.length > 0 && (
            <div
              class="gm-connected-section"
              style={{ marginTop: "var(--gm-space-3, 10px)" }}
            >
              <div
                class="gm-connected-label"
                style={{
                  fontSize: "11.5px",
                  color: "var(--gm-muted)",
                  fontWeight: 500,
                  marginBottom: "6px",
                  letterSpacing: "0.01em",
                }}
              >
                Connected Nuggets
              </div>
              <div
                class="gm-connected-chips"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px",
                  alignItems: "center",
                }}
              >
                {note.connectedNoteIds.map((connectedId) => (
                  <NuggetChip
                    key={connectedId}
                    noteId={connectedId}
                    target={props.allNotes[connectedId] ?? null}
                    onCurrentPage={props.currentPageNoteIds.has(connectedId)}
                    onJump={() => props.onJumpToNote(connectedId)}
                    onRemove={() => props.onUnlinkNote(connectedId)}
                    showRemove={editConnectionsMode}
                    compact
                  />
                ))}
                {/* When edit mode is on, expose an inline + Add chip that
                    drops into the standard link-mode picker. Keeps the
                    "manage all connections in one place" mental model:
                    × to remove existing, + to add new. */}
                {editConnectionsMode && (
                  <button
                    type="button"
                    class="gm-add-connection"
                    onClick={props.onStartLinking}
                    aria-label="Add a connection to another nugget"
                    title="Add a connection…"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "0 12px",
                      height: "30px",
                      lineHeight: 1,
                      boxSizing: "border-box",
                      border: "1px dashed var(--gm-line)",
                      borderRadius: "var(--gm-radius-pill, 999px)",
                      background: "var(--gm-surface)",
                      color: "var(--gm-ink-soft)",
                      cursor: "pointer",
                      fontFamily: "inherit",
                      fontSize: "var(--gm-text-sm, 12.5px)",
                      fontWeight: 500,
                    }}
                  >
                    <span aria-hidden="true" style={{ fontSize: "14px", lineHeight: 1 }}>
                      +
                    </span>
                    Add
                  </button>
                )}
                <button
                  type="button"
                  class={`gm-edit-connections-toggle${
                    editConnectionsMode ? " gm-edit-on" : ""
                  }`}
                  aria-pressed={editConnectionsMode}
                  aria-label={
                    editConnectionsMode
                      ? "Done editing connections"
                      : "Edit connections"
                  }
                  title={editConnectionsMode ? "Done" : "Edit connections…"}
                  onClick={() => setEditConnectionsMode((m) => !m)}
                  style={
                    editConnectionsMode
                      ? {
                          // Confirmation pill while in edit mode —
                          // height-locked to 30px so it aligns flush
                          // with the chips + Add button next to it.
                          height: "30px",
                          padding: "0 14px",
                          lineHeight: 1,
                          boxSizing: "border-box",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          border: "1px solid var(--gm-lilac-edge, #9D85C7)",
                          borderRadius: "var(--gm-radius-pill, 999px)",
                          background: "var(--gm-lilac, #D9CCF0)",
                          color: "var(--gm-lilac-ink, #361F5C)",
                          cursor: "pointer",
                          fontFamily: "inherit",
                          fontSize: "var(--gm-text-sm, 12.5px)",
                          fontWeight: 600,
                          transition:
                            "background 150ms ease, color 150ms ease, border-color 150ms ease",
                        }
                      : {
                          width: "30px",
                          height: "30px",
                          padding: 0,
                          boxSizing: "border-box",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          border: "1px solid var(--gm-line)",
                          borderRadius: "var(--gm-radius-pill, 999px)",
                          background: "var(--gm-surface-soft)",
                          color: "var(--gm-ink-soft)",
                          cursor: "pointer",
                          transition:
                            "background 150ms ease, color 150ms ease, border-color 150ms ease",
                        }
                  }
                >
                  {editConnectionsMode ? "Done" : <PencilIcon />}
                </button>
              </div>
            </div>
          )}

          <div class="gm-meta">
            <span class="gm-meta-author">
              <AuthorAvatar
                name={note.author.name}
                photoUrl={note.author.photoUrl}
                tag={tag}
              />
              {note.author.name}
            </span>
            <span class="gm-meta-dot" aria-hidden="true"></span>
            <span>{formatRelative(note.updatedAt)}</span>
            <span class="gm-meta-dot" aria-hidden="true"></span>
            <span>
              {note.attachedNodeIds.length}{" "}
              {note.attachedNodeIds.length === 1 ? "element" : "elements"}
            </span>
            {isOrphan && (
              <Fragment>
                <span class="gm-meta-dot" aria-hidden="true"></span>
                <span
                  class="gm-orphan-badge"
                  title="Every element this nugget was attached to has been deleted from the file."
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: "1px 8px",
                    background: "var(--gm-danger-soft, #FBE4E0)",
                    color: "var(--gm-danger, #C8584A)",
                    borderRadius: "var(--gm-radius-pill, 999px)",
                    fontSize: "10.5px",
                    fontWeight: 600,
                    letterSpacing: "0.02em",
                    textTransform: "uppercase",
                  }}
                >
                  Orphan
                </span>
              </Fragment>
            )}
          </div>

          {props.confirmingDelete ? null : linkMode === "source" ? (
            <div class="gm-confirm-strip" role="status">
              <div>
                <strong>Pick a target to link with nugget {note.noteNumber}.</strong>
                <span class="gm-confirm-soft" style={{ display: "block", marginTop: "2px" }}>
                  Click any nugget below (this page or other pages) or click a pin on canvas.
                </span>
              </div>
              <span class="gm-confirm-spacer"></span>
              <button type="button" class="gm-action-btn" onClick={props.onCancelLinking}>
                Cancel
              </button>
            </div>
          ) : linkMode === "candidate" ? (
            // If the source nugget is already connected to this one,
            // "Link here" would be a no-op. Surface the existing
            // connection instead and offer a destructive Unlink so the
            // user can manage the relationship from either side.
            note.connectedNoteIds.includes(
              props.linkingFromNoteId as NoteId,
            ) ? (
              <div
                class="gm-actions"
                style={{
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "4px 10px",
                    borderRadius: "var(--gm-radius-pill, 999px)",
                    background: "var(--gm-lilac, #D9CCF0)",
                    color: "var(--gm-lilac-ink, #361F5C)",
                    fontSize: "12px",
                    fontWeight: 500,
                  }}
                  title={`Already linked to nugget ${
                    props.allNotes[props.linkingFromNoteId as NoteId]
                      ?.noteNumber ?? "?"
                  }`}
                >
                  <span aria-hidden="true">✓</span>
                  Already linked to nugget{" "}
                  {props.allNotes[props.linkingFromNoteId as NoteId]
                    ?.noteNumber ?? "?"}
                </span>
                <button
                  type="button"
                  class="gm-filled-btn gm-filled-danger"
                  onClick={() => {
                    props.onUnlinkNote(props.linkingFromNoteId as NoteId);
                    props.onCancelLinking();
                  }}
                  title="Remove this connection"
                >
                  <TrashIcon />
                  Unlink
                </button>
                <button
                  type="button"
                  class="gm-action-btn"
                  onClick={props.onCancelLinking}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div class="gm-actions">
                <button
                  type="button"
                  class="gm-filled-btn gm-filled-sky"
                  onClick={props.onConfirmLink}
                >
                  Link here
                </button>
                <button
                  type="button"
                  class="gm-action-btn"
                  onClick={props.onCancelLinking}
                >
                  Cancel
                </button>
              </div>
            )
          ) : (
            <div class="gm-actions">
              <button type="button" class="gm-action-btn" onClick={props.onStartEdit}>
                <PencilIcon />
                Edit
              </button>
              {/* Merged Select + manage: one click both selects every
                  attached element on the canvas AND opens the per-row
                  manage list (jump / remove individuals / attach more).
                  Crosshair icon since "Select" is the primary verb;
                  the list reveals itself as a consequence. */}
              <button
                type="button"
                class="gm-action-btn"
                onClick={() => {
                  props.onSelectAttached();
                  props.onStartManage();
                }}
                title={
                  note.attachedNodeIds.length === 1
                    ? "Select on canvas + manage this attachment"
                    : `Select all ${note.attachedNodeIds.length} on canvas + manage attachments`
                }
              >
                <CrosshairIcon />
                Select {note.attachedNodeIds.length}
              </button>
              <button type="button" class="gm-action-btn" onClick={props.onStartLinking}>
                <ConnectIcon />
                Connect
              </button>
              <button type="button" class="gm-action-btn" onClick={props.onStartReply}>
                <ReplyIcon />
                Reply
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Threaded replies — siblings of `.gm-note-row-head`, indented past
          the pin column so they visually nest under the parent. Each
          reply has its own tag-colored left rail. */}
      {props.replies.length > 0 && (
        <div class="gm-replies" style={{ marginLeft: "36px", marginTop: "8px" }}>
          {props.replies.map((reply) => (
            <ReplyRow
              key={reply.id}
              reply={reply}
              tag={tagForNote(reply)}
              editing={props.editingReplyId === reply.id}
              editingText={props.editingReplyText}
              onEditingTextChange={props.onEditReplyTextChange}
              onStartEdit={() => props.onStartEditReply(reply.id)}
              onSaveEdit={() => props.onSaveEditReply(reply.id)}
              onCancelEdit={props.onCancelEditReply}
              confirmingDelete={props.confirmingDeleteReplyId === reply.id}
              onAskDelete={() => props.onAskDeleteReply(reply.id)}
              onCancelDelete={props.onCancelDeleteReply}
              onConfirmDelete={() => props.onConfirmDeleteReply(reply.id)}
              focused={props.focusedReplyId === reply.id}
            />
          ))}
        </div>
      )}

      {/* Inline reply composer — slim text-only field. Appears below
          replies when the user has clicked Reply on this nugget. */}
      {props.isReplying && (
        <div
          class="gm-reply-composer"
          style={{
            marginLeft: "36px",
            marginTop: "8px",
            paddingLeft: "12px",
            borderLeft: `2px dashed var(--gm-${tag}-edge, var(--gm-line))`,
          }}
        >
          <div
            style={{
              fontSize: "11px",
              color: "var(--gm-muted)",
              marginBottom: "6px",
            }}
          >
            Replying to nugget {note.noteNumber}
          </div>
          <textarea
            value={props.replyDraft}
            onInput={(event: Event) => {
              const target = event.currentTarget as HTMLTextAreaElement;
              props.onReplyDraftChange(target.value);
            }}
            placeholder="Type your reply…"
            rows={3}
            style={{
              width: "100%",
              padding: "8px 10px",
              border: "1px solid var(--gm-line)",
              borderRadius: "8px",
              background: "var(--gm-surface)",
              color: "var(--gm-ink)",
              fontFamily: "inherit",
              fontSize: "var(--gm-text-xs)",
              boxSizing: "border-box",
              outline: "none",
              resize: "vertical",
              lineHeight: 1.5,
            }}
          />
          <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
            <button
              type="button"
              class="gm-primary-btn"
              disabled={props.replyDraft.trim().length === 0}
              onClick={props.onSubmitReply}
              style={{ width: "auto", margin: 0, padding: "8px 14px" }}
            >
              <ReplyIcon />
              Send reply
            </button>
            <button
              type="button"
              class="gm-action-btn"
              onClick={props.onCancelReply}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
