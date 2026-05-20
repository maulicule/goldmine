// Gear icon for the header settings toggle.
//   active=false → outlined gear (default chrome)
//   active=true  → filled gear ("settings panel open")
// Same 14×14 viewBox + stroke convention as SparkleIcon / EyeIcon.

import { h, JSX } from "preact";

interface GearIconProps {
  active?: boolean;
}

export function GearIcon({ active = false }: GearIconProps): JSX.Element {
  // Eight teeth spaced 45° apart around (7,7). Inner radius ~3, outer ~6.
  // Path expressed as a series of arcs / lines simplified to a smooth
  // cog silhouette.
  const cog =
    "M7 1.2 L8 3 L9.7 2.5 L9.5 4.3 L11.5 4.7 L10.6 6.3 L12.2 7 L10.6 7.7 " +
    "L11.5 9.3 L9.5 9.7 L9.7 11.5 L8 11 L7 12.8 L6 11 L4.3 11.5 L4.5 9.7 " +
    "L2.5 9.3 L3.4 7.7 L1.8 7 L3.4 6.3 L2.5 4.7 L4.5 4.3 L4.3 2.5 L6 3 Z";
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none">
      <path
        d={cog}
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
      <circle
        cx="7"
        cy="7"
        r="1.8"
        fill={active ? "var(--gm-surface, #FFFFFF)" : "none"}
        stroke="currentColor"
        stroke-width="1.2"
      />
    </svg>
  );
}
