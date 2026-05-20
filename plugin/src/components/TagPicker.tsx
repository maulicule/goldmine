// Five colored buttons inside the composer for assigning a slot to the
// nugget being created or edited. Each button shows the color dot AND
// the file's slot label for that color (Idea / Bug / Decision / ...).
// The active button gets a darker ink-colored ring.
//
// The labels are file-scoped: admins can rename them from the Settings
// panel. Pin and chip colors stay identical across renames; only the
// human-readable wording changes.

import { h, JSX } from "preact";
import { TAG_LIST } from "./helpers";
import type { SlotLabels, TagName } from "../types";

interface TagPickerProps {
  selected: TagName;
  slotLabels: SlotLabels;
  onChange: (tag: TagName) => void;
}

export function TagPicker(props: TagPickerProps): JSX.Element {
  return (
    <div
      class="gm-tag-picker"
      role="radiogroup"
      aria-label="Nugget slot"
      style={{ flexWrap: "wrap", rowGap: "6px" }}
    >
      <span class="gm-tag-picker-label">Slot</span>
      {TAG_LIST.map((tag) => {
        const active = props.selected === tag;
        const label = props.slotLabels[tag];
        return (
          <button
            key={tag}
            type="button"
            class={`gm-tag-chip gm-tag-chip-${tag}${active ? " gm-active" : ""}`}
            role="radio"
            aria-checked={active}
            aria-label={`${label} (${tag})`}
            title={label}
            onClick={() => props.onChange(tag)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px 10px 4px 4px",
              border: active
                ? "1.5px solid var(--gm-ink)"
                : "1px solid var(--gm-line)",
              borderRadius: "var(--gm-radius-pill, 999px)",
              background: active
                ? `var(--gm-${tag})`
                : "var(--gm-surface)",
              color: active
                ? `var(--gm-${tag}-ink)`
                : "var(--gm-ink-soft)",
              fontFamily: "inherit",
              fontSize: "12px",
              fontWeight: 500,
              cursor: "pointer",
              maxWidth: "100%",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: "14px",
                height: "14px",
                borderRadius: "50%",
                background: `var(--gm-${tag})`,
                boxShadow: `0 0 0 1px var(--gm-${tag}-edge)`,
                flexShrink: 0,
              }}
            ></span>
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                maxWidth: "120px",
              }}
            >
              {label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
