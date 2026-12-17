'use client';

import type { PDFDocumentProxy } from 'pdfjs-dist';
import { apiFetch } from '@/lib/apiFetch';
import { loadPdfJs, PDF_FONT_DATA_URL } from '@/lib/pdf';

export interface Material {
  id: string;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size?: number | null;
  created_at: string;
}

export type MaterialKind = 'pdf' | 'image' | 'other';

export function materialKind(material: Material): MaterialKind {
  const type = material.file_type || '';
  const name = material.file_name.toLowerCase();
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (type.startsWith('image/') && !/heic|heif/.test(type)) return 'image';
  return 'other';
}

/** "g_major-chords.pdf" -> "G major chords" */
export function displayName(material: Material): string {
  const base = material.file_name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return material.file_name;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

// Signed links last an hour; reuse them for 50 minutes.
const URL_LIFETIME_MS = 50 * 60 * 1000;
const urlCache = new Map<string, { url: string; expires: number }>();

/**
 * A short-lived direct link to the file in storage. Files are fetched straight
 * from storage rather than through the site's server, which caps responses at
 * about 4.5 MB.
 */
export async function getMaterialUrl(material: Material, studentId: string, asDownload = false): Promise<string> {
  const cacheKey = `${studentId}:${material.id}:${asDownload ? 'd' : 'v'}`;
  const cached = urlCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.url;

  const params = new URLSearchParams({ filePath: material.file_path, studentId, mode: 'url' });
  if (asDownload) params.set('download', '1');
  const response = await apiFetch(`/api/materials/download?${params}`);
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.url) throw new Error(result.error || 'Could not open this file');

  urlCache.set(cacheKey, { url: result.url, expires: Date.now() + URL_LIFETIME_MS });
  return result.url;
}

const pdfCache = new Map<string, Promise<PDFDocumentProxy>>();

/** The opened PDF, shared by the thumbnail and the reader. */
export function getPdf(material: Material, studentId: string): Promise<PDFDocumentProxy> {
  const cacheKey = `${studentId}:${material.id}`;
  let pending = pdfCache.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const [pdfjs, url] = await Promise.all([loadPdfJs(), getMaterialUrl(material, studentId)]);
      return pdfjs.getDocument({ url, standardFontDataUrl: PDF_FONT_DATA_URL }).promise;
    })();
    pending.catch(() => pdfCache.delete(cacheKey));
    pdfCache.set(cacheKey, pending);
  }
  return pending;
}

/** Largest canvas we draw. Phones (iOS especially) fail on very large canvases. */
const MAX_CANVAS_PIXELS = 12_000_000;

/** Render scale for a page drawn `cssWidth` wide, sharp on high-density screens. */
export function renderScale(pageWidth: number, pageHeight: number, cssWidth: number): number {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  let scale = (cssWidth / pageWidth) * dpr;
  const pixels = pageWidth * pageHeight * scale * scale;
  if (pixels > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
  return scale;
}
