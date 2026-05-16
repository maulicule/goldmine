// One nugget card. Carries the pin, content (text, chips, image thumbs,
// meta line), and the actions row. Switches between view, editing,
// managing-attachments, and confirming-delete modes via boolean props.
//
// data-tag drives the cursor halo color, the active border, the pin
// color, and the avatar color — all in CSS via attribute selectors.

import { Fragment, h, JSX } from "preact";
import { ImageThumb } from "./ImageThumb";
import { LinkChip } from "./LinkChip";
import { NoteComposer } from "./NoteComposer";
import { PinSvg } from "./PinSvg";
import {
  avatarInitials,
  formatRelative,
  imagesOf,
  linksOf,
  textOf,
} from "./helpers";
import type { DraftImage, ImageCache } from "./types";
import type {
  FigmaNodeId,
  GoldmineNote,
  SelectionSummary,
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
}

export function NoteRow(props: NoteRowProps): JSX.Element {
  const { note, editing, managing, active, tag } = props;

  const candidatesToAdd = props.selection.filter((s) => !note.attachedNodeIds.includes(s.id));
  const noteLinks = linksOf(note);
  const noteImages = imagesOf(note);
  const readyEditingImages = props.editingImages.filter((i) => i.status === "ready");
  const canSave =
    props.editingText.trim().length > 0 ||
    props.editingLinks.length > 0 ||
    readyEditingImages.length > 0;

  const rowClass = `gm-note-row${active ? " gm-active" : ""}`;

  if (editing) {
    return (
      <div class={rowClass} data-tag={tag}>
        <div class="gm-note-row-head">
          <PinSvg num={note.noteNumber} />
          <div class="gm-note-body">
            <NoteComposer
              text={props.editingText}
              links={props.editingLinks}
              images={props.editingImages}
              imageCache={props.imageCache}
              tag={props.editingTag}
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
      <div class={rowClass} data-tag={tag}>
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
    <div class={rowClass} data-tag={tag}>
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

          <div class="gm-meta">
            <span class="gm-meta-author">
              <span class="gm-avatar" data-tag={tag} aria-hidden="true">
                {avatarInitials(note.author.name)}
              </span>
              {note.author.name}
            </span>
            <span class="gm-meta-dot" aria-hidden="true"></span>
            <span>{formatRelative(note.updatedAt)}</span>
            <span class="gm-meta-dot" aria-hidden="true"></span>
            <span>
              {note.attachedNodeIds.length}{" "}
              {note.attachedNodeIds.length === 1 ? "element" : "elements"}
            </span>
          </div>

          {props.confirmingDelete ? (
            <div class="gm-confirm-strip" role="alertdialog">
              <strong>Delete nugget {note.noteNumber}?</strong>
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
          ) : (
            <div class="gm-actions">
              <button type="button" class="gm-action-btn" onClick={props.onStartEdit}>
                Edit
              </button>
              <button type="button" class="gm-action-btn" onClick={props.onSelectAttached}>
                {note.attachedNodeIds.length === 1 ? "Jump" : "Select"}
              </button>
              <button type="button" class="gm-action-btn" onClick={props.onStartManage}>
                {note.attachedNodeIds.length}{" "}
                {note.attachedNodeIds.length === 1 ? "element" : "elements"}
              </button>
              <button
                type="button"
                class={`gm-action-btn${props.copied ? " gm-copied" : ""}`}
                disabled={!props.canShare}
                onClick={props.onCopyShareLink}
              >
                {props.copied ? "✓ Copied" : "Copy link"}
                {props.copied && (
                  <span key={props.copiedBurstKey} class="gm-copied-burst" aria-hidden="true">
                    <span></span>
                    <span></span>
                    <span></span>
                    <span></span>
                  </span>
                )}
              </button>
              <button type="button" class="gm-action-btn gm-danger" onClick={props.onAskDelete}>
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
