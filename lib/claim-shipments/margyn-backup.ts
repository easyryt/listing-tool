import { isAwb, normalizeAwb, type CatalogMatch, type ClaimItem, type ClaimRecord } from "./types";

const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const invalidBackup = "Choose the shipments.json file from Margyn’s Claim folder.";
const validSku = /^[A-Z0-9][A-Z0-9._-]{0,119}$/;
const validOrder = /^\d{10,24}(?:_\d+)?$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fail(): never {
  throw new Error(invalidBackup);
}

function readProduct(value: unknown): CatalogMatch {
  if (!isObject(value)) fail();
  const { kind, id, sku, fields } = value;
  if ((kind !== "phone" && kind !== "charm" && kind !== "general") ||
      typeof id !== "string" || !id || typeof sku !== "string" || !sku.trim() || !isObject(fields)) fail();
  return { kind, id, sku, fields };
}

function readItem(value: unknown): ClaimItem {
  if (!isObject(value)) fail();
  const { sku, orderNumber, quantity, status, product } = value;
  if (typeof sku !== "string" || !validSku.test(sku) ||
      typeof orderNumber !== "string" || !validOrder.test(orderNumber) ||
      (quantity !== null && (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 0)) ||
      (status !== "matched" && status !== "pending" && status !== "unmatched" && status !== "ambiguous")) fail();
  return { sku, orderNumber, quantity, status, product: status === "matched" ? readProduct(product) : null };
}

function readRecord([key, value]: [string, unknown]): ClaimRecord {
  if (!isObject(value)) fail();
  const { awb, items, source, page, importedAt } = value;
  if (typeof awb !== "string" || key !== awb || awb !== normalizeAwb(awb) || !isAwb(awb) ||
      !Array.isArray(items) || !items.length || typeof source !== "string" ||
      typeof page !== "number" || !Number.isSafeInteger(page) || page < 1 ||
      typeof importedAt !== "string" || !Number.isFinite(Date.parse(importedAt))) fail();
  return { awb, items: items.map(readItem), source, page, importedAt: new Date(importedAt).toISOString() };
}

export async function readMargynBackup(file: File) {
  if (!/\.json$/i.test(file.name)) fail();
  if (file.size > MAX_BACKUP_BYTES) throw new Error("The Margyn shipment file exceeds 20 MB.");
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    fail();
  }
  if (!isObject(data) || data.version !== 1 || !isObject(data.shipments)) fail();
  return Object.entries(data.shipments).map(readRecord);
}
