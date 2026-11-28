import fs from 'fs';
import { PDFParse } from 'pdf-parse';

const { getPath: getPdfWorkerPath } = require('pdf-parse/worker') as { getPath: () => string };

PDFParse.setWorker(getPdfWorkerPath());

export interface ExtractionResult {
  text: string;
  confidence: number | null;
  method: 'PDF_TEXT' | 'OCR' | 'PLAIN_TEXT' | 'UNSUPPORTED';
  pageCount?: number;
}

/** Extract embedded text from a real PDF binary. Scanned PDFs return empty text. */
export async function extractPdfText(filePath: string): Promise<ExtractionResult> {
  const buffer = await fs.promises.readFile(filePath);
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const text = String(result.text || '').trim();
    return { text, confidence: text ? 1 : null, method: 'PDF_TEXT', pageCount: result.total };
  } finally {
    await parser.destroy();
  }
}

/** Rasterize up to five scanned PDF pages in-process for Tesseract.js. */
export async function renderPdfPages(filePath: string, maxPages = 5): Promise<{ images: Uint8Array[]; pageCount: number }> {
  const buffer = await fs.promises.readFile(filePath);
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getScreenshot({ first: maxPages, scale: 2, imageDataUrl: false, imageBuffer: true });
    return { images: result.pages.map((page) => page.data), pageCount: result.total };
  } finally {
    await parser.destroy();
  }
}
