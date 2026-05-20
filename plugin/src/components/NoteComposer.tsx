// Composer card. Used both for creating new nuggets and editing existing
// ones — the difference is who owns the state (draft* vs editing*).
// Contains the textarea, optional inline link form, the link/image
// toolbar, and the tag picker.

import { Textbox, TextboxMultiline } from "@create-figma-plugin/ui";
import { Fragment, h, JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { ImageThumb } from "./ImageThumb";
import { LinkChip } from "./LinkChip";
import { TagPicker } from "./TagPicker";
import { normalizeUrl } from "./helpers";
import type { DraftImage, ImageCache } from "./types";
import type { FigmaNodeId, SlotLabels, TagName, UrlContent } from "../types";

export interface NoteComposerProps {
  text: string;
  links: UrlContent[];
  images: DraftImage[];
  imageCache: ImageCache;
  tag: TagName;
  /** File-scoped semantic labels (Idea / Bug / Decision / ...) used in
   *  the picker so the user reads a meaning instead of a color name. */
  slotLabels: SlotLabels;
  onTagChange: (tag: TagName) => void;
  onTextChange: (text: string) => void;
  onLinksChange: (links: UrlContent[]) => void;
  onAddImage: (file: File) => void;
  onRemoveImage: (tempId: string) => void;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  onViewFullSize: (src: string, imageNodeId?: FigmaNodeId) => void;
  onEditImage: (tempId: string) => void;
  placeholder?: string;
}

export function NoteComposer(props: NoteComposerProps): JSX.Element {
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
    target.value = "";
  }
  function handlePaste(event: ClipboardEvent): void {
    const data = event.clipboardData;
    if (!data || !data.items) return;
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) props.onAddImage(file);
      }
    }
  }

  return (
    <div class="gm-composer" onPaste={handlePaste}>
      <TextboxMultiline
        placeholder={props.placeholder ?? "Note text… (paste images with ⌘V)"}
        value={props.text}
        onValueInput={props.onTextChange}
        rows={3}
      />
      {props.links.length > 0 && (
        <div class="gm-chips">
          {props.links.map((link, i) => (
            <LinkChip key={`${link.url}-${i}`} link={link} onRemove={() => handleRemoveLink(i)} />
          ))}
        </div>
      )}
      {props.images.length > 0 && (
        <div class="gm-thumb-row">
          {props.images.map((img) => (
            <ImageThumb
              key={img.tempId}
              image={img}
              imageCache={props.imageCache}
              onRequestImage={props.onRequestImage}
              onViewFullSize={props.onViewFullSize}
              onEdit={() => props.onEditImage(img.tempId)}
              onRemove={() => props.onRemoveImage(img.tempId)}
            />
          ))}
        </div>
      )}
      {showLinkForm ? (
        <div class="gm-link-form">
          <Textbox
            placeholder="https://… (Linear, GitHub, anything)"
            value={linkUrl}
            onValueInput={setLinkUrl}
          />
          <Textbox
            placeholder="Optional label (e.g. ENG-1234)"
            value={linkLabel}
            onValueInput={setLinkLabel}
          />
          <div class="gm-link-form-actions">
            <button
              type="button"
              class="gm-primary-btn"
              style={{ width: "auto", margin: 0, padding: "8px 14px" }}
              disabled={!normalizedUrl}
              aria-disabled={!normalizedUrl}
              onClick={handleAddLink}
            >
              Add link
            </button>
            <button type="button" class="gm-action-btn" onClick={resetLinkForm}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div class="gm-composer-tools">
          <button type="button" class="gm-ghost-pill" onClick={() => setShowLinkForm(true)}>
            <span aria-hidden="true">+</span> Add link
          </button>
          <button type="button" class="gm-ghost-pill" onClick={handleFilePickerClick}>
            <span aria-hidden="true">+</span> Add image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </div>
      )}
      <TagPicker
        selected={props.tag}
        slotLabels={props.slotLabels}
        onChange={props.onTagChange}
      />
    </div>
  );
}
