/** A Pix payment identifier starts with E, followed by the ISPB, date/time and transaction suffix. */
export function extractPixEndToEndId(text: string | null | undefined): string | null {
  const ids = new Set(text?.match(/\bE[0-9]{20}[A-Za-z0-9]{11}\b/g) ?? []);
  return ids.size === 1 ? [...ids][0] : null;
}
