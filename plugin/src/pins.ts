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

import { getNote, listNotesForPage } from "./storage";
import type { FigmaNodeId, GoldmineNote, NoteId, PinAnchor } from "./types";

const NAMESPACE = "goldmine";
const VISIBILITY_KEY = "pinsVisible";
const PIN_MARKER_KEY = "isPin";
const PIN_ATTACHED_KEY = "attachedNodeId";
const LEGACY_PIN_FRAME_MARKER_KEY = "isPinFrame";
const CONNECTOR_MARKER_KEY = "isConnector";
const LINK_MARKER_KEY = "isCrossPageLinkMarker";
const LINK_TARGET_KEY = "targetNoteId";

const PIN_SIZE = 24;
const PIN_OFFSET = 8;
const PIN_STACK_GAP = 4;
const PIN_FILL = { r: 1, g: 0.78, b: 0.13 }; // Goldmine yellow
const PIN_STROKE = { r: 0, g: 0, b: 0 };
const PIN_TEXT_COLOR = { r: 0, g: 0, b: 0 };
const CONNECTOR_COLOR = { r: 0.4, g: 0.4, b: 0.4 };
const CONNECTOR_DASH: number[] = [6, 4];
const LINK_MARKER_SIZE = 28;
const LINK_MARKER_BASE_OFFSET = 64; // px above the source pin
const LINK_MARKER_GAP = 36; // vertical gap between stacked exit markers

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

/** Used by main.ts to decide whether a documentchange event is about a
 *  Goldmine canvas node we created (and should therefore be ignored).
 *  Walks up the ancestry so that property changes on, say, a label inside
 *  a pin or arrow inside an exit marker still resolve to "yes, this is
 *  ours". */
export function isPinNode(node: BaseNode | null): boolean {
  let cur: BaseNode | null = node;
  while (cur && cur.type !== "PAGE" && cur.type !== "DOCUMENT") {
    if (isOwnPin(cur)) return true;
    if (isLegacyPinFrame(cur)) return true;
    if (cur.getSharedPluginData(NAMESPACE, CONNECTOR_MARKER_KEY) === "true") return true;
    if (cur.getSharedPluginData(NAMESPACE, LINK_MARKER_KEY) === "true") return true;
    cur = cur.parent;
  }
  return false;
}

// ---------- cleanup ----------

/** Remove every Goldmine canvas overlay on the given page — pins, the
 *  connector lines between linked notes, the "leads out" markers for
 *  cross-page links, and any legacy wrapper frame. */
