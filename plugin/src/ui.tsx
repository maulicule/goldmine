// Plugin UI (Preact, runs in an iframe).
//
// Scope as of this build: text + URL notes attached to one or many Figma
// elements; show/hide canvas pins; edit, delete, and manage attachments
// per note. Image attachments, note-to-note linking, and share URLs come
// next; the data model already supports them.

import {
  Button,
  Container,
  Divider,
  Muted,
  render,
  Text,
  Textbox,
  TextboxMultiline,
  VerticalSpace,
} from "@create-figma-plugin/ui";
import { emit, on } from "@create-figma-plugin/utilities";
import { Fragment, h, JSX } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";

import type {
  AddAttachmentsHandler,
  CreateNoteHandler,
  CurrentUserHandler,
  DeleteNoteHandler,
  ErrorHandler,
  NotesLoadedHandler,
  PinsVisibilityHandler,
  PluginContextHandler,
  RemoveAttachmentHandler,
  SelectionChangedHandler,
  SelectNodeHandler,
  TogglePinsVisibilityHandler,
  UiReadyHandler,
  UpdateNoteHandler,
} from "./events";
import type {
  FigmaNodeId,
  GoldmineNote,
  NoteAuthor,
  NoteContent,
  NoteId,
  SelectionSummary,
  UrlContent,
} from "./types";

