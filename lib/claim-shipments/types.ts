export type LabelItem = { sku: string; orderNumber: string; quantity: number | null };
export type ClaimLabel = { awb: string; items: LabelItem[]; source: string; page: number };
export type CatalogMatch = {
  kind: "phone" | "charm" | "general";
  id: string;
  sku: string;
  fields: Record<string, unknown>;
};
export type ClaimItem = LabelItem & {
  status: "matched" | "unmatched" | "ambiguous" | "pending";
  product: CatalogMatch | null;
};
export type ClaimRecord = Omit<ClaimLabel, "items"> & { items: ClaimItem[]; importedAt: string };
export type ClaimFilter = "all" | "matched" | "review";
export type ParsedLabels = { pages: number; skipped: number[]; labels: Omit<ClaimLabel, "source">[] };
export type ImportReport = {
  pages: number;
  saved: number;
  updated: number;
  duplicates: number;
  conflicts: number;
  catalogUnavailable: boolean;
  issues: string[];
};

export const CLAIM_FILE_MAX_MB = 4;
export const CLAIM_FILE_MAX_BYTES = CLAIM_FILE_MAX_MB * 1024 * 1024;
export const CLAIM_BATCH_MAX_MB = 20;
export const CLAIM_BATCH_MAX_BYTES = CLAIM_BATCH_MAX_MB * 1024 * 1024;
export const CLAIM_FILE_LIMIT = 50;
export const CLAIM_PAGE_LIMIT = 500;
export const normalizeAwb = (value: string) => value.replace(/\s/g, "").toUpperCase();
export const isAwb = (value: string) => /^(?=[A-Z0-9]{8,32}$)[A-Z0-9]*\d{6,}[A-Z0-9]*$/.test(value);

export type SavedShipmentsPage = {
  shipments: { awb: string; importedAt: string; items: { sku: string; orderNumber: string; status: ClaimItem["status"]; name: string }[] }[];
  total: number;
  filteredTotal: number;
  page: number;
  pages: number;
};
