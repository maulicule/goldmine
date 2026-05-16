// First-impression view when no element is selected. A dashed-frame
// illustration with a butter pin bobbing in on a 2.8s loop — semantically
// rehearses the "pick something, drop a nugget" action.

import { h, JSX } from "preact";

export function EmptyState(): JSX.Element {
  return (
    <div class="gm-empty">
      <div class="gm-empty-illu">
        <svg
          class="gm-empty-anim"
          viewBox="0 0 64 64"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <rect
            class="gm-empty-frame"
            x="10"
            y="24"
            width="44"
            height="32"
            rx="3"
            stroke="var(--gm-peach-edge)"
            stroke-width="2"
            stroke-dasharray="5 3"
            fill="none"
          />
          <g class="gm-empty-pin">
            <circle cx="46" cy="22" r="10" fill="var(--gm-surface)" />
            <circle
              cx="46"
              cy="22"
              r="8.5"
              fill="var(--gm-butter)"
              stroke="var(--gm-butter-edge)"
              stroke-width="1"
            />
            <text
              x="46"
              y="22"
              dominant-baseline="central"
              text-anchor="middle"
              font-family="DM Sans, sans-serif"
              font-size="11"
              font-weight="600"
              fill="var(--gm-butter-ink)"
            >
              1
            </text>
          </g>
        </svg>
      </div>
      <p class="gm-empty-title">Pick something to leave a nugget</p>
      <p class="gm-empty-text">
        Select any frame, group, or layer on the canvas and a composer will pop up here.
      </p>
      <span class="gm-empty-cta">↑ select on canvas to begin</span>
    </div>
  );
}
