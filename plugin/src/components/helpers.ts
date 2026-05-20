// Pure helpers shared across UI components.

import type { DraftImage, ImageCache } from "./types";
import type {
  FigmaNodeId,
  GoldmineNote,
  ImageContent,
  TagName,
  UrlContent,
} from "../types";

/** The five tags users can assign to a nugget. Order is canonical —
 *  the tag picker UI renders in this order. */
export const TAG_LIST: TagName[] = ["butter", "peach", "sage", "sky", "lilac"];

/** Resolves a note's display tag. Legacy notes without a stored tag
 *  fall back to butter (the default). */
export function tagForNote(note: GoldmineNote): TagName {
  return note.tag ?? "butter";
}

export function tagDisplayName(tag: TagName): string {
  switch (tag) {
    case "butter":
      return "Butter";
    case "peach":
      return "Peach";
    case "sage":
      return "Sage";
    case "sky":
      return "Sky";
    case "lilac":
      return "Lilac";
  }
}

export function textOf(note: GoldmineNote): string {
  const block = note.content.find((c) => c.type === "text");
  return block && block.type === "text" ? block.text : "";
}

export function linksOf(note: GoldmineNote): UrlContent[] {
  return note.content.filter((c): c is UrlContent => c.type === "url");
}

export function imagesOf(note: GoldmineNote): ImageContent[] {
  return note.content.filter((c): c is ImageContent => c.type === "image");
}

/** True iff two link arrays match element-by-element. Order matters —
 *  reordering counts as a change for the Save-Changes affordance. */
export function linksEqual(a: UrlContent[], b: UrlContent[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].url !== b[i].url) return false;
    if ((a[i].label ?? "") !== (b[i].label ?? "")) return false;
  }
  return true;
}

/** Compare a saved ImageContent array against the composer-side DraftImage
 *  list (only ready images are saved-equivalent). Matches by imageNodeId,
 *  rotation, and crop rect. */
export function imagesEqual(original: ImageContent[], draft: DraftImage[]): boolean {
  if (original.length !== draft.length) return false;
  for (let i = 0; i < original.length; i++) {
    const o = original[i];
    const d = draft[i];
    if (o.imageNodeId !== d.imageNodeId) return false;
    if ((o.rotation ?? 0) !== d.rotation) return false;
    if (!cropEqual(o.crop ?? null, d.crop)) return false;
  }
  return true;
}

function cropEqual(
  a: ImageContent["crop"] | null,
  b: ImageContent["crop"] | null,
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

export function previewSrc(image: DraftImage, imageCache: ImageCache): string | null {
  if (image.blobUrl) return image.blobUrl;
  if (image.imageNodeId) {
    const cached = imageCache[image.imageNodeId];
    if (typeof cached === "string" && cached !== "loading" && cached !== "failed") {
      return cached;
    }
  }
  return null;
}

export function applyToImage(
  setter: (updater: (prev: DraftImage[]) => DraftImage[]) => void,
  tempId: string,
  patch: (img: DraftImage) => DraftImage,
): void {
  setter((prev) => prev.map((i) => (i.tempId === tempId ? patch(i) : i)));
}

export function generateTempId(): string {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeUrl(input: string): string | null {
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

export function urlHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function buildShareUrl(fileKey: string, nodeId: FigmaNodeId): string {
  return `https://www.figma.com/file/${encodeURIComponent(fileKey)}?node-id=${encodeURIComponent(nodeId)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy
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

export function formatRelative(ts: number): string {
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

export function avatarInitials(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "?";
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0]!.charAt(0).toUpperCase();
  return (parts[0]!.charAt(0) + parts[parts.length - 1]!.charAt(0)).toUpperCase();
}
