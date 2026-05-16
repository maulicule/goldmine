# Testing Goldmine v2 in Figma desktop

This walks through every new feature added during the v2 redesign so you can verify it on your Mac. Total time: ~15 minutes for a full walk-through, ~5 minutes for the highlights.

## Setup

From the project root:

```sh
pnpm install
pnpm --filter @goldmine/plugin watch
```

Then in Figma desktop:

1. Open any Figma file (or create a new one).
2. **Plugins → Development → Import plugin from manifest…**
3. Pick `plugin/manifest.json`.
4. **Plugins → Development → Goldmine** — opens the plugin window.

Saving anything in `plugin/src/` triggers a rebuild; close and reopen the plugin window in Figma to pick up changes.

If you're upgrading from a prior install, clear the persisted onboarding flag once so you can see the 3-step intro:

In Figma's console (right-click the plugin window → Inspect → Console), run:

```js
parent.postMessage({ pluginMessage: { name: "SET_ONBOARDING_DISMISSED", data: { dismissed: false } } }, "*");
```

Then close and reopen the plugin.

## Walk-through

### 1. Onboarding (first-time users only)

On first open you should see three steps in sequence:

- **Step 1** — concentric butter rings with a "G" core. Title: *"Hi! Goldmine lives in your file."* Single forward action.
- **Step 2** — a dashed peach-edged frame with a butter pin in the corner. Title: *"Pick. Type. Drop."* Back + forward actions.
- **Step 3** — three pastel pins (sage, peach, lilac) in a cluster. Title: *"Color-code as you go."* Closes onboarding.

Verify:

- Progress dots at the top — the active dot pulses softly with a butter-edged ring.
- Hero animations: rings spin (step 1), the core breathes, dot pulses are visible.
- Clicking "Start using Goldmine" writes `goldmine:onboardingDismissed = true` to `figma.clientStorage`, so reopening goes straight to the main panel.

### 2. Empty state (no element selected)

With nothing selected, the main panel shows:

- A 96px circle illustration with a dashed peach-edged frame and a butter pin that bobs in from above on a 2.8s loop.
- Title: *"Pick something to leave a nugget"*.
- A muted dashed-pill CTA: *"↑ select on canvas to begin"*.

Verify the pin-bob animation: the pin drops in, settles with a small bounce, holds, then drops out and the loop repeats.

### 3. Composer (one element selected)

Click any frame, group, or layer on the canvas. The empty state collapses and the composer appears:

- *"What you've picked"* label with the element name and type.
- A textbox with `paste images with ⌘V` placeholder.
- A `+ Add link` / `+ Add image` toolbar.
- A **Color** row with five pastel buttons (butter is selected by default).
- A full-width *"Drop a nugget"* primary button (disabled until you type something).

Verify:

- **Tag picker.** Click each of the 5 color buttons — the selected one gets a dark ring and scales up.
- **Squash-stretch on primary CTA.** Hold-and-release the primary button — it briefly squashes vertically (80ms).
- **CTA confetti.** Type something, click *"Drop a nugget"*. 8 pastel particles scatter from the button center over ~950ms in mixed colors.
- The nugget appears in the list below.

### 4. Note row (the bread-and-butter)

After creating a nugget, the row renders below the composer.

Verify:

- **Pin draw-on animation.** When a new pin renders, the ring strokes in (700ms) and the number fades (400ms after a 350ms delay). Plays once.
- **Tag color.** The pin color matches the tag you picked. If you picked peach, the pin is peach.
- **Cursor halo (the signature interaction).** Hover the card and move your mouse. A warm gold-leaf shimmer follows the cursor — a tinted radial gradient with a fine noise texture inside the halo shape. The tint color matches the tag (butter halo on butter notes, peach on peach, etc.). The effect is most visible in dark mode.
- **Tactile pin peel.** Hover the card and the pin tilts back with a 3D perspective transform, the numeral's variable-font weight bumps from 500 to 700. Springy, subtle, deliberate.
- **Avatar tint.** The author avatar uses the tag color.

### 5. Edit a nugget

Click **Edit** on a nugget. The card replaces its body with a composer.

Verify:

- The composer pre-populates with the existing text, links, images, and tag.
- Changing the tag and clicking **Save changes** updates the pin color (both in the panel and on the canvas) immediately.
- The active note halo (border + outer ring) recolors to match the tag when the note is part of the current selection.

### 6. Canvas pin

Each note shows a numbered pin on the canvas at the top-right of its attached element.

Verify:

