export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ACCEPTED_MIME = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
export type AcceptedMime = (typeof ACCEPTED_MIME)[number];

/** Detects the real file type from its first bytes, ignoring the name and the browser's claimed type. */
export function sniffMime(bytes: Uint8Array): AcceptedMime | null {
  const b = bytes;
  const ascii = (start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));
  if (ascii(0, 5) === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && ascii(1, 3) === "PNG") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "image/webp";
  if (ascii(4, 4) === "ftyp") {
    const brand = ascii(8, 4);
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (["mif1", "msf1"].includes(brand)) return "image/heif";
  }
  return null;
}

export type UploadCheck = { ok: true; mime: AcceptedMime } | { ok: false; error: string };

export function validateUpload(bytes: Uint8Array): UploadCheck {
  if (bytes.length === 0) return { ok: false, error: "That file looks empty. Please try again." };
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, error: "That file is over 10 MB. Try a smaller photo or PDF." };
  const mime = sniffMime(bytes);
  if (!mime) return { ok: false, error: "Please upload a PDF or a photo (JPG, PNG, WEBP or HEIC)." };
  if (mime === "image/heic" || mime === "image/heif") {
    // The upload page converts iPhone HEIC photos to JPEG in the browser; if that
    // failed we can't send HEIC to the reader, so ask for another format.
    return { ok: false, error: "This iPhone photo format couldn't be converted. In your camera settings choose \"Most Compatible\", or take a screenshot of the photo and upload that." };
  }
  return { ok: true, mime };
}
