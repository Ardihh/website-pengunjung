import fs from "node:fs";
import path from "node:path";

const PORTAL_IMAGE_FILES = [
  "hero.jpg",
  "gh1.jpg",
  "gh2.jpg",
  "gh3.jpg",
  "edukasi-1.jpg",
  "edukasi-2.jpg",
] as const;

export type PortalImageKey = (typeof PORTAL_IMAGE_FILES)[number];
export type AvailableImagesMap = Record<PortalImageKey, boolean>;

/** Memeriksa keberadaan berkas foto di `public/images/` pada sisi server agar tidak memicu request 404. */
export function getAvailablePortalImages(): AvailableImagesMap {
  const imagesDir = path.join(process.cwd(), "public", "images");
  const result = {} as AvailableImagesMap;

  for (const filename of PORTAL_IMAGE_FILES) {
    result[filename] = fs.existsSync(path.join(imagesDir, filename));
  }

  return result;
}
