// Goldmine plugin styles — embedded as a template literal so the
// @create-figma-plugin build inlines them into the JS bundle and we
// can inject them at module load. The CSS files (design/tokens.css
// and ui.css) remain the source of truth for editing — this file is
// regenerated from them. If you change the CSS, re-run:
//   cd plugin/src && bash -c 'echo "export const cssText = \`" > styles.ts; cat design/tokens.css >> styles.ts; grep -v "@import" ui.css >> styles.ts; echo "\`;" >> styles.ts'

export const cssText = `
/* Goldmine design tokens — CSS custom properties.
 *
 * Theme is controlled by the [data-theme] attribute on documentElement.
 * Defaults to light. The plugin should listen for Figma's color-mode
 * changes (via the figma.editorType / themeColors API) and toggle:
 *
 *   document.documentElement.dataset.theme = 'light' | 'dark'
 *
 * All other CSS in the plugin should consume these variables.
 * Hard-coded hex values outside this file are an anti-pattern.
 */

:root,
[data-theme="light"] {
  /* Surfaces */
  --gm-bg:           #FBF8F3;
  --gm-bg-deep:      #F4EFE5;
  --gm-surface:      #FFFFFF;
  --gm-surface-soft: #FBF8F3;

  /* Ink (text and structural color) */
  --gm-ink:        #2E2620;
  --gm-ink-soft:   #5F5648;
  --gm-muted:      #9A8E7E;
  --gm-whisper:    #B5A797;

  /* Lines + dividers */
  --gm-line:      #EDE6DB;
  --gm-line-soft: #F4EFE5;

  /* Tag — butter (default) */
  --gm-butter:      #FFE9A3;
  --gm-butter-edge: #E8C76A;
  --gm-butter-ink:  #523708;

  /* Tag — peach */
  --gm-peach:      #FFD6A8;
  --gm-peach-edge: #E0966C;
  --gm-peach-ink:  #522A0C;

  /* Tag — sage */
  --gm-sage:      #C8E2C0;
  --gm-sage-edge: #7FB373;
  --gm-sage-ink:  #1F3D19;

  /* Tag — sky */
  --gm-sky:      #BFD8F0;
  --gm-sky-edge: #6F9CC9;
  --gm-sky-ink:  #143352;

  /* Tag — lilac */
  --gm-lilac:      #D9CCF0;
  --gm-lilac-edge: #9D85C7;
  --gm-lilac-ink:  #361F5C;

  /* Danger */
  --gm-danger:      #C8584A;
  --gm-danger-edge: #F0C3BC;
  --gm-danger-soft: #FBE4E0;

  /* Shadows */
  --gm-shadow-sm: 0 1px 2px rgba(80,60,30,0.04), 0 2px 6px rgba(80,60,30,0.04);
  --gm-shadow-md: 0 1px 2px rgba(80,60,30,0.04), 0 4px 12px rgba(80,60,30,0.05);
  --gm-shadow-lg: 0 4px 8px rgba(80,60,30,0.05), 0 12px 28px rgba(80,60,30,0.08);

  /* Cursor halo (default — overridden per tag below) */
  --gm-cursor-glow: rgba(232,199,106,0.35);
}

[data-theme="dark"] {
  --gm-bg:           #1F1B17;
  --gm-bg-deep:      #161311;
  --gm-surface:      #2A2520;
  --gm-surface-soft: #332D27;

  --gm-ink:        #F2EAD8;
  --gm-ink-soft:   #C9BFA9;
  --gm-muted:      #8A8074;
  --gm-whisper:    #6B6258;

  --gm-line:      #3D362F;
  --gm-line-soft: #2F2A24;

  --gm-butter:      #F0CE6F;
  --gm-butter-edge: #B8932F;
  --gm-butter-ink:  #2A1F08;

  --gm-peach:      #F5B584;
  --gm-peach-edge: #B5754A;
  --gm-peach-ink:  #2A1408;

  --gm-sage:      #A8CD9D;
  --gm-sage-edge: #5E8F52;
  --gm-sage-ink:  #142A0E;

  --gm-sky:      #94B5D9;
  --gm-sky-edge: #4F7BAA;
  --gm-sky-ink:  #0E2944;

  --gm-lilac:      #B89FD9;
  --gm-lilac-edge: #7A5FAE;
  --gm-lilac-ink:  #28184A;

  --gm-danger:      #E08577;
  --gm-danger-edge: #6E2D20;
  --gm-danger-soft: #4A2018;

  --gm-shadow-sm: 0 1px 2px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.3);
  --gm-shadow-md: 0 1px 2px rgba(0,0,0,0.4), 0 6px 18px rgba(0,0,0,0.4);
  --gm-shadow-lg: 0 4px 12px rgba(0,0,0,0.5), 0 16px 36px rgba(0,0,0,0.5);

  --gm-cursor-glow: rgba(240,206,111,0.12);
}

/* Per-tag cursor halo. Set data-tag on the note-row element. */
[data-tag="peach"] { --gm-cursor-glow: rgba(255,214,168,0.35); }
[data-tag="sage"]  { --gm-cursor-glow: rgba(200,226,192,0.35); }
[data-tag="sky"]   { --gm-cursor-glow: rgba(191,216,240,0.35); }
[data-tag="lilac"] { --gm-cursor-glow: rgba(217,204,240,0.35); }

[data-theme="dark"] [data-tag="peach"] { --gm-cursor-glow: rgba(245,181,132,0.12); }
[data-theme="dark"] [data-tag="sage"]  { --gm-cursor-glow: rgba(168,205,157,0.12); }
[data-theme="dark"] [data-tag="sky"]   { --gm-cursor-glow: rgba(148,181,217,0.12); }
[data-theme="dark"] [data-tag="lilac"] { --gm-cursor-glow: rgba(184,159,217,0.12); }

/* Theme-stable tokens (identical across light/dark) */
:root {
  /* Text on dark colored fill — stays white regardless of theme */
  --gm-on-fill: #FFFFFF;

  /* Typography */
  --gm-font-sans: 'DM Sans', system-ui, -apple-system, sans-serif;
  --gm-font-mono: 'DM Mono', ui-monospace, SFMono-Regular, monospace;

  /* Type scale */
  --gm-text-2xs:     10px;   /* eyebrow / micro caps */
  --gm-text-xs:      11px;   /* chip, meta */
  --gm-text-sm:      12px;   /* panel-sub, button */
  --gm-text-base:    13px;   /* body, note text */
  --gm-text-md:      14px;   /* h3, inline pin number */
  --gm-text-lg:      15px;   /* empty title */
  --gm-text-xl:      16px;   /* h2 */
  --gm-text-2xl:     18px;   /* onboarding title */
  --gm-text-3xl:     24px;   /* section title */
  --gm-text-display: 44px;   /* brand wordmark */

  /* Weights */
  --gm-weight-regular: 400;
  --gm-weight-medium:  500;
  --gm-weight-bold:    600;

  /* Spacing */
  --gm-space-1:  4px;
  --gm-space-2:  6px;
  --gm-space-3:  8px;
  --gm-space-4: 10px;
  --gm-space-5: 12px;
  --gm-space-6: 14px;
  --gm-space-7: 16px;
  --gm-space-8: 20px;
  --gm-space-9: 24px;

  /* Radius */
  --gm-radius-sm:   4px;   /* canvas frame stub */
  --gm-radius-md:   6px;   /* image inside lightbox */
  --gm-radius-lg:  10px;   /* attach row, image thumb */
  --gm-radius-xl:  12px;   /* composer, error banner */
  --gm-radius-2xl: 14px;   /* note row, plugin shell */
  --gm-radius-3xl: 18px;   /* mockup outer frame */
  --gm-radius-pill: 999px; /* buttons, chips, pins */

  /* Motion — durations */
  --gm-duration-press:   80ms;
  --gm-duration-fast:   160ms;
  --gm-duration-base:   200ms;
  --gm-duration-slow:   260ms;
  --gm-duration-slower: 400ms;
  --gm-duration-loop:  2800ms;

  /* Motion — easings */
  --gm-ease-out:      cubic-bezier(0.4, 0, 0.4, 1);
  --gm-ease-spring:   cubic-bezier(0.34, 1.56, 0.64, 1);
  --gm-ease-press:    cubic-bezier(0.5, 0, 0.5, 2);
  --gm-ease-out-back: cubic-bezier(0.18, 0.85, 0.32, 1);

  /* Pin dimensions */
  --gm-pin-inline-size: 32px;
  --gm-pin-canvas-size: 40px;
}

/* Custom selection — butter, every theme. */
::selection     { background: #FFE9A3; color: #2E2620; }
::-moz-selection { background: #FFE9A3; color: #2E2620; }

/* Reduced motion — strip animation durations to a near-zero */
@media (prefers-reduced-motion: reduce) {
  :root {
    --gm-duration-press:    1ms;
    --gm-duration-fast:     1ms;
    --gm-duration-base:     1ms;
    --gm-duration-slow:     1ms;
    --gm-duration-slower:   1ms;
    --gm-duration-loop:     1ms;
  }
}

/* ===================================================================
 * Component styles (ui.css)
 * ================================================================ */

/* Goldmine plugin UI — all custom styling.
 *
 * Imports the design tokens, then defines every .gm-* class used by ui.tsx.
 * Pair with @create-figma-plugin/ui imports for inputs (Textbox, TextboxMultiline,
 * file picker only). All other primitives are custom and live here.
 *
 * Theme is controlled by setting data-theme on documentElement.
 * Component variants are driven by data-tag on .gm-note-row.
 */


/* ============================================================
 * Base
 * ============================================================ */

* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--gm-bg);
  color: var(--gm-ink);
  font-family: var(--gm-font-sans);
  font-size: var(--gm-text-base);
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  font-variation-settings: 'wght' var(--gm-weight-regular), 'opsz' 14;
}

/* ============================================================
 * Plugin shell
 * ============================================================ */

.gm-plugin {
  background: var(--gm-bg);
  color: var(--gm-ink);
  padding: var(--gm-space-7);
}

.gm-divider {
  height: 1px;
  background: var(--gm-line);
  border: 0;
  margin: var(--gm-space-7) 0;
}

/* ============================================================
 * Header
 * ============================================================ */

.gm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--gm-space-7);
}

.gm-brand {
  font-size: var(--gm-text-xl);
  font-weight: var(--gm-weight-medium);
  color: var(--gm-ink);
  display: flex;
  align-items: center;
  gap: var(--gm-space-3);
  font-variation-settings: 'wght' 500;
  transition: font-variation-settings var(--gm-duration-base) var(--gm-ease-out);
}
.gm-brand:hover { font-variation-settings: 'wght' 600; }

.gm-brand-bullet {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--gm-butter);
  border: 2px solid var(--gm-surface);
  box-shadow: 0 0 0 1px var(--gm-butter-edge);
  animation: gm-bullet-breathe 3.6s ease-in-out infinite;
}

.gm-count {
  color: var(--gm-muted);
  font-weight: var(--gm-weight-regular);
  font-size: var(--gm-text-base);
}

/* ============================================================
 * Panel labels
 * ============================================================ */

.gm-panel-label {
  font-size: var(--gm-text-base);
  font-weight: var(--gm-weight-medium);
  color: var(--gm-ink);
  margin: var(--gm-space-6) 0 2px;
}
.gm-panel-sub {
  font-size: var(--gm-text-sm);
  color: var(--gm-muted);
  margin-bottom: var(--gm-space-4);
}

/* ============================================================
 * Composer
 * ============================================================ */

.gm-composer {
  background: var(--gm-surface);
  border: 1px solid var(--gm-line);
  border-radius: var(--gm-radius-xl);
  padding: var(--gm-space-5);
  box-shadow: var(--gm-shadow-sm);
  transition: border-color var(--gm-duration-base);
}
.gm-composer:hover { border-color: var(--gm-butter-edge); }

.gm-composer-tools {
  display: flex;
  gap: var(--gm-space-2);
  margin-top: var(--gm-space-4);
  padding-top: var(--gm-space-4);
  border-top: 1px dashed var(--gm-line);
}

/* ============================================================
 * Buttons
 * ============================================================ */

.gm-primary-btn {
  display: block;
  width: 100%;
  margin-top: var(--gm-space-5);
  padding: 11px 14px;
  background: var(--gm-ink);
  color: var(--gm-bg);
  border: none;
  border-radius: var(--gm-radius-pill);
  font-size: var(--gm-text-base);
  font-weight: var(--gm-weight-medium);
  font-family: inherit;
  cursor: pointer;
  box-shadow: 0 1px 0 rgba(0,0,0,0.1);
  transition:
    transform var(--gm-duration-press) var(--gm-ease-press),
    box-shadow var(--gm-duration-base);
  font-variation-settings: 'wght' 500;
  position: relative;
  overflow: visible;
}
.gm-primary-btn:hover { font-variation-settings: 'wght' 600; }
.gm-primary-btn:active { transform: scale(0.96, 1.02); }
.gm-primary-btn:disabled,
.gm-primary-btn[aria-disabled="true"] {
  background: var(--gm-surface-soft);
  color: var(--gm-muted);
  box-shadow: none;
  cursor: not-allowed;
}
.gm-primary-btn:disabled:active,
.gm-primary-btn[aria-disabled="true"]:active { transform: none; }

.gm-ghost-pill {
  font-size: var(--gm-text-xs);
  padding: 5px 11px;
  background: var(--gm-surface-soft);
  border: 1px solid var(--gm-line);
  border-radius: var(--gm-radius-pill);
  color: var(--gm-ink-soft);
  display: inline-flex;
  gap: var(--gm-space-1);
  align-items: center;
  font-family: inherit;
  font-weight: var(--gm-weight-medium);
  cursor: pointer;
  transition:
    transform var(--gm-duration-fast) var(--gm-ease-spring),
    background var(--gm-duration-fast);
  font-variation-settings: 'wght' 500;
}
.gm-ghost-pill:hover {
  transform: translateY(-1px);
  font-variation-settings: 'wght' 600;
}

.gm-action-btn {
  font-size: var(--gm-text-xs);
  padding: 5px 11px;
  border: 1px solid var(--gm-line);
  border-radius: var(--gm-radius-pill);
  color: var(--gm-ink-soft);
  background: var(--gm-surface-soft);
  font-family: inherit;
  font-weight: var(--gm-weight-medium);
  cursor: pointer;
  display: inline-flex;
  gap: var(--gm-space-1);
  align-items: center;
  transition:
    transform var(--gm-duration-fast) var(--gm-ease-spring),
    background var(--gm-duration-fast);
  font-variation-settings: 'wght' 500;
  position: relative;
}
.gm-action-btn:hover {
  transform: translateY(-1px);
  font-variation-settings: 'wght' 600;
}
.gm-action-btn:active { transform: scale(0.96, 1.02); }
.gm-action-btn.gm-danger {
  color: var(--gm-danger);
  border-color: var(--gm-danger-edge);
}
.gm-action-btn.gm-copied {
  background: var(--gm-sage);
  color: var(--gm-sage-ink);
  border-color: var(--gm-sage-edge);
}

/* Filled colored button — used inside callouts (e.g., "Attach both"). */
.gm-filled-btn {
  font-size: var(--gm-text-xs);
  padding: 5px 11px;
  border: 1px solid;
  border-radius: var(--gm-radius-pill);
  color: var(--gm-on-fill);
  background: var(--gm-ink);
  border-color: var(--gm-ink);
  font-family: inherit;
  font-weight: var(--gm-weight-medium);
  cursor: pointer;
  display: inline-flex;
  gap: var(--gm-space-1);
  align-items: center;
  transition: transform var(--gm-duration-fast) var(--gm-ease-spring);
}
.gm-filled-btn:hover { transform: translateY(-1px); }
.gm-filled-btn.gm-filled-danger {
  background: var(--gm-danger);
  border-color: var(--gm-danger);
}
.gm-filled-btn.gm-filled-sky {
  background: var(--gm-sky-ink);
  border-color: var(--gm-sky-ink);
}

/* ============================================================
 * CTA confetti (inside .gm-primary-btn) and Copied confetti
 * ============================================================ */

.gm-cta-burst {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}
.gm-cta-burst span {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  animation: gm-cta-fly 950ms var(--gm-ease-out-back) forwards;
}
.gm-cta-burst span:nth-child(1) { background: var(--gm-butter); --dx: -38px; --dy: -30px; }
.gm-cta-burst span:nth-child(2) { background: var(--gm-peach);  --dx:  32px; --dy: -34px; animation-delay: 30ms; }
.gm-cta-burst span:nth-child(3) { background: var(--gm-sage);   --dx:   6px; --dy: -46px; animation-delay: 60ms; }
.gm-cta-burst span:nth-child(4) { background: var(--gm-sky);    --dx: -22px; --dy: -42px; animation-delay: 90ms; }
.gm-cta-burst span:nth-child(5) { background: var(--gm-lilac);  --dx:  26px; --dy: -28px; animation-delay: 50ms; }
.gm-cta-burst span:nth-child(6) { background: var(--gm-butter); --dx:  -8px; --dy: -50px; animation-delay: 110ms; }
.gm-cta-burst span:nth-child(7) { background: var(--gm-peach);  --dx:  18px; --dy: -38px; animation-delay: 80ms; }
.gm-cta-burst span:nth-child(8) { background: var(--gm-sage);   --dx: -32px; --dy: -22px; animation-delay: 130ms; }

.gm-copied-burst {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}
.gm-copied-burst span {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  animation: gm-copied-fly 700ms var(--gm-ease-out-back) forwards;
}
.gm-copied-burst span:nth-child(1) { background: var(--gm-butter); --dx: -22px; --dy: -18px; }
.gm-copied-burst span:nth-child(2) { background: var(--gm-peach);  --dx:  24px; --dy: -22px; }
.gm-copied-burst span:nth-child(3) { background: var(--gm-sage);   --dx:   8px; --dy: -28px; }
.gm-copied-burst span:nth-child(4) { background: var(--gm-sky);    --dx: -16px; --dy: -26px; animation-delay: 60ms; }

@keyframes gm-cta-fly {
  0%   { transform: translate(0, 0)             scale(0.3); opacity: 0; }
  15%  {                                                   opacity: 1; }
  100% { transform: translate(var(--dx), var(--dy)) scale(1); opacity: 0; }
}
@keyframes gm-copied-fly {
  0%   { transform: translate(0, 0)             scale(0.5); opacity: 0; }
  20%  {                                                   opacity: 1; }
  100% { transform: translate(var(--dx), var(--dy)) scale(1); opacity: 0; }
}

/* ============================================================
 * Inline SVG pin
 * ============================================================ */

.gm-pin-svg {
  width: var(--gm-pin-inline-size);
  height: var(--gm-pin-inline-size);
  flex: 0 0 var(--gm-pin-inline-size);
  overflow: visible;
}
.gm-pin-svg .gm-pin-halo {
  fill: none;
  stroke: var(--gm-surface);
  stroke-width: 2;
}
.gm-pin-svg .gm-pin-circle {
  fill: var(--gm-butter);
  stroke: var(--gm-butter-edge);
  stroke-width: 1;
}
.gm-pin-svg .gm-pin-draw {
  fill: none;
  stroke: var(--gm-butter-edge);
  stroke-width: 1.5;
  stroke-dasharray: 88;
  stroke-dashoffset: 88;
  animation: gm-pin-draw 700ms var(--gm-ease-out) forwards;
}
.gm-pin-svg .gm-pin-num {
  font-family: var(--gm-font-sans);
  font-size: var(--gm-text-md);
  font-weight: var(--gm-weight-medium);
  fill: var(--gm-butter-ink);
  dominant-baseline: central;
  text-anchor: middle;
  font-variant-numeric: tabular-nums;
  opacity: 0;
  animation: gm-pin-num-fade 400ms var(--gm-ease-out) 350ms forwards;
  font-variation-settings: 'wght' 500;
  transition: font-variation-settings var(--gm-duration-base) var(--gm-ease-out);
}
.gm-pin-svg.gm-pin-static .gm-pin-draw { animation: none; stroke-dashoffset: 0; }
.gm-pin-svg.gm-pin-static .gm-pin-num { animation: none; opacity: 1; }

@keyframes gm-pin-draw     { to { stroke-dashoffset: 0; } }
@keyframes gm-pin-num-fade { to { opacity: 1; } }

/* Tag-tinted pin variants */
[data-tag="peach"]  .gm-pin-circle { fill: var(--gm-peach);  stroke: var(--gm-peach-edge); }
[data-tag="peach"]  .gm-pin-draw   { stroke: var(--gm-peach-edge); }
[data-tag="peach"]  .gm-pin-num    { fill: var(--gm-peach-ink); }

[data-tag="sage"]   .gm-pin-circle { fill: var(--gm-sage);   stroke: var(--gm-sage-edge); }
[data-tag="sage"]   .gm-pin-draw   { stroke: var(--gm-sage-edge); }
[data-tag="sage"]   .gm-pin-num    { fill: var(--gm-sage-ink); }

[data-tag="sky"]    .gm-pin-circle { fill: var(--gm-sky);    stroke: var(--gm-sky-edge); }
[data-tag="sky"]    .gm-pin-draw   { stroke: var(--gm-sky-edge); }
[data-tag="sky"]    .gm-pin-num    { fill: var(--gm-sky-ink); }

[data-tag="lilac"]  .gm-pin-circle { fill: var(--gm-lilac);  stroke: var(--gm-lilac-edge); }
[data-tag="lilac"]  .gm-pin-draw   { stroke: var(--gm-lilac-edge); }
[data-tag="lilac"]  .gm-pin-num    { fill: var(--gm-lilac-ink); }

/* ============================================================
 * Note row
 * ============================================================ */

.gm-note-row {
  --mx: 50%;
  --my: 50%;
  margin-top: var(--gm-space-5);
  padding: var(--gm-space-6);
  background: var(--gm-surface);
  border: 1px solid var(--gm-line);
  border-radius: var(--gm-radius-2xl);
  box-shadow: var(--gm-shadow-sm);
  position: relative;
  overflow: hidden;
  transition:
    transform var(--gm-duration-slow) var(--gm-ease-spring),
    border-color var(--gm-duration-base),
    box-shadow var(--gm-duration-base);
}
.gm-note-row > * { position: relative; z-index: 1; }

/* Cursor halo + gold-leaf shimmer */
.gm-note-row::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(260px circle at var(--mx) var(--my), var(--gm-cursor-glow) 0%, transparent 50%),
    url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='2.4' numOctaves='2' stitchTiles='stitch' seed='8'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 0.92  0 0 0 0 0.78  0.35 0 0 0 0'/></filter><rect width='100%25' height='100%25' filter='url(%23g)'/></svg>");
  background-blend-mode: screen, normal;
  -webkit-mask-image: radial-gradient(260px circle at var(--mx) var(--my), black 5%, transparent 55%);
          mask-image: radial-gradient(260px circle at var(--mx) var(--my), black 5%, transparent 55%);
  opacity: 0;
  transition: opacity var(--gm-duration-base);
}
.gm-note-row:hover::after { opacity: 1; }
.gm-note-row:hover {
  transform: translateY(-1px);
  box-shadow: var(--gm-shadow-md);
}

/* Active state — card attached to the current selection. Tag-aware. */
.gm-note-row.gm-active {
  border-color: var(--gm-butter-edge);
  box-shadow: 0 0 0 2px var(--gm-butter), var(--gm-shadow-md);
}
.gm-note-row.gm-active[data-tag="peach"] { border-color: var(--gm-peach-edge); box-shadow: 0 0 0 2px var(--gm-peach), var(--gm-shadow-md); }
.gm-note-row.gm-active[data-tag="sage"]  { border-color: var(--gm-sage-edge);  box-shadow: 0 0 0 2px var(--gm-sage),  var(--gm-shadow-md); }
.gm-note-row.gm-active[data-tag="sky"]   { border-color: var(--gm-sky-edge);   box-shadow: 0 0 0 2px var(--gm-sky),   var(--gm-shadow-md); }
.gm-note-row.gm-active[data-tag="lilac"] { border-color: var(--gm-lilac-edge); box-shadow: 0 0 0 2px var(--gm-lilac), var(--gm-shadow-md); }

.gm-note-row-head {
  display: flex;
  gap: var(--gm-space-4);
  align-items: flex-start;
}
.gm-note-body {
  flex: 1;
  min-width: 0;
}
.gm-note-text {
  font-size: var(--gm-text-base);
  color: var(--gm-ink);
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* Tactile pin peel on hover */
.gm-note-row .gm-pin-svg {
  transition: transform var(--gm-duration-slow) var(--gm-ease-spring);
  transform-origin: 50% 70%;
}
.gm-note-row:hover .gm-pin-svg {
  transform: perspective(400px) rotateX(-8deg) scale(1.04);
}
.gm-note-row:hover .gm-pin-svg .gm-pin-num {
  font-variation-settings: 'wght' 700;
}

/* ============================================================
 * Chips
 * ============================================================ */

.gm-chips {
  display: flex;
  gap: var(--gm-space-2);
  margin-top: var(--gm-space-3);
  flex-wrap: wrap;
}
.gm-chip {
  font-size: var(--gm-text-xs);
  padding: 3px 9px;
  background: var(--gm-peach);
  color: var(--gm-peach-ink);
  border-radius: var(--gm-radius-pill);
  display: inline-flex;
  align-items: center;
  gap: var(--gm-space-1);
  font-weight: var(--gm-weight-medium);
  max-width: 100%;
  cursor: pointer;
  border: 0;
  font-family: inherit;
}
.gm-chip > a {
  color: inherit;
  text-decoration: none;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 200px;
}
.gm-chip.gm-chip-note-link {
  background: var(--gm-lilac);
  color: var(--gm-lilac-ink);
}
.gm-chip-remove {
  background: none;
  border: 0;
  cursor: pointer;
  padding: 0 2px;
  font-size: var(--gm-text-sm);
  line-height: 1;
  color: inherit;
  opacity: 0.7;
}
.gm-chip-remove:hover { opacity: 1; }

/* ============================================================
 * Image thumbs
 * ============================================================ */

.gm-thumb-row {
  display: flex;
  gap: var(--gm-space-2);
  margin-top: var(--gm-space-3);
  flex-wrap: wrap;
}
.gm-thumb {
  position: relative;
  width: 72px;
  height: 72px;
  flex: 0 0 72px;
  border-radius: var(--gm-radius-lg);
  border: 2px solid var(--gm-surface);
  box-shadow: 0 0 0 1px var(--gm-line);
  overflow: hidden;
  background: var(--gm-surface-soft);
  transition: transform var(--gm-duration-base) var(--gm-ease-spring);
}
.gm-thumb:hover { transform: scale(1.04) rotate(-1deg); }
.gm-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  cursor: zoom-in;
}
.gm-thumb .gm-thumb-status {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: var(--gm-muted);
}
.gm-thumb-remove {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 18px;
  height: 18px;
  border-radius: 9px;
  border: 0;
  background: rgba(0, 0, 0, 0.55);
  color: var(--gm-on-fill);
  cursor: pointer;
  font-size: 12px;
  line-height: 1;
  padding: 0;
}

/* ============================================================
 * Meta line + author avatar
 * ============================================================ */

.gm-meta {
  display: flex;
  align-items: center;
  gap: var(--gm-space-2);
  font-size: var(--gm-text-xs);
  color: var(--gm-muted);
  margin-top: var(--gm-space-4);
  flex-wrap: wrap;
}
.gm-meta-author {
  display: inline-flex;
  align-items: center;
  gap: var(--gm-space-1);
  color: var(--gm-ink-soft);
  font-weight: var(--gm-weight-medium);
}
.gm-avatar {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--gm-peach);
  border: 1px solid var(--gm-surface);
  box-shadow: 0 0 0 1px var(--gm-peach-edge);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: var(--gm-weight-medium);
  color: var(--gm-peach-ink);
  overflow: hidden;
}
.gm-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.gm-meta-dot {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--gm-whisper);
}

/* ============================================================
 * Actions row
 * ============================================================ */

.gm-actions {
  display: flex;
  gap: var(--gm-space-2);
  margin-top: var(--gm-space-4);
  flex-wrap: wrap;
}

/* ============================================================
 * Confirm strip (inline destructive confirmation)
 * ============================================================ */

.gm-confirm-strip {
  margin-top: var(--gm-space-4);
  padding: 10px 12px;
  background: var(--gm-danger-soft);
  border-radius: var(--gm-radius-lg);
  display: flex;
  align-items: center;
  gap: var(--gm-space-3);
  font-size: var(--gm-text-sm);
  color: var(--gm-danger);
  flex-wrap: wrap;
}
.gm-confirm-strip strong { font-weight: var(--gm-weight-medium); }
.gm-confirm-strip .gm-confirm-soft {
  color: var(--gm-ink-soft);
}
.gm-confirm-spacer { flex: 1; }

/* ============================================================
 * Attach rows + selection callout
 * ============================================================ */

.gm-attach-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-radius: var(--gm-radius-lg);
  border: 1px dashed var(--gm-line);
  margin-top: var(--gm-space-2);
  font-size: var(--gm-text-sm);
  gap: var(--gm-space-3);
}
.gm-attach-row-name {
  color: var(--gm-ink);
  display: inline-flex;
  align-items: center;
  gap: var(--gm-space-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.gm-attach-row-actions { display: flex; gap: var(--gm-space-1); flex: 0 0 auto; }

.gm-attach-callout {
  margin-top: var(--gm-space-4);
  padding: 10px 12px;
  background: var(--gm-sky);
  border-radius: var(--gm-radius-lg);
  display: flex;
  align-items: center;
  gap: var(--gm-space-3);
  font-size: var(--gm-text-sm);
  color: var(--gm-sky-ink);
  flex-wrap: wrap;
}
.gm-attach-callout strong { font-weight: var(--gm-weight-medium); }
.gm-attach-callout-spacer { flex: 1; }

/* ============================================================
 * Error banner
 * ============================================================ */

.gm-error {
  margin-top: var(--gm-space-6);
  padding: 12px 14px;
  background: var(--gm-danger-soft);
  border: 1px solid var(--gm-danger-edge);
  border-radius: var(--gm-radius-lg);
  display: flex;
  align-items: flex-start;
  gap: var(--gm-space-4);
  font-size: var(--gm-text-sm);
  color: var(--gm-danger);
}
.gm-error-bullet {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--gm-danger);
  color: var(--gm-on-fill);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--gm-text-sm);
  flex: 0 0 18px;
  font-weight: var(--gm-weight-medium);
}
.gm-error-headline {
  font-weight: var(--gm-weight-medium);
  display: block;
  margin-bottom: 2px;
}
.gm-error-detail { color: var(--gm-ink-soft); }

/* ============================================================
 * Empty state
 * ============================================================ */

.gm-empty {
  text-align: center;
  padding: var(--gm-space-9) var(--gm-space-7) var(--gm-space-5);
}
.gm-empty-illu {
  width: 96px;
  height: 96px;
  margin: 0 auto var(--gm-space-6);
  border-radius: 50%;
  background: radial-gradient(circle at 35% 28%, var(--gm-butter), var(--gm-peach));
  border: 3px solid var(--gm-surface);
  box-shadow: 0 0 0 1px var(--gm-butter-edge), var(--gm-shadow-md);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.gm-empty-illu svg { width: 64px; height: 64px; }

.gm-empty-anim .gm-empty-pin {
  animation: gm-empty-pin-bob var(--gm-duration-loop) var(--gm-ease-spring) infinite;
  transform-box: fill-box;
  transform-origin: center;
}
.gm-empty-anim .gm-empty-frame {
  animation: gm-empty-frame-glow var(--gm-duration-loop) ease-in-out infinite;
}
@keyframes gm-empty-pin-bob {
  0%   { transform: translateY(-28px); opacity: 0; }
  18%  { transform: translateY(0);     opacity: 1; }
  24%  { transform: translateY(-4px); }
  32%  { transform: translateY(0); }
  85%  { transform: translateY(0);     opacity: 1; }
  100% { transform: translateY(-28px); opacity: 0; }
}
@keyframes gm-empty-frame-glow {
  0%, 100% { opacity: 0.45; }
  20%      { opacity: 0.85; }
  35%      { opacity: 0.45; }
}

.gm-empty-title {
  font-size: var(--gm-text-lg);
  font-weight: var(--gm-weight-medium);
  color: var(--gm-ink);
  margin: 0 0 var(--gm-space-1);
}
.gm-empty-text {
  font-size: var(--gm-text-base);
  color: var(--gm-ink-soft);
  margin: 0;
  line-height: 1.55;
}
.gm-empty-cta {
  margin-top: var(--gm-space-7);
  display: inline-flex;
  align-items: center;
  gap: var(--gm-space-2);
  font-size: var(--gm-text-sm);
  color: var(--gm-muted);
  background: var(--gm-surface);
  border: 1px dashed var(--gm-line);
  border-radius: var(--gm-radius-pill);
  padding: 6px 12px;
}

@keyframes gm-bullet-breathe {
  0%, 100% { box-shadow: 0 0 0 1px var(--gm-butter-edge), 0 0 0 0 rgba(232,199,106,0.4); }
  50%      { box-shadow: 0 0 0 1px var(--gm-butter-edge), 0 0 0 5px rgba(232,199,106,0); }
}

/* ============================================================
 * Onboarding
 * ============================================================ */

.gm-onboard {
  text-align: center;
  padding: var(--gm-space-9) var(--gm-space-7);
}
.gm-onboard-progress {
  display: flex;
  gap: var(--gm-space-1);
  justify-content: center;
  margin-bottom: var(--gm-space-8);
}
.gm-progress-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--gm-line);
  transition: background var(--gm-duration-base);
}
.gm-progress-dot.gm-progress-active {
  background: var(--gm-butter-edge);
  animation: gm-dot-pulse 2.4s ease-in-out infinite;
}
@keyframes gm-dot-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(232,199,106,0.5); }
  50%      { box-shadow: 0 0 0 4px rgba(232,199,106,0); }
}

.gm-onboard-hero {
  width: 120px;
  height: 120px;
  margin: 0 auto;
  position: relative;
}
.gm-onboard-hero .gm-ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2px dashed var(--gm-butter-edge);
  opacity: 0.4;
  animation: gm-ring-spin 22s linear infinite;
}
.gm-onboard-hero .gm-ring-2 { inset: 12px; opacity: 0.3; animation-direction: reverse; animation-duration: 28s; }
.gm-onboard-hero .gm-ring-3 { inset: 24px; opacity: 0.2; animation-duration: 18s; }
@keyframes gm-ring-spin { to { transform: rotate(360deg); } }

.gm-onboard-hero .gm-core {
  position: absolute;
  inset: 32px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, var(--gm-butter), var(--gm-peach));
  border: 3px solid var(--gm-surface);
  box-shadow: 0 0 0 1px var(--gm-butter-edge), var(--gm-shadow-md);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--gm-text-3xl);
  font-weight: var(--gm-weight-medium);
  color: var(--gm-butter-ink);
}

.gm-onboard-title {
  font-size: var(--gm-text-2xl);
  font-weight: var(--gm-weight-medium);
  color: var(--gm-ink);
  margin: var(--gm-space-7) 0 var(--gm-space-2);
}
.gm-onboard-body {
  font-size: var(--gm-text-base);
  color: var(--gm-ink-soft);
  margin: 0 auto var(--gm-space-8);
  max-width: 280px;
  line-height: 1.6;
}
.gm-onboard-actions {
  display: flex;
  gap: var(--gm-space-3);
  justify-content: center;
}
.gm-onboard-actions .gm-primary-btn {
  width: auto;
  margin: 0;
  padding: 9px 24px;
}

/* ============================================================
 * Lightbox
 * ============================================================ */

.gm-lightbox {
  position: fixed;
  inset: 0;
  background: rgba(46, 38, 32, 0.97);
  overflow: auto;
  z-index: 1000;
}
.gm-lightbox-inner {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px;
  box-sizing: border-box;
}
.gm-lightbox img.gm-lightbox-img {
  display: block;
  border-radius: var(--gm-radius-md);
}
.gm-lightbox img.gm-lightbox-img.fit {
  max-width: calc(100vw - 64px);
  max-height: calc(100vh - 64px);
  cursor: zoom-in;
}
.gm-lightbox img.gm-lightbox-img.actual { cursor: zoom-out; }
.gm-lightbox-toolbar {
  position: fixed;
  top: 16px;
  left: 16px;
  display: flex;
  align-items: center;
  gap: var(--gm-space-3);
  z-index: 1001;
}
.gm-lightbox-badge {
  padding: 6px 14px;
  background: var(--gm-bg);
  color: var(--gm-ink);
  border-radius: var(--gm-radius-pill);
  font-size: var(--gm-text-sm);
  font-weight: var(--gm-weight-medium);
  pointer-events: none;
}
.gm-lightbox-action {
  padding: 6px 14px;
  background: var(--gm-butter);
  color: var(--gm-butter-ink);
  border: 1px solid var(--gm-butter-edge);
  border-radius: var(--gm-radius-pill);
  font-size: var(--gm-text-sm);
  font-weight: var(--gm-weight-medium);
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: var(--gm-space-1);
  transition: transform var(--gm-duration-fast) var(--gm-ease-spring);
}
.gm-lightbox-action:hover { transform: translateY(-1px); }
.gm-lightbox-close {
  position: fixed;
  top: 16px;
  right: 16px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 0;
  background: var(--gm-bg);
  color: var(--gm-ink);
  cursor: pointer;
  font-size: var(--gm-text-2xl);
  line-height: 1;
  padding: 0;
  z-index: 1001;
}

/* ============================================================
 * Image editor
 * ============================================================ */

.gm-editor {
  position: fixed;
  inset: 0;
  background: rgba(46, 38, 32, 0.97);
  z-index: 1000;
  display: flex;
  flex-direction: column;
}
.gm-editor-toolbar {
  display: flex;
  align-items: center;
  gap: var(--gm-space-4);
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.04);
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  color: var(--gm-bg);
  font-size: var(--gm-text-sm);
  flex-wrap: wrap;
}
.gm-editor-btn {
  padding: 7px 14px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #F2EAD8;
  border-radius: var(--gm-radius-pill);
  font-size: var(--gm-text-sm);
  font-family: inherit;
  font-weight: var(--gm-weight-medium);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: var(--gm-space-1);
  transition: transform var(--gm-duration-fast) var(--gm-ease-spring);
}
.gm-editor-btn:hover { transform: translateY(-1px); }
.gm-editor-btn.gm-editor-primary {
  background: var(--gm-butter);
  color: var(--gm-butter-ink);
  border-color: var(--gm-butter-edge);
}
.gm-editor-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.gm-editor-btn:disabled:hover { transform: none; }
.gm-editor-status {
  font-size: var(--gm-text-sm);
  color: rgba(242, 234, 216, 0.7);
  font-family: var(--gm-font-mono);
}
.gm-editor-spacer { flex: 1; }
.gm-editor-stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  overflow: hidden;
}
.gm-editor-img-wrap { position: relative; display: inline-block; }
.gm-editor-img {
  display: block;
  max-width: calc(100vw - 80px);
  max-height: calc(100vh - 120px);
  cursor: crosshair;
  user-select: none;
  border-radius: var(--gm-radius-md);
}
.gm-crop-overlay {
  position: absolute;
  border: 1.5px dashed white;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.5);
  box-sizing: border-box;
  pointer-events: none;
}

/* ============================================================
 * Inline forms (link composer)
 * ============================================================ */

.gm-link-form { display: flex; flex-direction: column; gap: var(--gm-space-2); margin-top: var(--gm-space-3); }
.gm-link-form-actions { display: flex; gap: var(--gm-space-3); margin-top: var(--gm-space-2); }

/* ============================================================
 * Tag picker — 5 colored buttons inside the composer
 * ============================================================ */

.gm-tag-picker {
  display: flex;
  align-items: center;
  gap: var(--gm-space-2);
  margin-top: var(--gm-space-4);
  padding-top: var(--gm-space-3);
  border-top: 1px dashed var(--gm-line);
}
.gm-tag-picker-label {
  font-size: var(--gm-text-xs);
  color: var(--gm-muted);
  font-weight: var(--gm-weight-medium);
  margin-right: var(--gm-space-1);
}
.gm-tag-btn {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid var(--gm-surface);
  box-shadow: 0 0 0 1px var(--gm-line);
  cursor: pointer;
  padding: 0;
  background: var(--gm-butter);
  transition:
    transform var(--gm-duration-fast) var(--gm-ease-spring),
    box-shadow var(--gm-duration-base);
}
.gm-tag-btn:hover { transform: scale(1.1); }
.gm-tag-btn-butter { background: var(--gm-butter); box-shadow: 0 0 0 1px var(--gm-butter-edge); }
.gm-tag-btn-peach  { background: var(--gm-peach);  box-shadow: 0 0 0 1px var(--gm-peach-edge); }
.gm-tag-btn-sage   { background: var(--gm-sage);   box-shadow: 0 0 0 1px var(--gm-sage-edge); }
.gm-tag-btn-sky    { background: var(--gm-sky);    box-shadow: 0 0 0 1px var(--gm-sky-edge); }
.gm-tag-btn-lilac  { background: var(--gm-lilac);  box-shadow: 0 0 0 1px var(--gm-lilac-edge); }
.gm-tag-btn.gm-active {
  transform: scale(1.18);
  box-shadow: 0 0 0 2px var(--gm-ink);
}
.gm-tag-btn.gm-active:hover { transform: scale(1.18); }

/* ============================================================
 * Reduced-motion guarantees
 * ============================================================ */

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 1ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 1ms !important;
  }
  .gm-pin-svg .gm-pin-draw { stroke-dashoffset: 0; }
  .gm-pin-svg .gm-pin-num { opacity: 1; }
  .gm-empty-anim .gm-empty-pin { animation: none; }
  .gm-empty-anim .gm-empty-frame { animation: none; opacity: 0.6; }
  .gm-brand-bullet { animation: none; }
}
`;
