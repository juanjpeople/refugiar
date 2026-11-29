/** Only newly encoded WebP pixels are persisted. Reject malformed chunks or metadata containers. */
export async function cleanWebP(blob: Blob): Promise<boolean> {
  if (blob.type !== "image/webp") return false;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const tag = (n: number) => String.fromCharCode(...bytes.subarray(n, n + 4));
  if (bytes.length < 20 || tag(0) !== "RIFF" || tag(8) !== "WEBP") return false;
  const view = new DataView(bytes.buffer);
  if (view.getUint32(4, true) !== bytes.length - 8) return false;
  let pixels = false;
  let n = 12;
  for (; n + 8 <= bytes.length; ) {
    const kind = tag(n);
    if (!["VP8 ", "VP8L", "VP8X", "ALPH", "ICCP"].includes(kind)) return false;
    const size = view.getUint32(n + 4, true);
    if (!size || n + 8 + size > bytes.length) return false;
    if (kind === "VP8 " || kind === "VP8L") pixels = true;
    n += 8 + size + (size % 2);
  }
  return pixels && n === bytes.length;
}
