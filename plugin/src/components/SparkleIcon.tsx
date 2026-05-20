// Sparkle icon for the lite-mode toggle.
//   active=false → outlined four-point star (default chrome, "lite off")
//   active=true  → filled four-point star ("lite mode engaged")
// Convention: filled = mode active, matching the rest of the icon row.

import { h, JSX } from "preact";

interface SparkleIconProps {
  active: boolean;
}

export function SparkleIcon({ active }: SparkleIconProps): JSX.Element {
  // 4-point star path centered on (7,7). Long axis 12, short axis 4.
  const star = "M7 1 L8.4 5.6 L13 7 L8.4 8.4 L7 13 L5.6 8.4 L1 7 L5.6 5.6 Z";
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none">
      <path
        d={star}
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linejoin="round"
      />
    </svg>
  );
}
