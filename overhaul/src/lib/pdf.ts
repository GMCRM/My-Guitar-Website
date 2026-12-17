'use client';

import type * as PdfJs from 'pdfjs-dist';

let loader: Promise<typeof PdfJs> | null = null;

/**
 * Loads PDF.js on first use. The files are served from /pdfjs (copied there by
 * scripts/copy-pdfjs.mjs) and kept out of the bundle, so pages that never open
 * a PDF don't download it. Uses the legacy build, which supports older phones.
 */
export function loadPdfJs(): Promise<typeof PdfJs> {
  if (!loader) {
    loader = import(/* webpackIgnore: true */ '/pdfjs/pdf.min.mjs' as string).then((lib: typeof PdfJs) => {
      lib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      return lib;
    });
    loader.catch(() => {
      loader = null;
    });
  }
  return loader;
}

export const PDF_FONT_DATA_URL = '/pdfjs/standard_fonts/';
