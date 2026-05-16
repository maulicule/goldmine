// Five colored buttons inside the composer for assigning a tag to the
// nugget being created or edited. Renders inline at the bottom of the
// composer; the active button gets a darker ink-colored ring.

import { h, JSX } from "preact";
import { TAG_LIST, tagDisplayName } from "./helpers";
import type { TagName } from "../types";

interface TagPickerProps {
  selected: TagName;
  onChange: (tag: TagName) => void;
}

export function TagPicker(props: TagPickerProps): JSX.Element {
  return (
    <div class="gm-tag-picker" role="radiogroup" aria-label="Nugget color">
      <span class="gm-tag-picker-label">Color</span>
      {TAG_LIST.map((tag) => {
        const active = props.selected === tag;
        return (
          <button
            key={tag}
            type="button"
            class={`gm-tag-btn gm-tag-btn-${tag}${active ? " gm-active" : ""}`}
            role="radio"
            aria-checked={active}
            aria-label={tag}
            title={tagDisplayName(tag)}
            onClick={() => props.onChange(tag)}
          ></button>
        );
      })}
    </div>
  );
}
