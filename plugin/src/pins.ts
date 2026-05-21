// Canvas pin rendering.
//
// One pin per element on the current page. Each pin is a 40px circle in
// the note's tag color, surrounded by a 3px white halo (rendered as a
// drop-shadow with spread, so it's a single frame instead of two stacked
// ones). The numeral inside uses the tag's ink color in Inter Medium.
//
// Visual identity matches the plugin UI: the same five pastel tags
// (butter, peach, sage, sky, lilac) render in both places. Pin color is
// derived from the note's number until the data model gains a real `tag`
// field (see TAG_CYCLE below — placeholder, replaced once notes carry
// their own tag).
//
// Pins live as DIRECT CHILDREN of the page (not inside a wrapper frame).
// Each pin is marked with `sharedPluginData("goldmine", "isPin", "true")`
// so we can find and clean them up cheaply. We tear down all marked pins
// and redraw on every render pass — pins are cheap to recreate, the
// markers make cleanup unambiguous, and there's no wrapper frame to
// produce "content outside frame bounds" overflow indicators.
//
// Visibility is persisted to figma.root sharedPluginData so the user's
// preference travels with the file (just like the notes themselves).
//
// A legacy cleanup step removes any old `__Goldmine_Pins__` wrapper
// frames from previous versions of this plugin so people upgrading
// don't have to hand-delete leftovers.

import { palettes, type TagName } from "./design/tokens";
import { getNote, listNotesForPage } from "./storage";
import type { FigmaNodeId, GoldmineNote, NoteId, PinAnchor } from "./types";

const NAMESPACE = "goldmine";
const VISIBILITY_KEY = "pinsVisible";
const PIN_MARKER_KEY = "isPin";
const PIN_ATTACHED_KEY = "attachedNodeId";
const PIN_NOTE_KEY = "noteId";
const LEGACY_PIN_FRAME_MARKER_KEY = "isPinFrame";
const CONNECTOR_MARKER_KEY = "isConnector";
const LINK_MARKER_KEY = "isCrossPageLinkMarker";
const LINK_TARGET_KEY = "targetNoteId";

// Pin geometry — matches the design token spec (pin.canvas in tokens.ts).
const PIN_SIZE = 40;
const PIN_OFFSET = 12;
const PIN_STACK_GAP = 6;
const PIN_HALO_SPREAD = 3;
const PIN_STROKE_WEIGHT = 1;
const PIN_FONT_SIZE = 16;
const PIN_FONT_SIZE_LARGE = 13; // For 3+ digit nugget numbers.
const PIN_FONT = { family: "Inter", style: "Medium" } as const;
const PIN_FONT_ARROW = { family: "Inter", style: "Regular" } as const;

// Tag for a note — prefer the note's stored tag; fall back to butter
// for legacy notes that predate the tag field.
function tagForNote(note: GoldmineNote): TagName {
  return note.tag ?? "butter";
}

// Canvas pins use the LIGHT palette regardless of Figma's UI mode —
// canvas backgrounds vary (light grid, dark grid, or any color), so we
// pick the brighter pastels that read against all of them. The white
// halo provides additional separation.
function tagColors(tag: TagName): { fill: RGB; edge: RGB; ink: RGB } {
  const t = palettes.light.tags[tag];
  return { fill: hexToRgb(t.bg), edge: hexToRgb(t.edge), ink: hexToRgb(t.ink) };
}

function hexToRgb(hex: string): RGB {
  const v = hex.replace("#", "");
  return {
    r: parseInt(v.substring(0, 2), 16) / 255,
    g: parseInt(v.substring(2, 4), 16) / 255,
    b: parseInt(v.substring(4, 6), 16) / 255,
  };
}

// Connector defaults — used when no source tag is known (e.g., the
// rare case where a link points at a note we can't resolve).
const CONNECTOR_FALLBACK_COLOR: RGB = { r: 0.55, g: 0.50, b: 0.40 }; // warm muted brown
const LINK_MARKER_SIZE = 28;
const LINK_MARKER_BASE_OFFSET = 64;
const LINK_MARKER_GAP = 36;

// ---------- hover halos (Phase C) ----------

