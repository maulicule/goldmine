// A threaded reply nested under a parent NoteRow. Slimmer than the
// regular NoteRow — no pin badge component, no Link / Copy-link / Manage
// actions, just text + author meta + Edit / Delete. Indented to the
// right with a tag-colored left rail so a reply visually belongs to its
// parent.

import { Fragment, h, JSX } from "preact";
import { PencilIcon, TrashIcon } from "./ActionIcons";
import { AuthorAvatar } from "./AuthorAvatar";
import { formatRelative, textOf } from "./helpers";
import type { GoldmineNote, TagName } from "../types";

interface ReplyRowProps {
  reply: GoldmineNote;
  tag: TagName;
  editing: boolean;
  editingText: string;
  onEditingTextChange: (v: string) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  confirmingDelete: boolean;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  focused: boolean;
  /** When the parent is in multi-select mode, replies render read-only
   *  (no actions) and the click bubbles to the parent's selection
   *  handler via the outer `pointer-events: none` wrapper. */
  readOnly?: boolean;
}

export function ReplyRow(props: ReplyRowProps): JSX.Element {
  const { reply, editing, tag, readOnly } = props;
  const text = textOf(reply);

  return (
    <div
      class={`gm-reply-row${props.focused ? " gm-focused" : ""}`}
      data-tag={tag}
      data-note-id={reply.id}
      style={{
        marginTop: "8px",
        paddingLeft: "12px",
        borderLeft: `2px solid var(--gm-${tag}-edge, var(--gm-line))`,
      }}
    >
      {editing && !readOnly ? (
        <Fragment>
          <textarea
            value={props.editingText}
            onInput={(event: Event) => {
              const target = event.currentTarget as HTMLTextAreaElement;
              props.onEditingTextChange(target.value);
            }}
            rows={3}
            placeholder="Reply text…"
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
              disabled={props.editingText.trim().length === 0}
              onClick={props.onSaveEdit}
              style={{ width: "auto", margin: 0, padding: "8px 14px" }}
            >
              Save
            </button>
            <button type="button" class="gm-action-btn" onClick={props.onCancelEdit}>
              Cancel
            </button>
          </div>
        </Fragment>
      ) : (
        <Fragment>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
            <div
              aria-hidden="true"
              style={{
                flexShrink: 0,
                width: "22px",
                height: "22px",
                borderRadius: "50%",
                background: `var(--gm-${tag}-bg, var(--gm-butter-bg))`,
                color: `var(--gm-${tag}-ink, var(--gm-butter-ink))`,
                border: `1px solid var(--gm-${tag}-edge, var(--gm-butter-edge))`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "11px",
                fontWeight: 600,
                lineHeight: 1,
              }}
              title={`Nugget ${reply.noteNumber}`}
            >
              {reply.noteNumber}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div class="gm-note-text">{text || "(no text)"}</div>
              <div class="gm-meta">
                <span class="gm-meta-author">
                  <AuthorAvatar
                    name={reply.author.name}
                    photoUrl={reply.author.photoUrl}
                    tag={tag}
                  />
                  {reply.author.name}
                </span>
                <span class="gm-meta-dot" aria-hidden="true"></span>
                <span>{formatRelative(reply.updatedAt)}</span>
              </div>
            </div>
          </div>

          {!readOnly && props.confirmingDelete ? (
            <div
              class="gm-confirm-strip"
              role="alertdialog"
              style={{ marginTop: "8px" }}
            >
              <strong>Delete reply?</strong>
              <span class="gm-confirm-soft">Can't undo.</span>
              <span class="gm-confirm-spacer"></span>
              <button
                type="button"
                class="gm-filled-btn gm-filled-danger"
                onClick={props.onConfirmDelete}
              >
                Delete
              </button>
              <button
                type="button"
                class="gm-action-btn"
                onClick={props.onCancelDelete}
              >
                Keep
              </button>
            </div>
          ) : !readOnly ? (
            <div class="gm-actions" style={{ marginTop: "8px" }}>
              <button type="button" class="gm-action-btn" onClick={props.onStartEdit}>
                <PencilIcon />
                Edit
              </button>
              <button
                type="button"
                class="gm-action-btn gm-danger"
                onClick={props.onAskDelete}
              >
                <TrashIcon />
                Delete
              </button>
            </div>
          ) : null}
        </Fragment>
      )}
    </div>
  );
}
