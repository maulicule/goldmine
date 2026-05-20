// Multi-select icon for the bulk-link toggle.
//   active=false → 4 outlined rounded squares (a 2×2 grid)
//   active=true  → 4 filled rounded squares (selection mode engaged)
// Reads as "pick multiple of these" — a quiet visual that pairs with
// the sparkle (lite) and eye (pins) icons in the header row.

import { h, JSX } from "preact";

interface SelectIconProps {
  active: boolean;
}

export function SelectIcon({ active }: SelectIconProps): JSX.Element {
  const fill = active ? "currentColor" : "none";
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none">
      <rect x="1" y="1" width="5" height="5" rx="1" fill={fill} stroke="currentColor" stroke-width="1.4" />
      <rect x="8" y="1" width="5" height="5" rx="1" fill={fill} stroke="currentColor" stroke-width="1.4" />
      <rect x="1" y="8" width="5" height="5" rx="1" fill={fill} stroke="currentColor" stroke-width="1.4" />
      <rect x="8" y="8" width="5" height="5" rx="1" fill={fill} stroke="currentColor" stroke-width="1.4" />
    </svg>
  );
}