/** Apply a tag-colored glow to every pin whose stamped noteId matches.
 *  Pass `null` to clear all halos. Called from the UI's hover handlers
 *  via the HIGHLIGHT_PIN event. Modifying `effects` triggers documentchange
 *  events on pin frames, but the existing isPinNode-based filter
 *  swallows them — no render churn. */
export function setPinHover(noteId: NoteId | null): void {
  const page = figma.currentPage;
  for (const child of page.children) {
    if (!isOwnPin(child)) continue;
    const childNoteId = child.getSharedPluginData(NAMESPACE, PIN_NOTE_KEY);
    if (!childNoteId) continue;
    applyPinHover(child as FrameNode, childNoteId === noteId);
  }
}

const BASE_PIN_EFFECTS: ReadonlyArray<Effect> = [
  {
    type: "DROP_SHADOW",
    color: { r: 1, g: 1, b: 1, a: 1 },
    offset: { x: 0, y: 0 },
    radius: 0,
    spread: 3,
    visible: true,
    blendMode: "NORMAL",
  },
  {
    type: "DROP_SHADOW",
    color: { r: 0.15, g: 0.12, b: 0.08, a: 0.18 },
    offset: { x: 0, y: 2 },
    radius: 4,
    spread: 0,
    visible: true,
    blendMode: "NORMAL",
  },
];

function applyPinHover(pin: FrameNode, hovered: boolean): void {
  if (!hovered) {
    pin.effects = [...BASE_PIN_EFFECTS];
    return;
  }
  const noteId = pin.getSharedPluginData(NAMESPACE, PIN_NOTE_KEY);
  const note = noteId ? getNote(noteId) : null;
  const tag = note ? tagForNote(note) : "butter";
  const edge = tagColors(tag).edge;
  const glow: DropShadowEffect = {
    type: "DROP_SHADOW",
    color: { r: edge.r, g: edge.g, b: edge.b, a: 0.55 },
    offset: { x: 0, y: 0 },
    radius: 10,
    spread: 6,
    visible: true,
    blendMode: "NORMAL",
  };
  pin.effects = [...BASE_PIN_EFFECTS, glow];
}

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

/** When the given node is a Goldmine pin frame, returns the note id +
 *  attached element id stamped on it. Returns null otherwise. Used by
 *  main.ts to react to canvas pin selection (swap selection to the
 *  underlying element + tell the UI to focus the nugget). */
export interface PinSelectionInfo {
  noteId: NoteId;
  attachedNodeId: FigmaNodeId;
}
export function pinInfoFor(node: BaseNode | null): PinSelectionInfo | null {
  if (!node) return null;
  if (node.getSharedPluginData(NAMESPACE, PIN_MARKER_KEY) !== "true") return null;
  const noteId = node.getSharedPluginData(NAMESPACE, PIN_NOTE_KEY);
  const attachedNodeId = node.getSharedPluginData(NAMESPACE, PIN_ATTACHED_KEY);
  if (!noteId || !attachedNodeId) return null;
  return { noteId, attachedNodeId };
}

/** When the given node is a Goldmine cross-page link marker (the ↗
 *  square stacked above a pin), returns the target note id stamped on
 *  it. Selecting one in canvas should switch Figma to the target's
 *  page + focus the target nugget. The arrow text inside the frame
 *  isn't itself marked, so callers should walk up if needed — but in
 *  practice Figma resolves clicks to the parent locked frame. */
