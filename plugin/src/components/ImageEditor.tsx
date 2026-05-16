// Non-destructive rotation + crop editor. Triggered by clicking a thumb
// inside the composer. Stores rotation (0/90/180/270) and an optional
// crop rect alongside the image node ID; render-time canvas transforms
// apply them. Original image bytes are never modified.

import { h, JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { previewSrc } from "./helpers";
import { useTransformedSrc } from "./imageTransform";
import type { DraftImage, ImageCache, Rotation } from "./types";
import type { ImageCropRect } from "../types";

interface ImageEditorProps {
  image: DraftImage;
  imageCache: ImageCache;
  onConfirm: (rotation: Rotation, crop: ImageCropRect | null) => void;
  onCancel: () => void;
}

export function ImageEditor(props: ImageEditorProps): JSX.Element {
  const [rotation, setRotation] = useState<Rotation>(props.image.rotation);
  const [crop, setCrop] = useState<ImageCropRect | null>(props.image.crop);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const rawSrc = previewSrc(props.image, props.imageCache);
  const rotatedSrc = useTransformedSrc(rawSrc, rotation, null);
  const displaySrc = rotatedSrc ?? rawSrc;

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") props.onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.onCancel]);

  function handleRotate(delta: 90 | -90): void {
    setRotation((current) => {
      const next = (((current + delta) % 360) + 360) % 360;
      return next as Rotation;
    });
    setCrop(null);
    setDragStart(null);
    setDragEnd(null);
  }

  function imageCoordsFromEvent(event: MouseEvent): { x: number; y: number } | null {
    const el = imgRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    return { x, y };
  }

  function handleMouseDown(event: MouseEvent): void {
    if (event.button !== 0) return;
    const point = imageCoordsFromEvent(event);
    if (!point) return;
    event.preventDefault();
    setDragStart(point);
    setDragEnd(point);
    setCrop(null);
  }
  function handleMouseMove(event: MouseEvent): void {
    if (!dragStart) return;
    const point = imageCoordsFromEvent(event);
    if (!point) return;
    setDragEnd(point);
  }
  function handleMouseUp(): void {
    if (!dragStart || !dragEnd || !imgRef.current) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }
    const el = imgRef.current;
    const displayW = el.clientWidth;
    const displayH = el.clientHeight;
    const naturalW = el.naturalWidth;
    const naturalH = el.naturalHeight;
    if (displayW === 0 || displayH === 0 || naturalW === 0 || naturalH === 0) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }
    const scaleX = naturalW / displayW;
    const scaleY = naturalH / displayH;
    const dx = Math.min(dragStart.x, dragEnd.x);
    const dy = Math.min(dragStart.y, dragEnd.y);
    const dw = Math.abs(dragEnd.x - dragStart.x);
    const dh = Math.abs(dragEnd.y - dragStart.y);
    if (dw < 6 || dh < 6) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }
    setCrop({
      x: Math.round(dx * scaleX),
      y: Math.round(dy * scaleY),
      width: Math.round(dw * scaleX),
      height: Math.round(dh * scaleY),
    });
    setDragStart(null);
    setDragEnd(null);
  }

  const overlayRect = (() => {
    if (dragStart && dragEnd) {
      return {
        left: Math.min(dragStart.x, dragEnd.x),
        top: Math.min(dragStart.y, dragEnd.y),
        width: Math.abs(dragEnd.x - dragStart.x),
        height: Math.abs(dragEnd.y - dragStart.y),
      };
    }
    if (crop && imgRef.current) {
      const el = imgRef.current;
      const displayW = el.clientWidth;
      const displayH = el.clientHeight;
      const naturalW = el.naturalWidth;
      const naturalH = el.naturalHeight;
      if (naturalW && naturalH) {
        const sx = displayW / naturalW;
        const sy = displayH / naturalH;
        return {
          left: crop.x * sx,
          top: crop.y * sy,
          width: crop.width * sx,
          height: crop.height * sy,
        };
      }
    }
    return null;
  })();

  return (
    <div class="gm-editor">
      <div class="gm-editor-toolbar">
        <button
          type="button"
          class="gm-editor-btn"
          onClick={() => handleRotate(-90)}
          title="Rotate 90° counter-clockwise"
        >
          ↺ Rotate left
        </button>
        <button
          type="button"
          class="gm-editor-btn"
          onClick={() => handleRotate(90)}
          title="Rotate 90° clockwise"
        >
          ↻ Rotate right
        </button>
        <button
          type="button"
          class="gm-editor-btn"
          onClick={() => setCrop(null)}
          disabled={crop === null}
        >
          Reset crop
        </button>
        <span class="gm-editor-status">
          rotation {rotation}°{crop ? ` · crop ${crop.width} × ${crop.height}` : ""}
        </span>
        <span class="gm-editor-spacer"></span>
        <button type="button" class="gm-editor-btn" onClick={props.onCancel}>
          Cancel
        </button>
        <button
          type="button"
          class="gm-editor-btn gm-editor-primary"
          onClick={() => props.onConfirm(rotation, crop)}
        >
          Looks good
        </button>
      </div>

      <div
        class="gm-editor-stage"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {displaySrc ? (
          <div class="gm-editor-img-wrap">
            <img
              class="gm-editor-img"
              ref={imgRef}
              src={displaySrc}
              alt="Editing"
              onMouseDown={handleMouseDown}
              draggable={false}
            />
            {overlayRect && (
              <div
                class="gm-crop-overlay"
                style={{
                  left: `${overlayRect.left}px`,
                  top: `${overlayRect.top}px`,
                  width: `${overlayRect.width}px`,
                  height: `${overlayRect.height}px`,
                }}
              ></div>
            )}
          </div>
        ) : (
          <div style={{ color: "var(--gm-bg)" }}>Loading image…</div>
        )}
      </div>
    </div>
  );
}
