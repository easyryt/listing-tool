import { claimEndpoint } from "./api-url";
import {
  CLAIM_BATCH_MAX_BYTES, CLAIM_BATCH_MAX_MB, CLAIM_FILE_LIMIT, CLAIM_FILE_MAX_BYTES, CLAIM_FILE_MAX_MB,
  type ClaimFilter, type ClaimLabel, type ClaimRecord, type ImportReport, type ParsedLabels, type SavedShipmentsPage,
} from "./types";

type BatchReport = Pick<ImportReport, "saved" | "updated" | "duplicates" | "conflicts" | "catalogUnavailable">;

async function claimRequest<T>(path = "", init?: RequestInit): Promise<T> {
  const response = await fetch(claimEndpoint + path, {
    ...init, credentials: "omit", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(45000),
  }).catch(() => { throw new Error("Could not reach the shared shipment service. Try again."); });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.message || "The shared shipment service is unavailable.");
  return body;
}

export function readShipments(q: string, filter: ClaimFilter, page: number) {
  return claimRequest<SavedShipmentsPage>("?" + new URLSearchParams({ q, filter, page: String(page) }));
}

export function openShipment(awb: string) {
  return claimRequest<{ record: ClaimRecord }>("/" + encodeURIComponent(awb));
}

export function refreshShipment(awb: string) {
  return claimRequest<{ record: ClaimRecord; catalogUnavailable: boolean }>("/" + encodeURIComponent(awb), { method: "PATCH" });
}

export function validateFiles(files: File[]) {
  if (!files.length) return "Choose at least one PDF.";
  if (files.length > CLAIM_FILE_LIMIT) return `Choose up to ${CLAIM_FILE_LIMIT} PDFs at a time.`;
  for (const file of files) {
    if (!/\.pdf$/i.test(file.name) || !file.size) return `${file.name} is not a readable PDF.`;
    if (file.size > CLAIM_FILE_MAX_BYTES) return `${file.name} exceeds ${CLAIM_FILE_MAX_MB} MB.`;
  }
  if (files.reduce((bytes, file) => bytes + file.size, 0) > CLAIM_BATCH_MAX_BYTES) {
    return `Choose up to ${CLAIM_BATCH_MAX_MB} MB of PDFs at a time.`;
  }
  return "";
}

export async function saveShipments(labels: (ClaimLabel & { importedAt?: string })[], progress?: (message: string) => void) {
  const report: BatchReport = { saved: 0, updated: 0, duplicates: 0, conflicts: 0, catalogUnavailable: false };
  for (let offset = 0; offset < labels.length; offset += 100) {
    progress?.(`Saving to MongoDB · ${Math.min(offset + 100, labels.length)} of ${labels.length} labels…`);
    const batch = labels.slice(offset, offset + 100).map(({ awb, items, source, page, importedAt }) => ({
      awb, source, page, importedAt, items: items.map(({ sku, orderNumber, quantity }) => ({ sku, orderNumber, quantity })),
    }));
    const result = await claimRequest<BatchReport>("", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ labels: batch }),
    });
    report.saved += result.saved;
    report.updated += result.updated;
    report.duplicates += result.duplicates;
    report.conflicts += result.conflicts;
    report.catalogUnavailable ||= result.catalogUnavailable;
  }
  return report;
}

export async function importShipments(files: File[], onProgress: (message: string) => void): Promise<ImportReport> {
  const problem = validateFiles(files);
  if (problem) throw new Error(problem);
  let pages = 0;
  const issues: string[] = [];
  const labels: ClaimLabel[] = [];

  for (const [index, file] of files.entries()) {
    onProgress(`Reading PDF ${index + 1} of ${files.length}…`);
    try {
      const response = await fetch("/api/claim-shipments/parse", {
        method: "POST", headers: { "Content-Type": "application/pdf" }, body: file,
        signal: AbortSignal.timeout(60000),
      });
      const data: ParsedLabels & { message?: string } = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.labels)) throw new Error(data.message || "Could not read this PDF.");
      pages += data.pages;
      if (data.skipped.length) {
        const numbers = data.skipped.slice(0, 12).join(", ");
        issues.push(`${file.name} · ${data.skipped.length} unreadable page(s) (${numbers}${data.skipped.length > 12 ? ", …" : ""}).`);
      }
      labels.push(...data.labels.map(label => ({ ...label, source: file.name })));
    } catch (error) {
      issues.push(`${file.name} · ${error instanceof Error ? error.message : "Could not read this PDF."}`);
    }
  }

  const report = await saveShipments(labels, onProgress);
  return { ...report, pages, issues };
}