export interface MarkerSelectionInfo {
  targetNoteId: NoteId;
}
export function markerInfoFor(node: BaseNode | null): MarkerSelectionInfo | null {
  // Walk up so a click on the inner arrow text still resolves.
  let cur: BaseNode | null = node;
  while (cur && cur.type !== "PAGE" && cur.type !== "DOCUMENT") {
    if (cur.getSharedPluginData(NAMESPACE, LINK_MARKER_KEY) === "true") {
      const targetNoteId = cur.getSharedPluginData(NAMESPACE, LINK_TARGET_KEY);
      if (targetNoteId) return { targetNoteId };
      return null;
    }
    cur = cur.parent;
  }
  return null;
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
  tag: TagName,
  attachedNodeId: FigmaNodeId,
  noteId: NoteId,
): void {
  const colors = tagColors(tag);

  const pin = figma.createFrame();
  pin.name = `Goldmine nugget ${noteNumber}`;
  // Set the marker BEFORE we touch anything else — by the time the
  // documentchange event for this CREATE fires (next tick), the marker is
  // already in place so isPinNode resolves correctly.
  pin.setSharedPluginData(NAMESPACE, PIN_MARKER_KEY, "true");
  pin.setSharedPluginData(NAMESPACE, PIN_ATTACHED_KEY, attachedNodeId);
  pin.setSharedPluginData(NAMESPACE, PIN_NOTE_KEY, noteId);
  // Relaunch button: when the plugin isn't running, clicking a pin selects
  // it; the user then sees "Open in Goldmine" in the right-panel inspector
  // and one click launches the plugin. main.ts spots the pin in the
  // initial selection and emits FOCUS_NOTE.
  try {
    pin.setRelaunchData({
      open: `Open nugget ${noteNumber} in Goldmine`,
    });
  } catch {
    // Some node types refuse relaunch data; ignore.
  }
  pin.resize(PIN_SIZE, PIN_SIZE);
  pin.x = x;
  pin.y = y;
  pin.cornerRadius = PIN_SIZE / 2;
  pin.fills = [{ type: "SOLID", color: colors.fill }];
  pin.strokes = [{ type: "SOLID", color: colors.edge }];
  pin.strokeWeight = PIN_STROKE_WEIGHT;
  pin.strokeAlign = "INSIDE";
  // White halo. Drop-shadow with spread renders as a solid ring outside
  // the node — same shape as the circle, expanded by N px, in pure white.
  // Cheaper than stacking two frames and easier to tune.
  pin.effects = [
    {
      type: "DROP_SHADOW",
      color: { r: 1, g: 1, b: 1, a: 1 },
      offset: { x: 0, y: 0 },
      radius: 0,
      spread: PIN_HALO_SPREAD,
      visible: true,
      blendMode: "NORMAL",
    },
    // A second very soft shadow gives the pin a tiny "lifted off the
    // canvas" feel. Reads as depth without being noisy.
    {
      type: "DROP_SHADOW",
      color: { r: 0.15, g: 0.12, b: 0.08, a: 0.18 },
      offset: { x: 0, y: 2 },
      radius: 4,
      spread: 0,
      visible: true,
      blendMode: "NORMAL",
    },
  ];
  pin.clipsContent = false;
  // Outer pin frame is UNlocked so a single canvas click selects it
  // (recent Figma builds pass single-clicks through locked layers).
  // The inner label stays locked so the number can't be dragged out
  // of the circle. Accidental drags of the pin itself snap back via
  // the documentchange listener in main.ts, which now re-renders when
  // a pin's geometry changes externally.
  pin.locked = false;
  page.appendChild(pin);

  const label = figma.createText();
  label.fontName = PIN_FONT;
  label.characters = String(noteNumber);
  label.fontSize = String(noteNumber).length >= 3 ? PIN_FONT_SIZE_LARGE : PIN_FONT_SIZE;
  label.textAlignHorizontal = "CENTER";
  label.textAlignVertical = "CENTER";
  label.fills = [{ type: "SOLID", color: colors.ink }];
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

  // Replies (notes with a parentNoteId) inherit their parent's
  // attachments — pinning them again would just stack a redundant
  // pin next to the parent's. We render canvas pins for top-level
  // nuggets only and treat the parent's pin as the thread's pin.
  const notes = listNotesForPage(page.id).filter((n) => !n.parentNoteId);
  if (notes.length === 0) return;

  // Inter Medium for the nugget number, Inter Regular for the ↗ in exit
  // markers. Both are universally available on Figma's canvas.
  await figma.loadFontAsync(PIN_FONT);
  await figma.loadFontAsync(PIN_FONT_ARROW);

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

  // Track the center of each note's *primary* pin (the pin sitting next
  // to its first attached element). Connectors and exit markers fan out
  // from this point, regardless of how many elements the note is
  // attached to — fewer lines, less visual clutter.
  const pinCenterByNote = new Map<NoteId, { x: number; y: number }>();
  // Track ALL pin centers for each note so we can draw dotted same-nugget
  // links between them (one note → N pins → hub-and-spoke dotted lines).
  const allPinCentersByNote = new Map<NoteId, Array<{ x: number; y: number }>>();

  byElement.forEach((group, nodeId) => {
    const node = figma.getNodeById(nodeId);
    if (!node) return;
    if (node.type === "PAGE" || node.type === "DOCUMENT") return;
    if (!("absoluteBoundingBox" in node)) return;
    // listNotesForPage includes a note if *any* of its attachments is
    // on this page, but the cached attachedNodeIds list still carries
    // the cross-page ones. figma.getNodeById is file-scoped, so those
    // cross-page nodes resolve fine here — but drawing a pin for them
    // at their absoluteBoundingBox produces a ghost pin floating in
    // empty canvas (where the other page's element would be if it
    // were overlaid). Skip anything whose parent chain doesn't end on
    // the page we're rendering.
    let parent: BaseNode | null = node;
    while (parent && parent.type !== "PAGE") parent = parent.parent;
    if (!parent || parent.id !== page.id) return;
    const box = getBox(node as SceneNode);
    if (!box) return;

    const sorted = [...group].sort((a, b) => a.noteNumber - b.noteNumber);
    const anchor = sorted[0].pinAnchor;
    const base = placePin(box, anchor);
    const direction = anchorStackDirection(anchor);
    const step = PIN_SIZE + PIN_STACK_GAP;

    sorted.forEach((note, index) => {
      const px = base.x + direction * index * step;
      const py = base.y;
      drawPin(page, px, py, note.noteNumber, tagForNote(note), nodeId, note.id);
      const center = { x: px + PIN_SIZE / 2, y: py + PIN_SIZE / 2 };
      if (note.attachedNodeIds[0] === nodeId && !pinCenterByNote.has(note.id)) {
        pinCenterByNote.set(note.id, center);
      }
      const list = allPinCentersByNote.get(note.id) ?? [];
      list.push(center);
      allPinCentersByNote.set(note.id, list);
    });
  });

  // Same-nugget dotted links go first so the solid inter-nugget connectors
  // paint on top — keeps the "different nuggets connect" reading clear.
  renderSameNuggetLinks(page, notes, allPinCentersByNote);
  renderConnectorsAndExitMarkers(page, notes, pinCenterByNote);
}