- **Size and color.** 40px circle in the tag color, with a 3px white halo (a drop-shadow), and a 1px tag-edge stroke.
- **Number.** Inter Medium 16px in the tag-ink color.
- **Soft drop shadow.** A subtle warm shadow lifts the pin off the canvas (2px offset, 4px blur, 18% opacity warm brown).
- **Updates on edit.** Edit a note and change its tag — the canvas pin re-renders in the new color on save.
- **Visibility toggle.** Click *"Pins on"* in the header. All canvas pins disappear. Click again to bring them back. The label flips to *"Pins off"* with a crossed-out eye icon.

### 7. Note-to-note connector (only if you have linked notes)

If you've used the `connectNotes` API (no UI for this yet — only via console), the linked notes show a curved hairline between their pins on the canvas, in the source pin's tag-edge color.

For a non-developer test: skip this section. Connector creation needs the upcoming connector-picker UI.

### 8. Attachments management

Click **Attachments** on a nugget. The body shows:

- *"Attached to"* list with one row per attached element. Each has *Jump* and *Remove* actions.
- A *"N more selected on canvas"* sky-tinted callout when you have new elements selected — click *"Attach all"* to add them. The "Attach all" button is now legible in dark mode (white text on dark sky-ink).
- *Done* exits managing mode.

Verify:

- Removing the last attachment shows an inline error ("Can't remove the last attachment. Delete the nugget instead.").
- Clicking *Jump* on a row selects + zooms to that element on the canvas.

### 9. Confirm delete

Click **Delete** on a nugget. An inline danger strip appears:

- Bold "Delete nugget N?" prompt.
- Muted "Can't undo." clarifier.
- **Delete** filled-danger button (white text on red, legible in both themes).
- **Keep** outline button (note: not "Cancel" — the affirmative button preserves the negative meaning).

### 10. Copy share link + confetti

Click **Copy link** on a nugget (only enabled when the file has been saved at least once, so Figma assigns it a file key).

Verify:

- The button label changes to *"✓ Copied"* and the button background turns sage green.
- 4 pastel particles scatter from the button (smaller burst than the CTA).
- After 2 seconds, the button reverts.
- Pasting the URL into a browser opens the Figma file at the attached element.

### 11. Image upload + lightbox + editor

Click **+ Add image** in the composer (or paste an image with ⌘V into the textbox).

Verify upload:

- The thumb appears immediately with "Uploading…" overlay.
- After upload completes, the thumb shows the image.

Click the uploaded thumb to open the editor:

- Full-screen image editor with toolbar (Rotate left / Rotate right / Reset crop / status / Cancel / Looks good).
- The primary "Looks good" button is butter-yellow with dark ink text.
- Rotate buttons rotate the image preview 90°. Status updates with the rotation value.
- Drag on the image to set a crop rectangle. The masked area dims to 50%.
- "Looks good" saves the rotation+crop as non-destructive metadata.

Save the note, then click the thumb in the saved nugget to open the lightbox:

- Full-screen viewer over warm ink (not pure black).
- A floating badge says "Click image to zoom in" / "Click image to fit".
- Close with × or Escape.

### 12. Theme switching

Toggle Figma's color mode (Settings → Color → Light/Dark, or via OS-level if Figma respects that).

Verify:

- The plugin window's surfaces, ink, and tag pastels all swap to the dark palette.
- The cursor halo glow is dimmer in dark mode (~18% alpha) than in light (~35%) so it doesn't overpower the surface.
- The shimmer reads as warm gold flecks against the dark surface, not stark white speckles.
- Canvas pins keep their light-mode pastel palette regardless of UI theme — that's intentional, the white halo provides separation against any canvas background.

### 13. Reduced motion

Enable macOS *Reduce motion* (System Settings → Accessibility → Display → Reduce motion).

Verify:

- All animation durations drop to ~1ms.
- The cursor halo still appears on hover (no fade transition).
- The pin draw-on animation jumps to its final state instantly.
- The brand bullet stops breathing; progress dots stop pulsing; rings stop spinning.
- The 3-step onboarding still works, but transitions feel instant.

## Things that still need work (known limitations)

- **Connector creation UI.** No way to create a note→note link from the panel yet; only via API. Roadmap.
- **Pin anchor picker.** All pins anchor top-right by default. The data model supports four corners; the UI doesn't expose a picker.
- **Tag-by-meaning labels.** Tags are color-only. Users decide what each color means (spec/question/decision). Future enhancement: optional label per tag.
- **Tag migration for legacy notes.** Old notes created before this version don't have a stored tag; they render butter as a fallback. They get a real tag the first time you edit them.

## Reporting issues

If something doesn't render the way the v2.5 mockup shows, file it as a bug with:
- A screenshot of the issue.
- The plugin state (which screen, what's selected on canvas).
- Light vs dark mode.
- macOS reduced-motion state.

Reference the v2.5 mockup at `design/goldmine-mockup-v2.html` to compare visuals.