function Plugin(): JSX.Element {
  const [notes, setNotes] = useState<GoldmineNote[]>([]);
  const [nodeNames, setNodeNames] = useState<Record<FigmaNodeId, string>>({});
  const [selection, setSelection] = useState<SelectionSummary[]>([]);
  const [, setAuthor] = useState<NoteAuthor | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Compose state for a NEW note.
  const [draftText, setDraftText] = useState<string>("");
  const [draftLinks, setDraftLinks] = useState<UrlContent[]>([]);

  // Compose state for an EXISTING note in edit mode.
  const [editingNoteId, setEditingNoteId] = useState<NoteId | null>(null);
  const [editingText, setEditingText] = useState<string>("");
  const [editingLinks, setEditingLinks] = useState<UrlContent[]>([]);

  const [managingNoteId, setManagingNoteId] = useState<NoteId | null>(null);
  const [pinsVisible, setPinsVisible] = useState<boolean>(true);
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<NoteId | null>(null);

  useEffect(() => {
    const offNotes = on<NotesLoadedHandler>("NOTES_LOADED", ({ notes, nodeNames }) => {
      setNotes(notes);
      setNodeNames(nodeNames);
    });
    const offSel = on<SelectionChangedHandler>("SELECTION_CHANGED", ({ selection }) =>
      setSelection(selection),
    );
    const offUser = on<CurrentUserHandler>("CURRENT_USER", ({ author }) => setAuthor(author));
    const offErr = on<ErrorHandler>("ERROR", ({ message }) => setError(message));
    const offVis = on<PinsVisibilityHandler>("PINS_VISIBILITY", ({ visible }) =>
      setPinsVisible(visible),
    );
    const offCtx = on<PluginContextHandler>("PLUGIN_CONTEXT", ({ fileKey }) =>
      setFileKey(fileKey),
    );
    emit<UiReadyHandler>("UI_READY");
    return () => {
      offNotes();
      offSel();
      offUser();
      offErr();
      offVis();
      offCtx();
    };
  }, []);

  function handleTogglePins(): void {
    const next = !pinsVisible;
    setPinsVisible(next);
    emit<TogglePinsVisibilityHandler>("TOGGLE_PINS_VISIBILITY", { visible: next });
  }

  const canCreate =
    selection.length > 0 && (draftText.trim().length > 0 || draftLinks.length > 0);

  function handleCreate(): void {
    if (!canCreate) return;
    const text = draftText.trim();
    const content: NoteContent[] = [];
    if (text.length > 0) content.push({ type: "text", text });
    content.push(...draftLinks);
    emit<CreateNoteHandler>("CREATE_NOTE", {
      attachedNodeIds: selection.map((s) => s.id),
      content,
    });
    setDraftText("");
    setDraftLinks([]);
  }

  function handleStartEdit(note: GoldmineNote): void {
    setManagingNoteId(null);
    setEditingNoteId(note.id);
    setEditingText(textOf(note));
    setEditingLinks(linksOf(note));
  }

  function handleCancelEdit(): void {
    setEditingNoteId(null);
    setEditingText("");
    setEditingLinks([]);
  }

  function handleSaveEdit(note: GoldmineNote): void {
    const text = editingText.trim();
    if (text.length === 0 && editingLinks.length === 0) return;
    const content: NoteContent[] = [];
    if (text.length > 0) content.push({ type: "text", text });
    content.push(...editingLinks);
    // Preserve non-text, non-url blocks (image, figma-link, note-link).
    content.push(...note.content.filter((c) => c.type !== "text" && c.type !== "url"));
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

  function handleDelete(note: GoldmineNote): void {
    emit<DeleteNoteHandler>("DELETE_NOTE", { id: note.id });
    if (editingNoteId === note.id) handleCancelEdit();
    if (managingNoteId === note.id) setManagingNoteId(null);
  }

  function handleJump(nodeId: FigmaNodeId): void {
    emit<SelectNodeHandler>("SELECT_NODE", { nodeId });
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
    <Container space="medium">
      <VerticalSpace space="medium" />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Text>
          <strong>Goldmine</strong>{" "}
          <Muted>· {notes.length} note{notes.length === 1 ? "" : "s"} on this page</Muted>
        </Text>
        <Button secondary onClick={handleTogglePins}>
          {pinsVisible ? "Hide pins" : "Show pins"}
        </Button>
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
            onTextChange={setDraftText}
            onLinksChange={setDraftLinks}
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
              editing={editingNoteId === n.id}
              editingText={editingText}
              editingLinks={editingLinks}
              onEditingTextChange={setEditingText}
              onEditingLinksChange={setEditingLinks}
              onStartEdit={() => handleStartEdit(n)}
              onSaveEdit={() => handleSaveEdit(n)}
              onCancelEdit={handleCancelEdit}
              managing={managingNoteId === n.id}
              onStartManage={() => handleStartManage(n)}
              onEndManage={handleEndManage}
              onDelete={() => handleDelete(n)}
              onJump={handleJump}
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
            editing={editingNoteId === n.id}
            editingText={editingText}
            editingLinks={editingLinks}
            onEditingTextChange={setEditingText}
            onEditingLinksChange={setEditingLinks}
            onStartEdit={() => handleStartEdit(n)}
            onSaveEdit={() => handleSaveEdit(n)}
            onCancelEdit={handleCancelEdit}
            managing={managingNoteId === n.id}
            onStartManage={() => handleStartManage(n)}
            onEndManage={handleEndManage}
            onDelete={() => handleDelete(n)}
            onJump={handleJump}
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
    </Container>
  );
}

// ---------- NoteRow ----------

interface NoteRowProps {
  note: GoldmineNote;
  nodeNames: Record<FigmaNodeId, string>;
  selection: SelectionSummary[];
  editing: boolean;
  editingText: string;
  editingLinks: UrlContent[];
  onEditingTextChange: (v: string) => void;
  onEditingLinksChange: (v: UrlContent[]) => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  managing: boolean;
  onStartManage: () => void;
  onEndManage: () => void;
  onDelete: () => void;
  onJump: (nodeId: FigmaNodeId) => void;
  onAddAttachments: () => void;
  onRemoveAttachment: (nodeId: FigmaNodeId) => void;
  onCopyShareLink: () => void;
  copied: boolean;
  canShare: boolean;
}

function NoteRow(props: NoteRowProps): JSX.Element {
  const { note, editing, managing } = props;

  const candidatesToAdd = props.selection.filter(
    (s) => !note.attachedNodeIds.includes(s.id),
  );

  const noteLinks = linksOf(note);

  return (
    <Fragment>
      <VerticalSpace space="small" />

      {editing ? (
        <Fragment>
          <NoteComposer
            text={props.editingText}
            links={props.editingLinks}
            onTextChange={props.onEditingTextChange}
            onLinksChange={props.onEditingLinksChange}
            placeholder="Note text…"
          />
          <VerticalSpace space="small" />
          <div style={{ display: "flex", gap: 8 }}>
            <Button
              disabled={props.editingText.trim().length === 0 && props.editingLinks.length === 0}
              onClick={props.onSaveEdit}
            >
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
          <Text>{textOf(note)}</Text>
          {noteLinks.length > 0 && (
            <Fragment>
              <VerticalSpace space="extraSmall" />
              <LinkChipRow links={noteLinks} />
            </Fragment>
          )}
          <VerticalSpace space="extraSmall" />
          <Text>
            <Muted>
              {note.author.name} · {formatRelative(note.updatedAt)} ·{" "}
              {note.attachedNodeIds.length} element
              {note.attachedNodeIds.length === 1 ? "" : "s"}
            </Muted>
          </Text>
          <VerticalSpace space="small" />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button secondary onClick={props.onStartEdit}>
              Edit
            </Button>
            <Button secondary onClick={() => props.onJump(note.attachedNodeIds[0])}>
              Jump
            </Button>
            <Button secondary onClick={props.onStartManage}>
              Attachments
            </Button>
            <Button
              secondary
              disabled={!props.canShare}
              onClick={props.onCopyShareLink}
            >
              {props.copied ? "Copied!" : "Copy link"}
            </Button>
            <Button secondary onClick={props.onDelete}>
              Delete
            </Button>
          </div>
        </Fragment>
      )}

      <VerticalSpace space="small" />
      <Divider />
    </Fragment>
  );
}

// ---------- NoteComposer ----------
//
// Shared composer for both new-note creation and existing-note edit mode.
// Owns its "add link" form state locally; lifts the resulting text + link
// list to its parent.

interface NoteComposerProps {
  text: string;
  links: UrlContent[];
  onTextChange: (text: string) => void;
  onLinksChange: (links: UrlContent[]) => void;
  placeholder?: string;
}

function NoteComposer(props: NoteComposerProps): JSX.Element {
  const [showLinkForm, setShowLinkForm] = useState<boolean>(false);
  const [linkUrl, setLinkUrl] = useState<string>("");
  const [linkLabel, setLinkLabel] = useState<string>("");

  const normalizedUrl = normalizeUrl(linkUrl);

  function resetForm(): void {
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
    resetForm();
  }

  function handleRemoveLink(index: number): void {
    props.onLinksChange(props.links.filter((_, i) => i !== index));
  }

  return (
    <Fragment>
      <TextboxMultiline
        placeholder={props.placeholder ?? "Note text…"}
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
      <VerticalSpace space="extraSmall" />
      {showLinkForm ? (
        <Fragment>
          <Textbox
            placeholder="https://… (Linear, GitHub, Plain, anything)"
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
            <Button secondary onClick={resetForm}>
              Cancel
            </Button>
          </div>
        </Fragment>
      ) : (
        <Button secondary onClick={() => setShowLinkForm(true)}>
          + Add link
        </Button>
      )}
    </Fragment>
  );
}

// ---------- LinkChip ----------

interface LinkChipRowProps {
  links: UrlContent[];
  /** If provided, each chip gets a remove button. */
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

// ---------- helpers ----------

function textOf(note: GoldmineNote): string {
  const block = note.content.find((c) => c.type === "text");
  return block && block.type === "text" ? block.text : "";
}

function linksOf(note: GoldmineNote): UrlContent[] {
  return note.content.filter((c): c is UrlContent => c.type === "url");
}

/** Accept "github.com/foo/bar" as well as full URLs. Returns null if we
 *  can't make a valid URL out of it. */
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
  // Figma deep link format: opens the file with the given node selected.
  // The recipient clicks the "View Goldmine notes" relaunch button in the
  // right-panel inspector to bring up this plugin scoped to that element.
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
