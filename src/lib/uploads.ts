/** Safe image types only — no SVG/HTML (scriptable). */
export const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const RECEIPT_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";

export function normalizeImageMime(raw: string | null | undefined): string | null {
  const mime = (raw || "").split(";")[0].trim().toLowerCase();
  if (!mime || !ALLOWED_IMAGE_MIME.has(mime)) return null;
  return mime;
}

export function looksLikeAllowedImage(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/gif") {
    return buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
      buf.subarray(0, 6).toString("ascii") === "GIF89a";
  }
  if (mime === "image/webp") {
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function safeAttachmentFilename(name: string | null | undefined): string {
  const base = (name || "receipt").replace(/[^\w.\-]+/g, "_").slice(0, 120);
  return base || "receipt";
}
