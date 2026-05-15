# Goldmine — component anatomy

Visual + behavioral specification for the Goldmine plugin UI. Mirrors the v2.5 mockup at `design/goldmine-mockup-v2.html`. Direction is **Notion-soft playful**: cream surfaces, pastel pin tags, warm shadows, springy motion, and a gold-leaf shimmer that follows the cursor across note cards.

This document covers every component, state, and animation in the plugin window plus the on-canvas pin and the lightbox/editor. Token values live in `plugin/src/design/tokens.ts` (typed) and `plugin/src/design/tokens.css` (CSS variables). All values referenced below come from those two files. Do not hard-code hex values anywhere else in the codebase.

---

## 1. Tokens at a glance

**Files.** `tokens.css` is consumed by everything that renders with CSS. `tokens.ts` is for JSX inline styles and any JS computation (e.g., rendering canvas pins on the main thread, building SVG strings dynamically). The two files declare the same values; tokens.ts is authoritative when they drift.

**Theme switching.** Set `document.documentElement.dataset.theme` to `light` or `dark`. CSS variables cascade automatically. From JSX, call `applyTheme(mode)` from `tokens.ts`. The plugin should subscribe to Figma's color-mode change events and re-apply when the user toggles Figma's theme.

**Tag system.** Five named pastels: `butter`, `peach`, `sage`, `sky`, `lilac`. Each has three shades — `bg` (fill), `edge` (1px stroke), `ink` (text on that fill). Butter is the default tag for new nuggets. Set `data-tag="<name>"` on a `.gm-note-row` element to apply tag styling and update the cursor halo color.

---

## 2. Color

### 2.1 Surfaces

Light mode uses `--gm-bg` (cream `#FBF8F3`) as the plugin background, `--gm-surface` (white) for elevated cards. Dark mode pairs `--gm-bg` (warm dark `#1F1B17`) with `--gm-surface` (`#2A2520`). Both modes share the same warm temperature — no cold neutrals anywhere.

