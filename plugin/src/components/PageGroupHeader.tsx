// Section header used in the "All pages" tab. Shows the page name + the
// number of nuggets that landed in this group (after filtering), with a
// "Switch" affordance for pages that aren't currently open.

import { h, JSX } from "preact";

interface PageGroupHeaderProps {
  pageName: string;
  count: number;
  isCurrent: boolean;
  onSwitch: () => void;
}

export function PageGroupHeader(props: PageGroupHeaderProps): JSX.Element {
  return (
    <div
      class="gm-page-group-header"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        marginTop: "20px",
        paddingBottom: "8px",
        borderBottom: "1px dashed var(--gm-line)",
      }}
    >
      <strong
        style={{
          fontSize: "var(--gm-text-sm, 13px)",
          color: "var(--gm-ink)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          flex: "0 1 auto",
          minWidth: 0,
        }}
        title={props.pageName}
      >
        {props.pageName}
      </strong>
      <span
        style={{
          fontSize: "var(--gm-text-xs)",
          color: "var(--gm-muted)",
        }}
      >
        · {props.count} {props.count === 1 ? "nugget" : "nuggets"}
      </span>
      <span style={{ flex: 1 }}></span>
      {props.isCurrent ? (
        <span style={{ fontSize: "11px", color: "var(--gm-muted)" }}>(current)</span>
      ) : (
        <button
          type="button"
          class="gm-action-btn"
          onClick={props.onSwitch}
          style={{ whiteSpace: "nowrap" }}
          title={`Switch Figma to "${props.pageName}"`}
        >
          Switch
        </button>
      )}
    </div>
  );
}
