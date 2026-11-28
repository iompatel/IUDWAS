import fs from 'fs';
import path from 'path';
import { createWorker } from 'tesseract.js';
import { extractPdfText, ExtractionResult, renderPdfPages } from './pdfExtractor';

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.tif', '.tiff']);

async function extractImageText(filePath: string): Promise<ExtractionResult> {
  const worker = await createWorker('eng');
  try {
    const result = await worker.recognize(filePath);
    return {
      text: String(result.data.text || '').trim(),
      confidence: Number.isFinite(result.data.confidence)
        ? Math.max(0, Math.min(1, result.data.confidence / 100))
        : null,
      method: 'OCR',
    };
  } finally {
    await worker.terminate();
  }
}

async function extractScannedPdfText(filePath: string): Promise<ExtractionResult> {
  const rendered = await renderPdfPages(filePath, 5);
  const worker = await createWorker('eng');
  const texts: string[] = [];
  const confidences: number[] = [];
  try {
    for (const image of rendered.images) {
      const result = await worker.recognize(Buffer.from(image));
      const text = String(result.data.text || '').trim();
      if (text) texts.push(text);
      if (Number.isFinite(result.data.confidence)) confidences.push(result.data.confidence / 100);
    }
  } finally {
    await worker.terminate();
  }
  return {
    text: texts.join('\n\n').trim(),
    confidence: confidences.length ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length : null,
    method: 'OCR',
    pageCount: rendered.pageCount,
  };
}

/**
 * Selects a genuine extraction pipeline from the stored file type. No synthetic
 * OCR text is returned: unsupported/binary formats explicitly require review.
 */
export async function extractDocumentText(filePath: string, originalName: string): Promise<ExtractionResult> {
  if (!fs.existsSync(filePath)) throw new Error('Document binary is missing from protected storage');
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.pdf') {
    const embedded = await extractPdfText(filePath);
    return embedded.text ? embedded : extractScannedPdfText(filePath);
  }
  if (IMAGE_EXTENSIONS.has(ext)) return extractImageText(filePath);
  if (ext === '.txt') {
    return {
      text: (await fs.promises.readFile(filePath, 'utf8')).trim(),
      confidence: 1,
      method: 'PLAIN_TEXT',
    };
  }

  return { text: '', confidence: null, method: 'UNSUPPORTED' };
}
