// UI-local types — shapes that only exist in the iframe layer.
// Anything serialized to the .fig lives in ../types.ts; anything that
// flows through main↔UI events lives in ../events.ts.

import type { FigmaNodeId, ImageCropRect } from "../types";

export type Rotation = 0 | 90 | 180 | 270;

/** Composer-side image entry. New uploads have a `blobUrl` for preview;
 *  saved images have only `imageNodeId` and rely on `imageCache` for
 *  their preview. */
export interface DraftImage {
  tempId: string;
  status: "uploading" | "ready" | "failed";
  imageNodeId?: FigmaNodeId;
  blobUrl?: string;
  mimeType?: string;
  error?: string;
  rotation: Rotation;
  crop: ImageCropRect | null;
}

export type ImageCache = Record<FigmaNodeId, string | "loading" | "failed">;

export type OnboardingState = "unknown" | "showing" | "done";
