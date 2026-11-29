export type MeeshoImageField = "image1" | "image2" | "image3" | "image4";
export type MeeshoTarget = { rowId: string; field: MeeshoImageField };
export type MeeshoReceipt = {
  id: string; originalName: string; filename: string; url: string; sha256: string;
  target: MeeshoTarget; copied?: boolean;
};
export const MEESHO_SUPPLIER_HOME = "https://supplier.meesho.com/";
export function meeshoTargetKey(target: MeeshoTarget) { return JSON.stringify([target.rowId, target.field]); }
export function validMeeshoTarget(value: unknown): value is MeeshoTarget {
  if (!value || typeof value !== "object") return false;
  const t = value as MeeshoTarget;
  return typeof t.rowId === "string" && t.rowId.length > 0 && t.rowId.length <= 200 && !/[\x00-\x1f]/.test(t.rowId)
    && ["image1", "image2", "image3", "image4"].includes(t.field);
}
export function isMeeshoPanel(value: string) {
  try { const u = new URL(value); return u.origin === "https://supplier.meesho.com" && !u.username && !u.password && !u.search && !u.hash && /^\/panel\/v3\/new\/cataloging\/[\w-]+\/images-bulk-upload$/.test(u.pathname); } catch { return false; }
}
export function matchingMeeshoReceipt(receipt: MeeshoReceipt, expected: { id: string; target: MeeshoTarget; sha256: string; filename: string }) {
  if (!receipt || receipt.id !== expected.id || receipt.sha256 !== expected.sha256 || receipt.filename !== expected.filename
    || !validMeeshoTarget(receipt.target) || meeshoTargetKey(receipt.target) !== meeshoTargetKey(expected.target)) return false;
  try {
    const url = new URL(receipt.url);
    if (url.origin !== "https://upload.meeshosupplyassets.com" || url.username || url.password || url.search || url.hash) return false;
    const match = url.pathname.match(/^\/cataloging\/\d+\/([^/]+)$/);
    if (!match) return false;
    const filename = decodeURIComponent(match[1]);
    if (/[\x00-\x1f\x7f\\/]/.test(filename) || !/\.(png|jpe?g)$/i.test(filename)) return false;
    return filename === expected.filename || filename === expected.filename.replaceAll(" ", "");
  } catch { return false; }
}
export function canApplyMeeshoReceipt(receipt: MeeshoReceipt, expected: Parameters<typeof matchingMeeshoReceipt>[1], currentValue: string, initialValue: string) {
  return matchingMeeshoReceipt(receipt, expected) && (currentValue === initialValue || currentValue === receipt.url);
}