function clearPins(page: PageNode): void {
  // Iterate a snapshot — `.remove()` mutates page.children.
  for (const child of [...page.children]) {
    if (
      isOwnPin(child) ||
      isLegacyPinFrame(child) ||
      child.getSharedPluginData(NAMESPACE, CONNECTOR_MARKER_KEY) === "true" ||
      child.getSharedPluginData(NAMESPACE, LINK_MARKER_KEY) === "true"
    ) {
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
  noteNumber: number,
  attachedNodeId: FigmaNodeId,
): void {
  const pin = figma.createFrame();
  pin.name = `Goldmine nugget ${noteNumber}`;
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
  label.characters = String(noteNumber);
  // Tighten the font for 3+ digit nugget numbers so they still fit the
  // 24px circle.
  label.fontSize = String(noteNumber).length >= 3 ? 9 : 12;
  label.textAlignHorizontal = "CENTER";
  label.textAlignVertical = "CENTER";
  label.fills = [{ type: "SOLID", color: PIN_TEXT_COLOR }];
  label.resize(PIN_SIZE, PIN_SIZE);
  label.x = 0;
  label.y = 0;
  label.locked = true;
  pin.appendChild(label);
}

/** Stack direction for multiple pins on the same element. Right-anchored
 *  pins stack rightward; left-anchored pins stack leftward so they keep
 *  hugging the element they're attached to. */
function anchorStackDirection(anchor: PinAnchor): 1 | -1 {
  return anchor === "top-right" || anchor === "bottom-right" ? 1 : -1;
}

// ---------- public render ----------

/** Clear and redraw all pins on the given page (default: current page).
 *  Also draws same-page connector lines between linked notes and "leads
 *  out" exit markers for connections that point at a note on another
 *  page. */
export async function renderPins(page: PageNode = figma.currentPage): Promise<void> {
  clearPins(page);

  if (!arePinsVisible()) return;

  const notes = listNotesForPage(page.id);
  if (notes.length === 0) return;

  // Inter Bold for pin count labels, Inter Regular for the ↗ in exit
  // markers. Load both up front.
  await figma.loadFontAsync({ family: "Inter", style: "Bold" });
  await figma.loadFontAsync({ family: "Inter", style: "Regular" });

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

  // We track the center of each note's *primary* pin (the pin sitting next
  // to its first attached element). Connectors and exit markers fan out
  // from this point, regardless of how many elements the note is attached
  // to — fewer lines, less visual clutter.
  const pinCenterByNote = new Map<NoteId, { x: number; y: number }>();

  byElement.forEach((group, nodeId) => {
    const node = figma.getNodeById(nodeId);
    if (!node) return;
    if (node.type === "PAGE" || node.type === "DOCUMENT") return;
    if (!("absoluteBoundingBox" in node)) return;
    const box = getBox(node as SceneNode);
    if (!box) return;

    // One pin per note (each labeled with its nugget number), sorted by
    // nugget number so the layout is stable across re-renders. Pins stack
    // horizontally in the anchor's direction.
    const sorted = [...group].sort((a, b) => a.noteNumber - b.noteNumber);
    const anchor = sorted[0].pinAnchor;
    const base = placePin(box, anchor);
    const direction = anchorStackDirection(anchor);
    const step = PIN_SIZE + PIN_STACK_GAP;

    sorted.forEach((note, index) => {
      const px = base.x + direction * index * step;
      const py = base.y;
      drawPin(page, px, py, note.noteNumber, nodeId);
      // Record this note's *primary* pin (the one on its first attached
      // element) for connector / leads-out rendering.
      if (note.attachedNodeIds[0] === nodeId && !pinCenterByNote.has(note.id)) {
        pinCenterByNote.set(note.id, {
          x: px + PIN_SIZE / 2,
          y: py + PIN_SIZE / 2,
        });
      }
    });
  });

  renderConnectorsAndExitMarkers(page, notes, pinCenterByNote);
}

function renderConnectorsAndExitMarkers(
  page: PageNode,
  notesOnPage: GoldmineNote[],
  pinCenterByNote: Map<NoteId, { x: number; y: number }>,
): void {
  const drawnSamePagePairs = new Set<string>();

  for (const note of notesOnPage) {
    const sourceCenter = pinCenterByNote.get(note.id);
    if (!sourceCenter) continue;

    let stackIndex = 0;

    for (const connectedId of note.connectedNoteIds) {
      const targetCenter = pinCenterByNote.get(connectedId);

      if (targetCenter) {
        // Both pins live on this page → simple dashed line between them.
        const pairKey =
          note.id < connectedId
            ? `${note.id}|${connectedId}`
            : `${connectedId}|${note.id}`;
        if (drawnSamePagePairs.has(pairKey)) continue;
        drawnSamePagePairs.add(pairKey);
        drawConnectorLine(page, sourceCenter, targetCenter);
      } else {
        // Linked note lives elsewhere → draw a leads-out marker above this
        // pin, with a dashed line connecting them.
        const target = getNote(connectedId);
        if (!target) continue;
        drawExitMarker(page, sourceCenter, target, stackIndex);
        stackIndex += 1;
      }
    }
  }
}

function drawConnectorLine(
  page: PageNode,
  from: { x: number; y: number },
  to: { x: number; y: number },
): void {
  const vector = figma.createVector();
  vector.name = "Goldmine connector";
  vector.setSharedPluginData(NAMESPACE, CONNECTOR_MARKER_KEY, "true");
  vector.vectorPaths = [
    {
      windingRule: "EVENODD",
      data: `M ${from.x} ${from.y} L ${to.x} ${to.y}`,
    },
  ];
  vector.strokes = [{ type: "SOLID", color: CONNECTOR_COLOR }];
  vector.strokeWeight = 1.5;
  vector.strokeCap = "ROUND";
  vector.dashPattern = CONNECTOR_DASH;
  vector.locked = true;
  page.appendChild(vector);
}

function drawExitMarker(
  page: PageNode,
  sourceCenter: { x: number; y: number },
  target: GoldmineNote,
  stackIndex: number,
): void {
  // Stack exit markers vertically above the source pin, with a small
  // dashed line connecting each to the pin.
  const centerX = sourceCenter.x;
  const centerY = sourceCenter.y - LINK_MARKER_BASE_OFFSET - stackIndex * LINK_MARKER_GAP;
  const markerX = centerX - LINK_MARKER_SIZE / 2;
  const markerY = centerY - LINK_MARKER_SIZE / 2;

  drawConnectorLine(page, sourceCenter, { x: centerX, y: markerY + LINK_MARKER_SIZE });

  const marker = figma.createFrame();
  marker.name = `Goldmine link → nugget ${target.noteNumber}`;
  marker.setSharedPluginData(NAMESPACE, LINK_MARKER_KEY, "true");
  marker.setSharedPluginData(NAMESPACE, LINK_TARGET_KEY, target.id);
  marker.resize(LINK_MARKER_SIZE, LINK_MARKER_SIZE);
  marker.x = markerX;
  marker.y = markerY;
  marker.cornerRadius = 4;
  marker.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
  marker.strokes = [{ type: "SOLID", color: CONNECTOR_COLOR }];
  marker.strokeWeight = 1;
  marker.clipsContent = false;
  marker.locked = true;
  page.appendChild(marker);

  const arrow = figma.createText();
  arrow.fontName = { family: "Inter", style: "Regular" };
  arrow.characters = "↗";
  arrow.fontSize = 14;
  arrow.textAlignHorizontal = "CENTER";
  arrow.textAlignVertical = "CENTER";
  arrow.fills = [{ type: "SOLID", color: { r: 0.2, g: 0.2, b: 0.2 } }];
  arrow.resize(LINK_MARKER_SIZE, LINK_MARKER_SIZE);
  arrow.x = 0;
  arrow.y = 0;
  arrow.locked = true;
  marker.appendChild(arrow);
}
