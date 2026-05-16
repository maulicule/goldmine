// Fullscreen image viewer. Triggered by clicking a thumb outside the
// composer. Escape or clicking the backdrop closes it. Clicking the image
// itself toggles between "fit to viewport" and "actual size with scroll".
//
// If the source image has an `imageNodeId`, a "View asset" button appears
// at top-left next to the zoom hint, letting the user jump to the image's
// real node on the Goldmine Assets page.

import { h, JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { FigmaNodeId } from "../types";

interface ImageLightboxProps {
  src: string;
  imageNodeId?: FigmaNodeId;
  onClose: () => void;
  onViewAsset?: (imageNodeId: FigmaNodeId) => void;
}

export function ImageLightbox(props: ImageLightboxProps): JSX.Element {
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") props.onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.onClose]);

  function handleImageClick(event: MouseEvent): void {
    event.stopPropagation();
    setZoomMode((prev) => (prev === "fit" ? "actual" : "fit"));
  }

  function handleViewAsset(event: MouseEvent): void {
    event.stopPropagation();
    if (props.imageNodeId && props.onViewAsset) {
      props.onViewAsset(props.imageNodeId);
    }
  }

  return (
    <div class="gm-lightbox" onClick={props.onClose}>
      <div class="gm-lightbox-inner">
        <img
          class={`gm-lightbox-img ${zoomMode}`}
          src={props.src}
          alt="Goldmine attachment (full size)"
          onClick={handleImageClick}
        />
      </div>
      <div class="gm-lightbox-toolbar">
        <span class="gm-lightbox-badge">
          {zoomMode === "fit" ? "Click image to zoom in" : "Click image to fit"}
        </span>
        {props.imageNodeId && props.onViewAsset && (
          <button
            type="button"
            class="gm-lightbox-action"
            onClick={handleViewAsset}
            title="Reveal this image's asset node on the Goldmine Assets page"
          >
            View asset →
          </button>
        )}
      </div>
      <button
        type="button"
        class="gm-lightbox-close"
        onClick={props.onClose}
        aria-label="Close full-size view"
      >
        ×
      </button>
    </div>
  );
}
