import sharp from "sharp";
export const limit = 5 * 1024 * 1024;
export async function sanitizeImage(bytes: Buffer, type: string) {
  if (!bytes.length || bytes.length > limit) throw Error("Invalid size");
  const image = sharp(bytes, { limitInputPixels: 32000000, failOn: "warning" });
  const meta = await image.metadata();
  if (
    !["png", "jpeg", "webp"].includes(meta.format) ||
    type !== "image/" + meta.format ||
    (meta.pages ?? 1) > 1
  )
    throw Error("Unsupported image");
  // Decode all pixels and emit a new file without EXIF, GPS, XMP or original name.
  const clean = await image
    .rotate()
    .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" })
    .jpeg({ quality: 89, mozjpeg: true })
    .toBuffer();
  if (clean.length > limit) throw Error("Output too large");
  return clean;
}
