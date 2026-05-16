// Inline pin — 32px SVG with stroke-dasharray draw-on animation and a
// variable-weight hover transition on its numeral. All theming comes
// from CSS variables via the parent .gm-note-row's `data-tag` attribute.

import { h, JSX } from "preact";

interface PinSvgProps {
  num: number;
}

export function PinSvg({ num }: PinSvgProps): JSX.Element {
  return (
    <svg class="gm-pin-svg" viewBox="0 0 32 32" aria-hidden="true">
      <circle class="gm-pin-halo" cx="16" cy="16" r="14" />
      <circle class="gm-pin-circle" cx="16" cy="16" r="14" />
      <circle class="gm-pin-draw" cx="16" cy="16" r="14" />
      <text class="gm-pin-num" x="16" y="16">
        {num}
      </text>
    </svg>
  );
}