/** For each note attached to multiple elements on this page, draw a
 *  dotted line from its primary (first-attachment) pin out to each of
 *  the other pins. Reads as "all of these are the same nugget" without
 *  looking like a different-nugget connection. */
function renderSameNuggetLinks(
  page: PageNode,
  notesOnPage: GoldmineNote[],
  allPinCentersByNote: Map<NoteId, Array<{ x: number; y: number }>>,
): void {
  for (const note of notesOnPage) {
    const centers = allPinCentersByNote.get(note.id);
    if (!centers || centers.length < 2) continue;
    const color = tagColors(tagForNote(note)).edge;
    const hub = centers[0];
    for (let i = 1; i < centers.length; i++) {
      drawDottedLink(page, hub, centers[i], color);
    }
  }
}

/** Straight dotted line in the source nugget's tag color. Round-capped
 *  short dashes with longer gaps render as a clear dot pattern at this
 *  weight without depending on browser dotted-stroke rendering. */
function drawDottedLink(
  page: PageNode,
  from: { x: number; y: number },
  to: { x: number; y: number },
  color: RGB = CONNECTOR_FALLBACK_COLOR,
): void {
  const vector = figma.createVector();
  vector.name = "Goldmine same-nugget link";
  vector.setSharedPluginData(NAMESPACE, CONNECTOR_MARKER_KEY, "true");
  vector.vectorPaths = [
    {
      windingRule: "EVENODD",
      data: `M ${from.x} ${from.y} L ${to.x} ${to.y}`,
    },
  ];
  vector.strokes = [{ type: "SOLID", color }];
  vector.strokeWeight = 2;
  vector.strokeCap = "ROUND";
  vector.dashPattern = [1, 6];
  vector.locked = true;
  page.appendChild(vector);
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

    const sourceTagColor = tagColors(tagForNote(note)).edge;
    let stackIndex = 0;

    for (const connectedId of note.connectedNoteIds) {
      const targetCenter = pinCenterByNote.get(connectedId);

      if (targetCenter) {
        const pairKey =
          note.id < connectedId
            ? `${note.id}|${connectedId}`
            : `${connectedId}|${note.id}`;
        if (drawnSamePagePairs.has(pairKey)) continue;
        drawnSamePagePairs.add(pairKey);
        drawConnectorCurve(page, sourceCenter, targetCenter, sourceTagColor);
      } else {
        const target = getNote(connectedId);
        if (!target) continue;
        drawExitMarker(page, sourceCenter, target, stackIndex, sourceTagColor);
        stackIndex += 1;
      }
    }
  }
}

