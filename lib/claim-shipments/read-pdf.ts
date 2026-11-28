import PDFParser, { type Output } from "pdf2json";

function decodeText(text: string) {
  try {
    return decodeURIComponent(text.replace(/\+/g, "%20"));
  } catch {
    return text;
  }
}

export type PdfTextBlock = { x: number; y: number; text: string };
export type PdfTextPage = { pageNumber: number; width: number; height: number; blocks: PdfTextBlock[]; text: string };

export function readPdf(buffer: Buffer, pageLimit: number): Promise<PdfTextPage[]> {
  return new Promise((resolve, reject) => {
    const parser = new PDFParser();
    parser.once("pdfParser_dataError", reject);
    parser.once("pdfParser_dataReady", (document: Output) => {
      try {
        if (document.Pages.length > pageLimit) throw new RangeError("PDF page limit");
        resolve(document.Pages.map((page, index) => {
          const blocks = page.Texts.map(block => ({
            x: block.x,
            y: block.y,
            text: block.R.map(run => decodeText(run.T)).join("").replace(/[\u0000\uFFFE\uFFFF]/g, ""),
          }));
          return {
            pageNumber: index + 1, width: page.Width, height: page.Height, blocks,
            text: blocks.map(block => block.text).join(" ").replace(/\s+/g, " ").trim(),
          };
        }));
      } catch (error) {
        reject(error);
      }
    });
    parser.parseBuffer(buffer);
  });
}

