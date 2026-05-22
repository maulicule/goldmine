// Sticky toolbar at the top of the plugin window. Search across nugget
// text / link labels / author / nugget number, plus a row of tag pills
// (All + the 5 colors) to narrow by tag. When any filter is active,
// the regular two-section split collapses into a single filtered list
// in the parent — this component only owns the controls + count.

import { h, JSX } from "preact";
import { TAG_LIST } from "./helpers";
import type { SlotLabels, TagName } from "../types";

export type TagFilter = TagName | "all";

interface FilterToolbarProps {
  query: string;
  onQueryChange: (q: string) => void;
  tagFilter: TagFilter;
  onTagFilterChange: (t: TagFilter) => void;
  /** Total nuggets on the current page (denominator for "X of Y"). */
  totalCount: number;
  /** Nuggets passing the current filter (numerator). */
  matchCount: number;
  /** True when any filter is active. Drives clear-button visibility +
   *  the status line. */
  active: boolean;
  /** File-scoped slot labels — used for title + aria on the color
   *  filter pills so a sighted user hovering a pill, and an assistive
   *  tech user, both hear "Decision" rather than "Sage". The pills
   *  stay color-only visually; only the accessible names change. */
  slotLabels: SlotLabels;
}

export function FilterToolbar(props: FilterToolbarProps): JSX.Element {
  function handleClear(): void {
    props.onQueryChange("");
    props.onTagFilterChange("all");
  }
  // Minimal inline styles to make the toolbar legible until the design
  // agent adds proper CSS for `gm-filter-*` classes. Styles use the
  // design tokens so they at least pick up theme colors.
  return (
    <div
      class="gm-filter-toolbar"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        margin: "12px 0",
      }}
    >
      <input
        type="search"
        class="gm-filter-search"
        placeholder="Search nuggets…"
        value={props.query}
        onInput={(event: Event) => {
          const target = event.currentTarget as HTMLInputElement;
          props.onQueryChange(target.value);
        }}
        aria-label="Search nuggets"
        style={{
          width: "100%",
          padding: "6px 10px",
          border: "1px solid var(--gm-line)",
          borderRadius: "var(--gm-radius-pill, 999px)",
          background: "var(--gm-surface)",
          color: "var(--gm-ink)",
          fontFamily: "inherit",
          fontSize: "var(--gm-text-xs)",
          boxSizing: "border-box",
          outline: "none",
        }}
      />
      <div
        class="gm-filter-tags"
        role="radiogroup"
        aria-label="Filter by tag color"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          class={`gm-filter-all${props.tagFilter === "all" ? " gm-active" : ""}`}
          role="radio"
          aria-checked={props.tagFilter === "all"}
          onClick={() => props.onTagFilterChange("all")}
          style={{
            padding: "3px 10px",
            border: "1px solid var(--gm-line)",
            borderRadius: "var(--gm-radius-pill, 999px)",
            background:
              props.tagFilter === "all" ? "var(--gm-ink)" : "var(--gm-surface)",
            color: props.tagFilter === "all" ? "var(--gm-bg)" : "var(--gm-ink-soft)",
            fontFamily: "inherit",
            fontSize: "var(--gm-text-xs)",
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          All
        </button>
        {TAG_LIST.map((tag) => (
          <button
            key={tag}
            type="button"
            class={`gm-tag-btn gm-tag-btn-${tag}${
              props.tagFilter === tag ? " gm-active" : ""
            }`}
            role="radio"
            aria-checked={props.tagFilter === tag}
            aria-label={props.slotLabels[tag]}
            title={props.slotLabels[tag]}
            onClick={() => props.onTagFilterChange(tag)}
          ></button>
        ))}
      </div>
      {props.active && (
        <div
          class="gm-filter-status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "var(--gm-text-xs)",
            color: "var(--gm-muted)",
          }}
        >
          <span>
            {props.matchCount === 0
              ? "No matches"
              : `${props.matchCount} of ${props.totalCount} matching`}
          </span>
          <span style={{ flex: 1 }}></span>
          <button
            type="button"
            class="gm-filter-clear"
            onClick={handleClear}
            style={{
              padding: "2px 8px",
              border: "1px solid var(--gm-line)",
              borderRadius: "var(--gm-radius-pill, 999px)",
              background: "transparent",
              color: "var(--gm-ink-soft)",
              fontFamily: "inherit",
              fontSize: "var(--gm-text-xs)",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