/** A gentle curved line between two pin centers. Quadratic Bezier with
 *  the control point above the midpoint — produces an upward arc that
 *  reads as a relationship without being aggressive about it. Solid
 *  stroke in the source pin's tag-edge color. */
function drawConnectorCurve(
  page: PageNode,
  from: { x: number; y: number },
  to: { x: number; y: number },
  color: RGB = CONNECTOR_FALLBACK_COLOR,
): void {
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2;
  // Arc magnitude scales with horizontal distance — short links get a
  // small arc, long links get a more visible one.
  const dx = Math.abs(to.x - from.x);
  const arcLift = Math.max(20, Math.min(80, dx * 0.18));
  const ctrlX = midX;
  const ctrlY = midY - arcLift;

  const vector = figma.createVector();
  vector.name = "Goldmine connector";
  vector.setSharedPluginData(NAMESPACE, CONNECTOR_MARKER_KEY, "true");
  vector.vectorPaths = [
    {
      windingRule: "EVENODD",
      data: `M ${from.x} ${from.y} Q ${ctrlX} ${ctrlY} ${to.x} ${to.y}`,
    },
  ];
  vector.strokes = [{ type: "SOLID", color }];
  vector.strokeWeight = 2;
  vector.strokeCap = "ROUND";
  vector.locked = true;
  page.appendChild(vector);
}

function drawExitMarker(
  page: PageNode,
  sourceCenter: { x: number; y: number },
  target: GoldmineNote,
  stackIndex: number,
  color: RGB,
): void {
  const centerX = sourceCenter.x;
  const centerY = sourceCenter.y - LINK_MARKER_BASE_OFFSET - stackIndex * LINK_MARKER_GAP;
  const markerX = centerX - LINK_MARKER_SIZE / 2;
  const markerY = centerY - LINK_MARKER_SIZE / 2;

  drawConnectorCurve(
    page,
    sourceCenter,
    { x: centerX, y: markerY + LINK_MARKER_SIZE },
    color,
  );

  // Exit marker uses the same tag palette as the source pin so the link
  // visually belongs to the source.
  const marker = figma.createFrame();
  marker.name = `Goldmine link → nugget ${target.noteNumber}`;
  marker.setSharedPluginData(NAMESPACE, LINK_MARKER_KEY, "true");
  marker.setSharedPluginData(NAMESPACE, LINK_TARGET_KEY, target.id);
  marker.resize(LINK_MARKER_SIZE, LINK_MARKER_SIZE);
  marker.x = markerX;
  marker.y = markerY;
  marker.cornerRadius = 6;
  marker.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
  marker.strokes = [{ type: "SOLID", color }];
  marker.strokeWeight = 1;
  marker.strokeAlign = "INSIDE";
  marker.effects = [
    {
      type: "DROP_SHADOW",
      color: { r: 0.15, g: 0.12, b: 0.08, a: 0.18 },
      offset: { x: 0, y: 2 },
      radius: 4,
      spread: 0,
      visible: true,
      blendMode: "NORMAL",
    },
  ];
  marker.clipsContent = false;
  // Unlocked so a canvas click selects it — clicking the marker is the
  // whole point of cross-page navigation. The inner arrow text stays
  // locked. Accidental drags snap back via the documentchange listener.
  marker.locked = false;
  page.appendChild(marker);

  const arrow = figma.createText();
  arrow.fontName = PIN_FONT_ARROW;
  arrow.characters = "↗";
  arrow.fontSize = 14;
  arrow.textAlignHorizontal = "CENTER";
  arrow.textAlignVertical = "CENTER";
  arrow.fills = [{ type: "SOLID", color }];
  arrow.resize(LINK_MARKER_SIZE, LINK_MARKER_SIZE);
  arrow.x = 0;
  arrow.y = 0;
  arrow.locked = true;
  marker.appendChild(arrow);
}
