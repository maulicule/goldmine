// Image thumb. Renders a uploading/ready/failed state.
// In read-only contexts (no `onEdit` prop), clicking opens the lightbox.
// In composer contexts (`onEdit` provided), clicking opens the editor.

import { h, JSX } from "preact";
import { useEffect } from "preact/hooks";
import { previewSrc } from "./helpers";
import { useTransformedSrc } from "./imageTransform";
import type { DraftImage, ImageCache } from "./types";
import type { FigmaNodeId } from "../types";

interface ImageThumbProps {
  image: DraftImage;
  imageCache: ImageCache;
  onRequestImage: (imageNodeId: FigmaNodeId) => void;
  onViewFullSize: (src: string, imageNodeId?: FigmaNodeId) => void;
  onEdit?: () => void;
  onRemove?: () => void;
}

export function ImageThumb(props: ImageThumbProps): JSX.Element {
  const { image, imageCache } = props;
  const rawSrc = previewSrc(image, imageCache);
  const transformedSrc = useTransformedSrc(rawSrc, image.rotation, image.crop);

  useEffect(() => {
    if (!image.blobUrl && image.imageNodeId) {
      props.onRequestImage(image.imageNodeId);
    }
  }, [image.imageNodeId, image.blobUrl]);

  const displaySrc = transformedSrc ?? rawSrc;
  const showSpinner =
    image.status === "uploading" || (displaySrc === null && image.status === "ready");
  const showFailed =
    image.status === "failed" ||
    (image.imageNodeId && imageCache[image.imageNodeId] === "failed");

  function handleImageClick(event: MouseEvent): void {
    event.preventDefault();
    if (props.onEdit) props.onEdit();
    else if (displaySrc) props.onViewFullSize(displaySrc, image.imageNodeId);
  }
  function handleRemoveClick(event: MouseEvent): void {
    event.stopPropagation();
    props.onRemove?.();
  }

  return (
    <div class="gm-thumb">
      {displaySrc ? (
        <img
          src={displaySrc}
          alt={image.error ?? "Goldmine image"}
          title={props.onEdit ? "Click to edit (rotate / crop)" : "Click to view full size"}
          onClick={handleImageClick}
          style={{ cursor: props.onEdit ? "pointer" : "zoom-in" }}
        />
      ) : showFailed ? (
        <span class="gm-thumb-status">Failed</span>
      ) : showSpinner ? (
        <span class="gm-thumb-status">Uploading…</span>
      ) : (
        <span class="gm-thumb-status">Loading…</span>
      )}
      {props.onRemove && (
        <button
          type="button"
          class="gm-thumb-remove"
          onClick={handleRemoveClick}
          aria-label="Remove image"
        >
          ×
        </button>
      )}
    </div>
  );
}
