// The tiny circular avatar in the meta line. Shows the author's Figma
// photo when we have a URL and it loads cleanly; falls back to their
// initials in a tag-colored circle when the URL is missing, fails to
// load (404 after the user leaves Figma), or hasn't been captured yet
// (legacy notes pre-photoUrl-snapshotting).

import { h, JSX } from "preact";
import { useState } from "preact/hooks";
import type { TagName } from "../types";
import { avatarInitials } from "./helpers";

interface AuthorAvatarProps {
  name: string;
  photoUrl: string | null;
  tag: TagName;
}

export function AuthorAvatar(props: AuthorAvatarProps): JSX.Element {
  const [errored, setErrored] = useState(false);
  const showImage =
    typeof props.photoUrl === "string" &&
    props.photoUrl.length > 0 &&
    !errored;

  return (
    <span class="gm-avatar" data-tag={props.tag} aria-hidden="true">
      {showImage ? (
        <img
          src={props.photoUrl as string}
          alt=""
          onError={() => setErrored(true)}
          draggable={false}
          referrerPolicy="no-referrer"
        />
      ) : (
        avatarInitials(props.name)
      )}
    </span>
  );
}
