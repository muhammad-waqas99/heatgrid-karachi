import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { sanitizeImage, limit } from "../lib/server/image.ts";
const blank = () => sharp({ create: { width: 2150, height: 16, channels: 3, background: "teal" } });
for (const type of ["png", "jpeg", "webp"])
  test(type + " decoded, bounded and stripped of metadata", async () => {
    const input = await blank()
      .withExif({ IFD0: { Artist: "sensitive" } })
      .toFormat(type)
      .toBuffer();
    const result = await sanitizeImage(input, "image/" + type);
    const meta = await sharp(result).metadata();
    assert.equal(meta.format, "jpeg");
    assert.equal(meta.width, 2048);
    assert.equal(meta.exif, undefined);
  });
test("rejects forged, oversize, truncated and mismatched files", async () => {
  const png = await blank().png().toBuffer();
  for (const data of [
    Buffer.from("fake"),
    Buffer.alloc(limit + 1),
    png.subarray(0, 60),
    await blank().webp().toBuffer(),
  ]) {
    await assert.rejects(sanitizeImage(data, "image/png"));
  }
});
