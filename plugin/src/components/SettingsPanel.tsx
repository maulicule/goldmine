// Full-viewport settings overlay. Currently houses one section — Slot
// labels — but laid out to make adding more sections trivial. The panel
// floats on top of the main plugin chrome (z-index 30); the parent
// suppresses the underlying header and main scroller while it's open.
//
// Behavior:
//   - "Save"   → emit SAVE_SLOT_LABELS with the current local edits,
//                close the panel. The main thread normalizes empty /
//                long inputs and re-pushes PLUGIN_CONTEXT, so the
//                authoritative labels reflect what got persisted.
//   - "Cancel" → discard local edits, close the panel.
//   - Per-row "Reset" → flip a single label back to the system default.
//   - "Reset all to defaults" footer link → flip all five.

import { h, JSX } from "preact";
import { useState } from "preact/hooks";
import { TAG_LIST } from "./helpers";
import { DEFAULT_SLOT_LABELS, SLOT_LABEL_MAX_LENGTH } from "../types";
import type { SlotLabels, TagName } from "../types";

interface SettingsPanelProps {
  slotLabels: SlotLabels;
  onSave: (next: SlotLabels) => void;
  onClose: () => void;
}

export function SettingsPanel(props: SettingsPanelProps): JSX.Element {
  const [draft, setDraft] = useState<SlotLabels>({ ...props.slotLabels });

  const dirty = TAG_LIST.some((tag) => draft[tag] !== props.slotLabels[tag]);
  const allAreDefault = TAG_LIST.every(
    (tag) => draft[tag].trim() === DEFAULT_SLOT_LABELS[tag],
  );

  function updateOne(tag: TagName, value: string): void {
    setDraft((prev) => ({ ...prev, [tag]: value }));
  }

  function resetOne(tag: TagName): void {
    setDraft((prev) => ({ ...prev, [tag]: DEFAULT_SLOT_LABELS[tag] }));
  }

  function resetAll(): void {
    setDraft({ ...DEFAULT_SLOT_LABELS });
  }

  function handleSave(): void {
    props.onSave(draft);
  }

  return (
    <div
      class="gm-settings-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Plugin settings"
      style={{
        position: "absolute",
        inset: 0,
        background: "var(--gm-bg, #FBF8F3)",
        zIndex: 30,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <header
        class="gm-settings-head"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "12px 16px",
          borderBottom: "1px solid var(--gm-line)",
          background: "var(--gm-surface)",
        }}
      >
        <strong style={{ fontSize: "14px", color: "var(--gm-ink)", flex: 1 }}>
          Settings
        </strong>
        <button
          type="button"
          class="gm-action-btn"
          aria-label="Close settings"
          title="Close"
          onClick={props.onClose}
          style={{ padding: "6px 10px" }}
        >
          ✕
        </button>
      </header>

      <div
        class="gm-settings-body"
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px",
        }}
      >
        <section class="gm-settings-section">
          <div
            class="gm-settings-section-head"
            style={{ marginBottom: "8px" }}
          >
            <strong style={{ fontSize: "13px", color: "var(--gm-ink)" }}>
              Slot labels
            </strong>
            <p
              style={{
                margin: "4px 0 0 0",
                fontSize: "12px",
                color: "var(--gm-muted)",
                lineHeight: 1.5,
              }}
            >
              Give each color a semantic name your team will use to tag
              nuggets. Labels are file-scoped &mdash; every contributor to
              this file sees them. Blank fields reset to the system default.
            </p>
          </div>

          <div
            class="gm-settings-slot-list"
            style={{ display: "flex", flexDirection: "column", gap: "8px" }}
          >
            {TAG_LIST.map((tag) => (
              <SlotRow
                key={tag}
                tag={tag}
                value={draft[tag]}
                defaultLabel={DEFAULT_SLOT_LABELS[tag]}
                onChange={(v) => updateOne(tag, v)}
                onReset={() => resetOne(tag)}
              />
            ))}
          </div>

          <div style={{ marginTop: "12px" }}>
            <button
              type="button"
              class="gm-action-btn"
              onClick={resetAll}
              disabled={allAreDefault}
              aria-disabled={allAreDefault}
              style={{
                fontSize: "12px",
                padding: "6px 10px",
              }}
            >
              Reset all to defaults
            </button>
          </div>
        </section>
      </div>

      <footer
        class="gm-settings-foot"
        style={{
          display: "flex",
          gap: "8px",
          padding: "12px 16px",
          borderTop: "1px solid var(--gm-line)",
          background: "var(--gm-surface)",
        }}
      >
        <button
          type="button"
          class="gm-primary-btn"
          onClick={handleSave}
          disabled={!dirty}
          aria-disabled={!dirty}
          style={{ width: "auto", margin: 0, padding: "9px 18px" }}
        >
          Save changes
        </button>
        <button type="button" class="gm-action-btn" onClick={props.onClose}>
          Cancel
        </button>
        <span style={{ flex: 1 }}></span>
      </footer>
    </div>
  );
}

interface SlotRowProps {
  tag: TagName;
  value: string;
  defaultLabel: string;
  onChange: (value: string) => void;
  onReset: () => void;
}

function SlotRow(props: SlotRowProps): JSX.Element {
  const isDefault = props.value.trim() === props.defaultLabel;
  return (
    <div
      class="gm-settings-slot-row"
      data-tag={props.tag}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "8px 10px",
        background: "var(--gm-surface)",
        border: "1px solid var(--gm-line)",
        borderRadius: "10px",
      }}
    >
      <span
        class="gm-tag-dot"
        aria-hidden="true"
        style={{
          flexShrink: 0,
          width: "18px",
          height: "18px",
          borderRadius: "50%",
          background: `var(--gm-${props.tag})`,
          boxShadow: `0 0 0 1.5px var(--gm-${props.tag}-edge)`,
        }}
      ></span>
      <input
        type="text"
        value={props.value}
        maxLength={SLOT_LABEL_MAX_LENGTH}
        placeholder={props.defaultLabel}
        onInput={(e: Event) =>
          props.onChange((e.currentTarget as HTMLInputElement).value)
        }
        aria-label={`Label for ${props.tag} slot`}
        style={{
          flex: 1,
          minWidth: 0,
          padding: "7px 10px",
          border: "1px solid var(--gm-line)",
          borderRadius: "8px",
          background: "var(--gm-surface-soft)",
          color: "var(--gm-ink)",
          fontFamily: "inherit",
          fontSize: "13px",
          outline: "none",
          boxSizing: "border-box",
        }}
      />
      <button
        type="button"
        class="gm-action-btn"
        onClick={props.onReset}
        disabled={isDefault}
        aria-disabled={isDefault}
        title={`Reset to "${props.defaultLabel}"`}
        style={{
          fontSize: "11px",
          padding: "6px 8px",
          flexShrink: 0,
        }}
      >
        Reset
      </button>
    </div>
  );
}
