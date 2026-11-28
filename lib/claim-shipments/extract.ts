import type { PdfTextBlock, PdfTextPage } from "./read-pdf";
import { isAwb, normalizeAwb, type ClaimLabel, type LabelItem } from "./types";

const HEADER_TOLERANCE = 0.35;
const sameRow = (a: PdfTextBlock, b: PdfTextBlock) => Math.abs(a.y - b.y) < HEADER_TOLERANCE;

function trackingNumber(page: PdfTextPage, blocks: PdfTextBlock[], header: PdfTextBlock) {
  const top = blocks.filter(block => block.y < header.y);
  const explicit = new Set<string>();
  for (const block of top) {
    const label = block.text.match(/^(?:AWB|Tracking)(?:\s+(?:No\.?|Number))?\s*[:#]?\s*(.*)$/i);
    if (!label) continue;
    const neighbor = top.filter(next => sameRow(block, next) && next.x > block.x).sort((a, b) => a.x - b.x)[0];
    const value = normalizeAwb(label[1] || neighbor?.text || "");
    if (isAwb(value)) explicit.add(value);
  }
  if (explicit.size) return explicit.size === 1 ? [...explicit][0] : null;

  // In the supplied Meesho labels the code above the barcode sits in the
  // right-hand courier panel. Keep phone numbers and invoice IDs out.
  const candidates = new Set(top.filter(block => block.x > page.width * 0.51 && block.y > page.height * 0.16)
    .map(block => normalizeAwb(block.text))
    .filter(value => value.length >= 12 && isAwb(value)));
  return candidates.size === 1 ? [...candidates][0] : null;
}

function labelItems(blocks: PdfTextBlock[], header: PdfTextBlock): LabelItem[] {
  const headings = blocks.filter(block => sameRow(block, header) && block.x > header.x);
  const size = headings.find(block => /^Size$/i.test(block.text));
  const order = headings.find(block => /^Order\s*No\.?$/i.test(block.text));
  const qty = headings.find(block => /^Qty$/i.test(block.text));
  if (!size || !order) return [];
  const invoice = blocks.find(block => block.y > header.y && /^(?:TAX INVOICE|BILL TO\s*\/\s*SHIP TO)$/i.test(block.text));
  const body = blocks.filter(block => block.y > header.y + HEADER_TOLERANCE && block.y < (invoice?.y ?? header.y + 6));
  const rows = body.filter(block => Math.abs(block.x - order.x) < 0.6 && /^\d{10,24}(?:_\d+)?$/.test(block.text))
    .sort((a, b) => a.y - b.y);
  return rows.flatMap((row, index) => {
    const nextY = rows[index + 1]?.y ?? Infinity;
    const sku = body.filter(block => block.x >= header.x - 0.4 && block.x < size.x - 0.4 &&
      block.y >= row.y - HEADER_TOLERANCE && block.y < nextY - HEADER_TOLERANCE)
      .sort((a, b) => sameRow(a, b) ? a.x - b.x : a.y - b.y)
      .map(block => block.text).join("").replace(/[‐-‒–—−]/g, "-").replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._-]{0,119}$/.test(sku)) return [];
    const quantityText = qty && body.find(block => sameRow(row, block) && Math.abs(block.x - qty.x) < 0.6)?.text;
    const quantity = quantityText && /^\d{1,6}$/.test(quantityText) ? Number(quantityText) : null;
    return [{ sku, orderNumber: row.text, quantity }];
  });
}

export function extractClaimLabel(page: PdfTextPage, source: string): ClaimLabel | null {
  const blocks = page.blocks.map(block => ({ ...block, text: block.text.trim() })).filter(block => block.text);
  const header = blocks.find(block => /^SKU$/i.test(block.text) &&
    blocks.some(neighbor => sameRow(block, neighbor) && /^Order\s*No\.?$/i.test(neighbor.text)));
  if (!header) return null;
  const awb = trackingNumber(page, blocks, header);
  const items = labelItems(blocks, header);
  return awb && items.length ? { awb, items, source, page: page.pageNumber } : null;
}

