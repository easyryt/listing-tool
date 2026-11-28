import { extractClaimLabel } from "@/lib/claim-shipments/extract";
import { readPdf } from "@/lib/claim-shipments/read-pdf";
import { CLAIM_FILE_MAX_BYTES, CLAIM_FILE_MAX_MB, CLAIM_PAGE_LIMIT, type ParsedLabels } from "@/lib/claim-shipments/types";

export const runtime = "nodejs";

function invalid(message: string, status = 400) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/pdf" || !request.body) {
    return invalid("Choose a shipping-label PDF.", 415);
  }

  const tooLarge = () => invalid(`Each PDF must be ${CLAIM_FILE_MAX_MB} MB or smaller.`, 413);
  if (Number(request.headers.get("content-length")) > CLAIM_FILE_MAX_BYTES) return tooLarge();

  const reader = request.body.getReader();
  let bytes = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > CLAIM_FILE_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        return tooLarge();
      }
      chunks.push(value);
    }
  } catch {
    return invalid("The PDF upload was interrupted. Try again.");
  } finally {
    reader.releaseLock();
  }

  const pdf = Buffer.concat(chunks, bytes);
  if (pdf.subarray(0, 5).toString("ascii") !== "%PDF-") return invalid("This file is not a PDF.", 415);

  try {
    const pages = await readPdf(pdf, CLAIM_PAGE_LIMIT);
    const result: ParsedLabels = { pages: pages.length, labels: [], skipped: [] };
    for (const page of pages) {
      const label = extractClaimLabel(page, "");
      if (label) result.labels.push({ awb: label.awb, items: label.items, page: label.page });
      else result.skipped.push(page.pageNumber);
    }
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RangeError && error.message === "PDF page limit") {
      return invalid(`Each PDF must have ${CLAIM_PAGE_LIMIT} pages or fewer.`, 413);
    }
    return invalid("Could not read this PDF. Choose an original shipping-label download.", 422);
  }
}
