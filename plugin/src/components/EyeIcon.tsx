// Eye icon for the "Pins on/off" header pill. Switches between an open
// and crossed-out variant based on the `visible` prop.

import { h, JSX } from "preact";

interface EyeIconProps {
  visible: boolean;
}

export function EyeIcon({ visible }: EyeIconProps): JSX.Element {
  if (!visible) {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none">
        <path
          d="M1 7s2-4 6-4 6 4 6 4-2 4-6 4S1 7 1 7z"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path d="M2 2l10 10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none">
      <path
        d="M1 7s2-4 6-4 6 4 6 4-2 4-6 4S1 7 1 7z"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="7" cy="7" r="1.6" fill="currentColor" />
    </svg>
  );
}
