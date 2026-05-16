// Image transform helpers — canvas-based non-destructive rotation + crop.
//
// useTransformedSrc applies a rotation (0/90/180/270) and optional crop
// rectangle to a source image URL, returning a data URL that the consuming
// component can render directly. Returns null while the work is pending.

import { useEffect, useState } from "preact/hooks";
import type { DraftImage, Rotation } from "./types";
import type { ImageContent, ImageCropRect } from "../types";

export function draftImageToContent(img: DraftImage): ImageContent {
  const out: ImageContent = { type: "image", imageNodeId: img.imageNodeId! };
  if (img.rotation !== 0) out.rotation = img.rotation;
  if (img.crop) out.crop = img.crop;
  return out;
}

export function useTransformedSrc(
  src: string | null,
  rotation: Rotation,
  crop: ImageCropRect | null,
): string | null {
  const [out, setOut] = useState<string | null>(null);
  useEffect(() => {
    if (src === null) {
      setOut(null);
      return;
    }
    if (rotation === 0 && !crop) {
      setOut(src);
      return;
    }
    let cancelled = false;
    renderTransformed(src, rotation, crop)
      .then((dataUrl) => {
        if (!cancelled) setOut(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setOut(null);
      });
    return () => {
      cancelled = true;
    };
  }, [src, rotation, crop ? `${crop.x},${crop.y},${crop.width},${crop.height}` : ""]);
  return out;
}

export async function renderTransformed(
  src: string,
  rotation: Rotation,
  crop: ImageCropRect | null,
): Promise<string> {
  if (rotation === 0 && !crop) return src;
  const img = await loadHtmlImage(src);
  const rotatedSwap = rotation === 90 || rotation === 270;
  const rotatedW = rotatedSwap ? img.naturalHeight : img.naturalWidth;
  const rotatedH = rotatedSwap ? img.naturalWidth : img.naturalHeight;

  const rotatedCanvas = document.createElement("canvas");
  rotatedCanvas.width = rotatedW;
  rotatedCanvas.height = rotatedH;
  const rctx = rotatedCanvas.getContext("2d");
  if (!rctx) throw new Error("Canvas 2D context unavailable");
  switch (rotation) {
    case 0:
      rctx.drawImage(img, 0, 0);
      break;
    case 90:
      rctx.translate(rotatedW, 0);
      rctx.rotate(Math.PI / 2);
      rctx.drawImage(img, 0, 0);
      break;
    case 180:
      rctx.translate(rotatedW, rotatedH);
      rctx.rotate(Math.PI);
      rctx.drawImage(img, 0, 0);
      break;
    case 270:
      rctx.translate(0, rotatedH);
      rctx.rotate(-Math.PI / 2);
      rctx.drawImage(img, 0, 0);
      break;
  }
  if (!crop) return rotatedCanvas.toDataURL("image/png");

  const cw = Math.max(1, Math.min(rotatedW, Math.round(crop.width)));
  const ch = Math.max(1, Math.min(rotatedH, Math.round(crop.height)));
  const cx = Math.max(0, Math.min(rotatedW - cw, Math.round(crop.x)));
  const cy = Math.max(0, Math.min(rotatedH - ch, Math.round(crop.y)));
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = cw;
  finalCanvas.height = ch;
  const fctx = finalCanvas.getContext("2d");
  if (!fctx) throw new Error("Canvas 2D context unavailable");
  fctx.drawImage(rotatedCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
  return finalCanvas.toDataURL("image/png");
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (event) => reject(event);
    img.src = src;
  });
}
