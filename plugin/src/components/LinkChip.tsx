// Chip representing a URL attached to a nugget. Read-only by default;
// renders a remove button when `onRemove` is provided (composer mode).

import { h, JSX } from "preact";
import { urlHost } from "./helpers";
import type { UrlContent } from "../types";

interface LinkChipProps {
  link: UrlContent;
  onRemove?: () => void;
}

export function LinkChip(props: LinkChipProps): JSX.Element {
  const { link, onRemove } = props;
  const display = link.label && link.label.length > 0 ? link.label : urlHost(link.url);

  function handleOpen(event: MouseEvent): void {
    event.preventDefault();
    window.open(link.url, "_blank", "noopener,noreferrer");
  }

  return (
    <span class="gm-chip" title={link.url}>
      <a href={link.url} target="_blank" rel="noopener noreferrer" onClick={handleOpen}>
        ↗ {display}
      </a>
      {onRemove !== undefined && (
        <button type="button" class="gm-chip-remove" onClick={onRemove} aria-label="Remove link">
          ×
        </button>
      )}
    </span>
  );
}