`--gm-surface-soft` is for input fills inside cards (textareas, the composer's inner area). `--gm-bg-deep` is a slightly deeper bg used as the "outside the plugin" mockup framing in design assets; it has no in-product use today.

### 2.2 Ink

Four ink levels per theme. `--gm-ink` for primary text and headings; `--gm-ink-soft` for secondary labels; `--gm-muted` for tertiary metadata (timestamps, counts); `--gm-whisper` for placeholder text and disabled states. Stay within this ladder — do not introduce mid-tones for "slightly darker than soft."

### 2.3 Lines

`--gm-line` for visible 1px borders on cards, inputs, and chips. `--gm-line-soft` for dashed dividers and the rare hairline that should fade rather than partition.

### 2.4 Tags

Each tag's `bg` is a pastel saturated enough to read as a color but soft enough to live on cream. `edge` is a darker version used for the 1px stroke around pin circles and chip borders. `ink` is the AAA-contrast text color that sits on `bg` (all five tags clear 9:1 in light mode after the v2.1 darkening pass).

Tags carry meaning chosen by the user — there is no system meaning baked in. The UI offers them as "color this nugget" without prescribing what each color represents. Suggested labels in the empty state copy: spec, question, decision, idea, blocker. Users tag their own way.

### 2.5 Danger

`--gm-danger` is the destructive accent. `--gm-danger-soft` is its surface (used for the confirm strip background and error banner background). `--gm-danger-edge` is the border. Filled danger buttons (the "Delete" button in confirm strips) use `--gm-danger` as background with `--gm-on-fill` (always white) as text — never `--gm-ink` or `--gm-bg`, both of which fail contrast in one of the two themes.

### 2.6 On-fill text

`--gm-on-fill` is `#FFFFFF` in both themes. Use it as the text color whenever a button has a saturated dark fill (sky-ink, danger, ink). This is the only theme-stable color token.

---

## 3. Typography

**Families.** DM Sans for everything; DM Mono for tabular figures, eyebrow labels, and small caps. Use the variable axis on DM Sans for hover-state weight transitions (medium → bold on interactive elements). Both fonts load from Google Fonts with `font-display: swap`.

**Scale.** Tokens `--gm-text-2xs` through `--gm-text-display` cover everything in the product. No size outside the scale. Defaults below are the dominant usages — exceptions are spelled out per component.

| Token | px  | Used for |
|---|---|---|
| 2xs | 10 | eyebrow on section heads, micro caps |
| xs | 11 | chips, meta lines, ghost-pill buttons |
| sm | 12 | panel sub, secondary button text |
| base | 13 | body text, note text, primary CTA |
| md | 14 | inline pin number, h3 |
| lg | 15 | empty-state title |
| xl | 16 | h2, brand wordmark inline in header |
| 2xl | 18 | onboarding step title |
| 3xl | 24 | section title in design assets |
| display | 44 | hero brand wordmark (used in design docs, not in product UI) |

**Weights.** 400 regular, 500 medium, 600 bold. No 700 or higher — the playful direction never needs that much weight, and DM Sans's character softens at 700 in a way that fights the brand.

**Line height.** 1.55 for body and note text. 1.3 for headings. 1.65 for long-form copy in onboarding bodies.

**Tabular numerals.** Pin numbers use `font-variant-numeric: tabular-nums` so `№ 9` and `№ 142` align across the panel. Don't switch to DM Mono for pin numbers — they're designed in DM Sans 500/600 with tabular figures and the variable-weight hover transition is part of the spec.

---

## 4. Spacing

A 9-step scale, all multiples of 2px. Use `--gm-space-1` through `--gm-space-9`. Components below specify their gaps; never invent values outside this scale.

| Token | px | Common use |
|---|---|---|
| 1 | 4 | extraSmall gap between adjacent meta items |
| 2 | 6 | chip gap, action-button gap |
| 3 | 8 | between sections within a card |
| 4 | 10 | between pin and note body |
| 5 | 12 | composer padding, between rows |
| 6 | 14 | between two note rows |
| 7 | 16 | plugin-body padding, card padding |
| 8 | 20 | between sections |
| 9 | 24 | between major sections |

---

## 5. Radius

Seven steps. Each maps to a specific component class so the same shape is always the same radius.

| Token | px | Used by |
|---|---|---|
| sm | 4 | canvas frame stub illustrations only |
| md | 6 | image inside lightbox |
| lg | 10 | attach-row, image thumb, error banner |
| xl | 12 | composer, inner editing textarea, callouts |
| 2xl | 14 | note row, plugin shell |
| 3xl | 18 | mockup outer frames, lightbox shell |
| pill | 999px | buttons, chips, pins, dot indicators |

---

## 6. Motion

Six named durations and four named easings. Every animation in Goldmine pulls from this catalog — no inline `cubic-bezier(0.123, ...)` magic numbers.

| Duration | ms | Used for |
|---|---|---|
| press | 80 | squash-stretch on primary button press |
| fast | 160 | hover lift on ghost-pill and action buttons |
| base | 200 | default transitions (opacity, color, border-color) |
| slow | 260 | note-row hover, pin peel, springy lifts |
| slower | 400 | confetti scatter, image transitions |
| loop | 2800 | empty-state pin-drop loop, onboarding hero rings |

| Easing | Curve | Used for |
|---|---|---|
| out | `cubic-bezier(0.4, 0, 0.4, 1)` | default ease-out for color/opacity |
| spring | `cubic-bezier(0.34, 1.56, 0.64, 1)` | gentle overshoot for hover lifts and pin peels |
| press | `cubic-bezier(0.5, 0, 0.5, 2)` | squash-stretch on primary button press |
| outBack | `cubic-bezier(0.18, 0.85, 0.32, 1)` | confetti deceleration |

**Reduced motion.** `@media (prefers-reduced-motion: reduce)` overrides all duration tokens to 1ms in `tokens.css`. Looped animations (empty state, ring spin, dot pulse) become static. The shimmer halo still appears on hover but without the noise grain (the transition to opacity is what gets neutralized). Test with macOS `Reduce motion` enabled.

---

## 7. Shimmer cursor halo — the signature interaction

The halo lives on `.gm-note-row::after` and is the most distinctive interaction in the plugin. Hovering a note card reveals a localized warm patch that catches the light, like gold leaf under a passing thumb. The texture is generated procedurally — no image assets, no bundle weight beyond ~250 bytes of inline SVG.

**Anatomy.** Two stacked background layers inside the pseudo-element:

1. *Bottom layer*: a 220×220px tiled SVG with `<feTurbulence baseFrequency="2.4" numOctaves="2" seed="8">`, color-transformed via `<feColorMatrix>` to output warm cream pixels (R=1, G=0.92, B=0.78) with alpha = noise R × 0.35.
2. *Top layer*: a 260px radial-gradient tinted with `var(--gm-cursor-glow)` centered on the cursor position (live `--mx` / `--my` CSS custom properties set via mousemove).

**Compositing.** `background-blend-mode: screen, normal`. Screen blend with warm cream on dark surfaces produces warm gold highlights instead of stark white speckles.

**Masking.** `mask-image: radial-gradient(260px circle at var(--mx) var(--my), black 5%, transparent 55%)`. Same shape as the tint gradient; everything outside fades to nothing.

**Tag-aware tint.** When `data-tag="<name>"` is set on the note row, `--gm-cursor-glow` is overridden to a tinted variant matching the pin color. Light mode uses ~35% alpha across all tags; dark mode uses ~18%.

**Opacity.** Default 0 (invisible). Transitions to 1 on `:hover` over 200ms (`--gm-duration-base`). Reduced-motion preserves the hover affordance but cuts transition duration to 1ms.

**Implementation note.** Set `--mx` and `--my` as inline styles on the note-row from a mousemove listener — do not animate the gradient position, the browser does that natively. See `applyShimmerCursor()` in the upcoming `ui.tsx` refactor.

---

## 8. Plugin shell

The outermost container. 360px wide by default (Figma's `figma.ui.show({ width: 360 })`). 700px wide when the lightbox or image editor is open. Reverts to 360px when those close.

**Anatomy.** A single `<div class="gm-plugin">` element wrapping a header, a scrollable body, and any open modal layer. The shell has `--gm-shadow-lg` (subtle in light mode, deeper in dark), `border-radius: var(--gm-radius-2xl)`, and `border: 1px solid var(--gm-line)`. Background is `var(--gm-bg)`.

Vertical structure: 16px padding all around the body (`--gm-space-7`), with section spacing of `--gm-space-8` between major blocks (header → composer → note list).

**No paper-grain texture on the shell.** Texture lives only in the cursor halo. Static grain made light mode dull and was removed in v2.3.

---

## 9. Header

A single row sitting at the top of the plugin body. Holds the brand wordmark on the left, the pins-visibility toggle on the right.

**Anatomy.** Brand on left: a 12px butter-filled circle (`.gm-brand-bullet`) followed by the wordmark "Goldmine" in DM Sans 500, then a muted `· N nuggets` count. The bullet has a continuous breathing animation — `box-shadow` pulses from 0 → 5px radius and back over 3.6s. Subtle but alive.

Pin toggle on right: a pill button with an eye icon and text "Pins on" / "Pins off". Tap toggles canvas pin visibility globally for this file.

**Variable-weight transition.** The brand wordmark animates `font-variation-settings: 'wght' 500 → 600` on hover over 250ms. The same transition applies to ghost-pills, primary buttons, and action buttons. Variable axis required — DM Sans Variable from Google Fonts.

---

## 10. Composer

The draft note area. Sits below a "What you've picked" panel label that names the selected element. Composer is hidden when nothing is selected (the empty state takes over).

**Anatomy.** A white card with `--gm-radius-xl` corners, `--gm-line` border, `--gm-shadow-sm`. 12px padding. Inside:

1. A `TextboxMultiline` from `@create-figma-plugin/ui` (3 rows, sans 13px, ink color, whisper-color placeholder). Use the library component — typing/paste behavior is mature there.
2. Optional chips row beneath the input (URLs already added, images already uploaded).
3. A divider (1px dashed `--gm-line`) followed by the toolbar.
4. Toolbar: two ghost-pills, "+ Add link" and "+ Add image" (left), no right-side controls today.

Below the composer card, the primary CTA "Drop a nugget" — a full-width pill button, `--gm-ink` background, `--gm-bg` text, font-weight 500. Disabled state: `--gm-surface-soft` background, `--gm-muted` text, no shadow, cursor `not-allowed`.

**States.** Empty (`whisper` placeholder text shown); filled (`ink` text); link-form open (textbox replaced by two fields + Add/Cancel); image uploading (thumb appears with "Uploading..." overlay); error (`--gm-danger-soft` banner appears beneath the composer).

**Hover.** On hover, the composer card border darkens from `--gm-line` to `--gm-butter-edge` over 200ms. Subtle but signals "this is where you act."

---

## 11. Note row — the primary unit

A single nugget rendered as a card. Each row carries the pin, content, metadata, and actions. Rows are stacked vertically with `--gm-space-6` between.

**Anatomy.**

- Card surface: `var(--gm-surface)` background, `--gm-line` border, `--gm-radius-2xl`, `--gm-shadow-sm`, 14px padding, `position: relative; overflow: hidden`.
- Row head: flex with `--gm-space-4` gap between pin and body.
- Pin: 32px inline pin (see §12). Carries `data-tag` (or absorbed from row).
- Body: note text, chips row, image thumbs row, meta line, actions.

**The cursor halo (`::after`) renders inside the card.** Card content sits at `z-index: 1`, the halo at `z-index: 0` so text reads above the shimmer.

**States.**

| State | Affordance |
|---|---|
| default | Card with `--gm-shadow-sm`. Halo invisible. |
| hover | Translate Y by -1px, shadow lifts to `--gm-shadow-md`, halo fades in to opacity 1 over 200ms, pin tilts via 3D perspective. |
| active | (Card is attached to the current selection.) Border becomes `var(--gm-{tag}-edge)`, box-shadow gains a 2px outer ring in `var(--gm-{tag})`. |
| editing | Card replaces its text with an inline `TextboxMultiline`. Footer becomes Save / Cancel. Card retains its tag halo to show which one is being edited. |
| managing | Body replaces meta/actions with the attachments panel (see §17). |
| confirming delete | The danger confirm-strip (see §18) appears below the text, actions hidden. |

**`data-tag` attribute.** Required on every `.gm-note-row`. Drives the pin color, the cursor halo color, and (in active state) the border color. Values: `butter` (default), `peach`, `sage`, `sky`, `lilac`.

---

## 12. Inline pin

The 32px numbered circle inside note rows. Built as inline SVG so the number can animate-draw on first appearance.

**SVG structure.**

```
<svg width="32" height="32" viewBox="0 0 32 32">
  <circle class="gm-pin-halo" cx="16" cy="16" r="14"/>     <!-- 2px white halo -->
  <circle class="gm-pin-circle" cx="16" cy="16" r="14"/>   <!-- pastel fill, 1px edge stroke -->
  <circle class="gm-pin-draw" cx="16" cy="16" r="14"/>     <!-- stroke-dasharray draw-on -->
  <text class="gm-pin-num" x="16" y="16">{number}</text>   <!-- DM Sans 14/500, tabular-nums -->
</svg>
```

**Fills come from the active `data-tag`.** A `.gm-pin-svg.peach` selector swaps the fill, edge, and ink. CSS uses `var(--gm-{tag})` etc., scoped via attribute selectors.

**Draw-on animation.** When the pin first renders, the draw circle has `stroke-dasharray: 88; stroke-dashoffset: 88;` and animates to `stroke-dashoffset: 0` over 700ms. The number fades in after a 350ms delay over 400ms. Both use `--gm-ease-out`. Plays once per session per pin — track in component state, suppress on subsequent renders.

**Hover (tactile peel).** When the parent `.gm-note-row` is hovered, the pin transforms `perspective(400px) rotateX(-8deg) translateY(-3px) scale(1.04)` over 260ms with `--gm-ease-spring`. The number's font-variation-settings shifts from 'wght' 500 to 'wght' 700 in the same transition. Reads as "the sticker is lifting off the page."

---

## 13. Canvas pin

The on-canvas counterpart — a 40px circle rendered next to the attached element in the Figma file. Drawn on the main thread via Figma's plugin API.

**Implementation.** A `figma.createNodeFromSvg(svgString)` call places a Frame node containing the pin on a dedicated "Goldmine Pins" page (or as overlays on the current page, anchored to the attached element). The SVG string is constructed from `tokens.ts` values:

```ts
import { palettes, pin } from './design/tokens';

function buildCanvasPinSvg(num: number, tag: TagName, theme: ThemeMode): string {
  const t = palettes[theme].tags[tag];
  return `<svg ...>
    <circle ... fill="none" stroke="${palettes[theme].surface}" stroke-width="${pin.canvas.haloWidth}"/>
    <circle ... fill="${t.bg}" stroke="${t.edge}"/>
    <text ... font-size="${pin.canvas.numFontSize}" font-weight="${pin.canvas.numWeight}" fill="${t.ink}">${num}</text>
  </svg>`;
}
```

**Dimensions.** 40px diameter, 3px white halo, 16px text at weight 600 (heavier than the inline pin because canvas viewing distance varies). All values from `tokens.ts → pin.canvas`.

**States.**

- *Default.* As described.
- *Hover.* When the user hovers the pin in the UI or its associated element, scale to 1.08, soft outer glow (5px radius shadow in `--gm-{tag}` at 45% opacity).
- *Selected.* Replace the white halo with `--gm-ink` (warm dark ring), 4px stroke. Used when the pin's note is the focused one in the panel.

**Position.** Anchored to the top-right of the attached node's bounding box, offset by (-20px, -20px) from the corner. Follows the element when it moves — listen for `documentchange` and re-render the pin's position. Coordinate space: page-relative.

**Visibility toggle.** Controlled by the header's "Pins on/off" pill. When off, set `visible: false` on the pin frame nodes. When on, restore. The state should persist via `setSharedPluginData(figma.root, 'goldmine', 'pinsVisible', 'true' | 'false')`.

---

## 14. Linked-pair connector

When a nugget links to another (note-to-note linking, on the v1 roadmap), a soft curved hairline runs between the two pins on the canvas.

**SVG.** A single `<path>` between the two pin centers, with a 2px stroke in the source pin's `--gm-{tag}-edge` color. Path geometry uses a quadratic Bezier with the control point ~40px above the midpoint to produce a gentle arc. The two endpoints get small 3px filled circles in the same edge color.

**Animation on creation.** `stroke-dasharray` set to path length, `stroke-dashoffset` animates from full length to 0 over 1200ms with `--gm-ease-out`. Plays once when the link is first created; subsequent renders show the path immediately.

**Hover.** When either linked pin is hovered, the connector's stroke widens from 2px to 3px and the color brightens to the next tag step. 200ms transition.

---

## 15. Buttons

Four variants. Each is a function with clear rules — there are no "use Button in mode='special'" cases.

### 15.1 Primary CTA (`.gm-primary-btn`)

Full-width pill. `--gm-ink` background, `--gm-bg` text, font 13px/500. `position: relative; overflow: visible` so confetti can spawn from within it.

**Squash-stretch press.** On `:active`, transforms to `scale(0.96, 1.02)` for 80ms (`--gm-duration-press`) with `--gm-ease-press`. Released on mouseup. Cheap and effective on the most-clicked button in the product.

**Mini-confetti on click.** A `<span class="gm-cta-burst">` containing 8 child `<span>`s lives inside the button. Each child is a 6px circle in one of the five tag colors. On click, a small JS handler clones the burst and re-inserts it to replay the animation: each child translates `--dx`, `--dy` (assigned in CSS) with staggered delays (0-130ms), scaling from 0.3 to 1, fading 0 → 1 → 0 over 950ms with `--gm-ease-out-back`.

**Disabled state.** `--gm-surface-soft` bg, `--gm-muted` text, no shadow, no squash-stretch, no confetti.

### 15.2 Ghost-pill (`.gm-ghost-pill`)

Used for low-emphasis actions: "Add link", "Add image", "Cancel". Pill-shaped, `--gm-surface-soft` background, `--gm-line` border, `--gm-ink-soft` text. 11.5px font/500.

Hover: translate Y by -1px (160ms, spring), font-variation weight 500 → 600.

### 15.3 Action button (`.gm-action-btn`)

The button you see most. Used in the per-note actions row: Edit, Jump, Attachments, Copy link, Delete. Pill, `--gm-surface` bg in light / `--gm-surface-soft` bg in dark, `--gm-line` border, `--gm-ink-soft` text. 11.5px/500.

**Variants.**

- `.danger` — `--gm-danger` text, `--gm-danger-edge` border. For Delete.
- `.copied` — `--gm-sage` bg, `--gm-sage-ink` text, `--gm-sage-edge` border. Temporary state, 2 seconds after a successful copy.

**Copied confetti.** Similar mechanism to CTA confetti — a `.gm-copied-burst` with four particles fires on the click that triggers the copy. 700ms duration, less spread than CTA confetti.

### 15.4 Filled colored button

Used inside callouts (e.g., "Attach both" in the attachments managing-state callout). Saturated `--gm-{tag}-ink` background, `--gm-on-fill` (always white) text, no border or matching-ink border. Never use `--gm-bg` as text color — it inverts with theme and fails contrast in one of the two modes.

---

## 16. Chips

Small pill labels that appear inside note bodies and the composer.

**URL chip (`.gm-chip`).** `--gm-peach` background by default, `--gm-peach-ink` text, 11px/500. Optional Tabler `ti-external-link` icon prefix. Optional `×` button on the right when shown in the composer for removal.

**Note-link chip (`.gm-chip.note-link`).** Uses `--gm-lilac` palette instead of peach. Used for nugget-to-nugget references (e.g., "Nugget 04" inside Nugget 11).

**Tag chip.** Coming in v2 with the tagging system. Same shape as URL chip but uses the chosen tag's color.

Chips never get borders — the pastel fill is the affordance. They have no hover state in the read-only view; in the composer they show a hover-revealed remove button.

---

## 17. Attachments panel

The body of a note row when the user clicks the "Attachments" action button. Replaces the meta/actions area with a list of attached elements.

**Anatomy.**

- Section label "Attached to" in 11.5px muted text.
- One `.gm-attach-row` per attached element. Each row has a small layer-type icon, the element name, and two action buttons (Jump, Remove).
- Below the list: a callout in `--gm-{tag}` background with `--gm-{tag}-ink` text, showing the count of selectable elements on canvas ready to be attached. Includes an "Attach <N>" filled button.
- A "Done" action button at the bottom to exit managing state.

**Active halo.** Same as the active note row, but `--gm-cursor-glow` and the border use the note's tag color (e.g., sky for a sky-tagged note in managing state).

**Empty selection.** When no canvas elements are selected, the bottom callout shows muted text "Select element(s) on canvas to attach more" with no button.

---

## 18. Confirm strip

Inline destructive confirmation. Replaces the actions row of a note in confirming-delete state. Avoids a modal because modals feel heavy in a 360px panel.

**Anatomy.** A horizontal strip with `--gm-danger-soft` background, `--gm-radius-lg` corners, 12px padding. Contains a bold question (`Delete nugget {N}?` at 12/500), a muted clarifier (`Can't undo.` at 12/400 `--gm-ink-soft`), then two buttons pushed right: a filled "Delete" (`--gm-danger` bg, `--gm-on-fill` text) and an outline "Keep" action-button.

Copy intent: the affirmative button preserves the negative meaning ("Keep", not "Cancel"). Reduces accidental clicks.

---

## 19. Error banner

Inline error display. Appears below the composer when an action fails.

**Anatomy.** `--gm-danger-soft` background, `--gm-danger-edge` border, `--gm-radius-lg` corners, 14px padding. Two parts:

1. An 18px circle bullet in `--gm-danger` with `--gm-on-fill` text "!" — like a small icon, painted in code.
2. Two lines of copy: a bold headline (12.5/500 `--gm-danger`) and a softer explanation (12.5/400 `--gm-ink-soft`).

**Copy rules.** Never say "An error occurred" or "Something went wrong". Always name the specific cause and offer the next move. Example: *"Couldn't upload that image — it's 12.4 MB, Goldmine caps at 10 MB. Try compressing it."*

---

## 20. Empty state

Shown in place of the composer when no element is selected. Sets the warm first-impression.

**Anatomy.**

- A 96px circular illustration container (`.gm-empty-illu`) — radial gradient from `--gm-butter` to `--gm-peach`, 3px white surface border, `--gm-butter-edge` outer ring, `--gm-shadow-md`.
- Inside the container, a 64×64 SVG illustration: a dashed peach-edged rectangle (representing a Figma frame) with a butter pin that bobs in from above on a 2.8s loop.
- Title "Pick something to leave a nugget" in 15/500.
- Body "Select any frame, group, or layer on the canvas." in 13/400 `--gm-ink-soft`.
- A muted CTA hint pill with arrow "↑ select on canvas".

**Loop animation.** The pin element has two animations running in parallel: `empty-pin-bob` translates the pin from -28px to 0 with a small overshoot bounce, then back up after 85% of the loop. The frame has `empty-frame-glow` which pulses its opacity from 0.45 to 0.85 right as the pin lands. Both loops are 2800ms and use `--gm-ease-spring` / `--gm-ease-out` respectively.

**Reduced motion fallback.** Loop animations become static.

---

## 21. Onboarding

A 3-step intro shown on first plugin open. Stored in `figma.clientStorage` so it doesn't re-show; tracked per user per device.

**Each step has the same anatomy.**

- 3 progress dots, the active one pulses (`dot-pulse` animation, 2.4s loop, butter-edge box-shadow ring).
- A 120×120 hero illustration container.
- Title (18/500), body (13/400 `--gm-ink-soft`, max-width 280px), action(s).

**Step 1 — welcome.** Hero is concentric rings (dashed butter-edge, opacity 0.4 / 0.3 / 0.2, each rotating at different speeds via `ring-spin`) with a butter "G" core in the middle. Title: "Hi! Goldmine lives in your file." Single forward action "Show me how →".

**Step 2 — the loop.** Hero is a dashed peach-edged rectangle with a butter pin in the corner. Title: "Pick. Type. Drop." Three-word slogan that mirrors the action. Forward action "Almost done →", back action "← Back".

**Step 3 — tag colors.** Hero is three different-colored pins (sage 1, peach 2, lilac 3) clustered in the container. Title: "Color-code as you go." Closing forward action "Start using Goldmine" (uses the brand name on the most-clicked button of the session).

---

## 22. Lightbox

Fullscreen image viewer triggered by clicking an image thumb. Plugin resizes to 700×600 when open, reverts to 360×620 on close.

**Anatomy.**

- A near-full-bleed fixed overlay at 97% opacity of `var(--gm-ink)` (warm ink, not pure black — keeps the cream-and-honey palette continuous).
- The image sits centered with 32px inset, `--gm-radius-md` corners.
- A floating hint badge in the top-left (`--gm-bg` bg, `--gm-ink` text, pill, 12/500): "Click image to zoom in" / "Click image to fit".
- A 36px circular close button in the top-right (`--gm-bg` bg, `--gm-ink` text, pill, font 18/500). Click or `Escape` closes.

**Zoom interaction.** Clicking the image toggles between fit (max-width/height bounded by viewport) and actual size (1:1 pixels, viewport scrolls). The hint badge updates to match.

---

## 23. Image editor

Crop + rotate, triggered by clicking an image thumb in the composer. Same 700×600 plugin size as the lightbox.

**Anatomy.**

- Header toolbar: dark `rgba(255,255,255,0.04)` strip on the same warm-ink background. Contains rotate-left, rotate-right, reset-crop buttons (editor-btn style), a muted status line in `DM Mono` 12px ("rotation 0° · crop 230 × 160"), and on the right: Cancel + a butter-filled primary "Looks good" button.
- Main stage: the image centered with a draggable crop overlay. Crop overlay has 4 corner handles (butter-filled circles with white border) and a dashed white border with a 9999px outer box-shadow to create the "darken everything outside" effect.

**Editor button styling.** `rgba(255,255,255,0.08)` background, `rgba(255,255,255,0.16)` border, `--gm-bg` (which in this dark context is cream-on-warm-ink) text, pill, 12/500. Hover translates -1px. Primary variant: `--gm-butter` bg, `--gm-butter-ink` text, `--gm-butter-edge` border.

**Output.** Non-destructive — the editor stores `rotation` (0/90/180/270) and an optional `crop` rect alongside the image node ID. Rendering applies them via canvas transforms in the UI. The original image bytes are never modified.

---

## 24. Accessibility — implemented and to-verify

**Implemented.**

- All pin numbers clear WCAG AAA contrast (~9:1 in light mode, 7-10:1 in dark).
- Filled colored buttons use `--gm-on-fill` (white) for stable text contrast across themes.
- The reduced-motion media query strips animation durations and disables looping animations.
- The lightbox responds to `Escape` to close, the image-editor likewise.

**To-verify before ship.**

- Tab order through the composer → primary CTA → first note row → subsequent rows.
- Focus ring on every interactive element. Use `outline: 2px solid var(--gm-{tag}-edge); outline-offset: 2px;` for buttons. Pins should be focusable when they represent navigable links (note-to-note linking) — use a 3px butter-edge halo as the focus ring on the SVG circle.
- Screen reader announcement: each note row should be a `<article>` with `aria-labelledby` pointing to its nugget number. Pins are decorative inside the row (`aria-hidden`).
- Color-only conveyance: tag colors carry meaning, so tag labels (text or icons) should accompany the color in screen-reader contexts. Reserved follow-up.
- Test in Figma's high-contrast mode if/when it ships — currently Figma has no high-contrast theme, but if user-installed extensions force one, the design should still hold.

---

## File index

- `plugin/src/design/tokens.ts` — typed tokens for JSX and JS.
- `plugin/src/design/tokens.css` — CSS variables and `@media (prefers-reduced-motion)`.
- `design/goldmine-mockup-v2.html` — the v2.5 visual mockup, ground truth for any spec disagreement.
- `design/goldmine-typography-options.html` — the typography exploration that selected DM Sans + DM Mono.

When a value in this doc conflicts with `tokens.ts`, treat `tokens.ts` as authoritative. When `tokens.ts` conflicts with the v2.5 mockup, treat the mockup as authoritative and file a token-update PR.
