// Canvas pin rendering.
//
// One pin per element on the current page, regardless of how many notes are
// attached to that element. The pin shows a count badge if there are
// multiple notes.
//
// Pins live as DIRECT CHILDREN of the page (not inside a wrapper frame).
// Each pin is marked with `sharedPluginData("goldmine", "isPin", "true")` so
// we can find and clean them up cheaply. We tear down all marked pins and
// redraw on every render pass — pins are cheap to recreate, the markers
// make cleanup unambiguous, and there's no wrapper frame to produce
// "content outside frame bounds" overflow indicators.
//
// Visibility is persisted to figma.root sharedPluginData so the user's
// preference travels with the file (just like the notes themselves).
//
// A legacy cleanup step removes any old `__Goldmine_Pins__` wrapper frames
// from previous versions of this plugin so people upgrading don't have to
// hand-delete leftovers.

import { listNotesForPage } from "./storage";
import type { FigmaNodeId, GoldmineNote, PinAnchor } from "./types";

const NAMESPACE = "goldmine";
const VISIBILITY_KEY = "pinsVisible";
const PIN_MARKER_KEY = "isPin";
const PIN_ATTACHED_KEY = "attachedNodeId";
const LEGACY_PIN_FRAME_MARKER_KEY = "isPinFrame";

const PIN_SIZE = 24;
const PIN_OFFSET = 8;
const PIN_FILL = { r: 1, g: 0.78, b: 0.13 }; // Goldmine yellow
const PIN_STROKE = { r: 0, g: 0, b: 0 };
const PIN_TEXT_COLOR = { r: 0, g: 0, b: 0 };

// ---------- visibility ----------

export function arePinsVisible(): boolean {
  const raw = figma.root.getSharedPluginData(NAMESPACE, VISIBILITY_KEY);
  // Default visible.
  return raw !== "false";
}

export function setPinsVisible(visible: boolean): void {
  figma.root.setSharedPluginData(NAMESPACE, VISIBILITY_KEY, visible ? "true" : "false");
}

// ---------- pin identification ----------

function isOwnPin(node: BaseNode): boolean {
  return node.getSharedPluginData(NAMESPACE, PIN_MARKER_KEY) === "true";
}

function isLegacyPinFrame(node: BaseNode): boolean {
  return node.getSharedPluginData(NAMESPACE, LEGACY_PIN_FRAME_MARKER_KEY) === "true";
}

/** Used by main.ts to decide whether a documentchange event is about a pin
 *  we created (and should therefore be ignored). Walks up the ancestry so
 *  that property changes on the count label inside a pin still resolve to
 *  "yes, this is ours". */
export function isPinNode(node: BaseNode | null): boolean {
  let cur: BaseNode | null = node;
  while (cur && cur.type !== "PAGE" && cur.type !== "DOCUMENT") {
    if (isOwnPin(cur)) return true;
    if (isLegacyPinFrame(cur)) return true;
    cur = cur.parent;
  }
  return false;
}

// ---------- cleanup ----------

/** Remove every pin (and every legacy wrapper frame) on the given page. */
function clearPins(page: PageNode): void {
  // Iterate a snapshot — `.remove()` mutates page.children.
  for (const child of [...page.children]) {
    if (isOwnPin(child) || isLegacyPinFrame(child)) {
      child.remove();
    }
  }
}

// ---------- placement ----------

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function placePin(box: Box, anchor: PinAnchor): { x: number; y: number } {
  switch (anchor) {
    case "top-right":
      return { x: box.x + box.width + PIN_OFFSET, y: box.y - PIN_SIZE - PIN_OFFSET };
    case "top-left":
      return { x: box.x - PIN_SIZE - PIN_OFFSET, y: box.y - PIN_SIZE - PIN_OFFSET };
    case "bottom-right":
      return { x: box.x + box.width + PIN_OFFSET, y: box.y + box.height + PIN_OFFSET };
    case "bottom-left":
      return { x: box.x - PIN_SIZE - PIN_OFFSET, y: box.y + box.height + PIN_OFFSET };
  }
}

function getBox(node: SceneNode): Box | null {
  if ("absoluteBoundingBox" in node && node.absoluteBoundingBox) {
    return node.absoluteBoundingBox;
  }
  return null;
}

// ---------- drawing ----------

function drawPin(
  page: PageNode,
  x: number,
  y: number,
  count: number,
  attachedNodeId: FigmaNodeId,
): void {
  const pin = figma.createFrame();
  pin.name = `Goldmine pin (${count})`;
  // Set the marker BEFORE we touch anything else — by the time the
  // documentchange event for this CREATE fires (next tick), the marker is
  // already in place so isPinNode resolves correctly.
  pin.setSharedPluginData(NAMESPACE, PIN_MARKER_KEY, "true");
  pin.setSharedPluginData(NAMESPACE, PIN_ATTACHED_KEY, attachedNodeId);
  pin.resize(PIN_SIZE, PIN_SIZE);
  pin.x = x;
  pin.y = y;
  pin.cornerRadius = PIN_SIZE / 2;
  pin.fills = [{ type: "SOLID", color: PIN_FILL }];
  pin.strokes = [{ type: "SOLID", color: PIN_STROKE }];
  pin.strokeWeight = 1.5;
  pin.clipsContent = false;
  pin.locked = true;
  page.appendChild(pin);

  const label = figma.createText();
  label.fontName = { family: "Inter", style: "Bold" };
  label.characters = String(count);
  label.fontSize = 12;
  label.textAlignHorizontal = "CENTER";
  label.textAlignVertical = "CENTER";
  label.fills = [{ type: "SOLID", color: PIN_TEXT_COLOR }];
  label.resize(PIN_SIZE, PIN_SIZE);
  label.x = 0;
  label.y = 0;
  label.locked = true;
  pin.appendChild(label);
}

// ---------- public render ----------

/** Clear and redraw all pins on the given page (default: current page). */
export async function renderPins(page: PageNode = figma.currentPage): Promise<void> {
  clearPins(page);

  if (!arePinsVisible()) return;

  const notes = listNotesForPage(page.id);
  if (notes.length === 0) return;

  // Inter Bold is required for the count label.
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });

  // Group notes by attached element. A note attached to N elements
  // contributes to N pins — once for each element.
  const byElement = new Map<FigmaNodeId, GoldmineNote[]>();
  for (const note of notes) {
    for (const nodeId of note.attachedNodeIds) {
      const list = byElement.get(nodeId) ?? [];
      list.push(note);
      byElement.set(nodeId, list);
    }
  }

  byElement.forEach((group, nodeId) => {
    const node = figma.getNodeById(nodeId);
    if (!node) return;
    if (node.type === "PAGE" || node.type === "DOCUMENT") return;
    if (!("absoluteBoundingBox" in node)) return;
    const box = getBox(node as SceneNode);
    if (!box) return;
    const anchor = group[0].pinAnchor;
    const { x, y } = placePin(box, anchor);
    drawPin(page, x, y, group.length, nodeId);
  });
}
