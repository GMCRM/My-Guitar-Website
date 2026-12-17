'use client';

import { apiFetch } from './apiFetch';
import { supabase } from './supabase';

/** Long side of uploaded photos. Sharp enough to zoom into on a phone, small enough to load fast. */
const MAX_PHOTO_SIDE = 3000;
const PHOTO_QUALITY = 0.88;

export function isHeicFile(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

export function isPhotoFile(file: File): boolean {
  return isHeicFile(file) || /^image\/(jpeg|png|webp)$/i.test(file.type);
}

/** Decodes a photo (HEIC included), applying its camera orientation. */
export async function decodePhoto(file: File): Promise<ImageBitmap> {
  if (isHeicFile(file)) {
    const { heicTo } = await import('heic-to');
    return heicTo({ blob: file, type: 'bitmap' });
  }
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // Older Safari rejects the options object; it applies orientation anyway.
    return createImageBitmap(file);
  }
}

export interface PhotoAdjustments {
  /** Quarter turns clockwise, 0 to 3. */
  quarterTurns: number;
  /** Whitens the paper, removes shadows and darkens the ink. */
  scan: boolean;
}

/** Draws the photo rotated, resized and optionally "scanned" onto a canvas. */
export function renderPhoto(bitmap: ImageBitmap, adjust: PhotoAdjustments, maxSide = MAX_PHOTO_SIDE): HTMLCanvasElement {
  const turns = ((adjust.quarterTurns % 4) + 4) % 4;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const sideways = turns % 2 === 1;

  const canvas = document.createElement('canvas');
  canvas.width = sideways ? h : w;
  canvas.height = sideways ? w : h;
  const context = canvas.getContext('2d', { willReadFrequently: adjust.scan });
  if (!context) throw new Error('Could not process this photo');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 2);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, -w / 2, -h / 2, w, h);
  context.setTransform(1, 0, 0, 1, 0, 0);

  if (adjust.scan) applyScanLook(canvas);
  return canvas;
}

/**
 * Makes a phone photo of paper look scanned. It estimates the paper's
 * brightness across the page (shadows included) from a heavily blurred copy,
 * divides it out so the paper turns white, then deepens the ink.
 */
function applyScanLook(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const { width, height } = canvas;

  // Blur by shrinking a lot and stretching back up; works in every browser.
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(width / 24));
  small.height = Math.max(1, Math.round(height / 24));
  const smallContext = small.getContext('2d')!;
  smallContext.imageSmoothingQuality = 'high';
  smallContext.drawImage(canvas, 0, 0, small.width, small.height);
  const tiny = document.createElement('canvas');
  tiny.width = Math.max(1, Math.round(small.width / 4));
  tiny.height = Math.max(1, Math.round(small.height / 4));
  tiny.getContext('2d')!.drawImage(small, 0, 0, tiny.width, tiny.height);
  smallContext.clearRect(0, 0, small.width, small.height);
  smallContext.drawImage(tiny, 0, 0, small.width, small.height);

  const background = document.createElement('canvas');
  background.width = width;
  background.height = height;
  const backgroundContext = background.getContext('2d', { willReadFrequently: true })!;
  backgroundContext.imageSmoothingQuality = 'high';
  backgroundContext.drawImage(small, 0, 0, width, height);

  const image = context.getImageData(0, 0, width, height);
  const paper = backgroundContext.getImageData(0, 0, width, height).data;
  const pixels = image.data;

  for (let i = 0; i < pixels.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const base = Math.max(paper[i + c], 1);
      // Paper -> 1.0; ink stays dark. Then a curve that pushes light grays to
      // white and deepens strokes.
      let v = Math.min(1, pixels[i + c] / base);
      v = v > 0.9 ? 1 : Math.pow(v / 0.9, 1.6);
      pixels[i + c] = Math.round(v * 255);
    }
  }
  context.putImageData(image, 0, 0);
}

export function canvasToFile(canvas: HTMLCanvasElement, originalName: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Could not save this photo'));
        const name = originalName.replace(/\.[^.]+$/, '') + '.jpg';
        resolve(new File([blob], name, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      PHOTO_QUALITY
    );
  });
}

/**
 * Uploads a material straight to storage (no size limit from the site's
 * server), then records it for the student.
 */
export async function uploadMaterial(file: File, studentId: string, displayName = file.name) {
  const fileType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');

  const startResponse = await apiFetch('/api/admin/materials/direct-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'start', studentId, fileType }),
  });
  const start = await startResponse.json().catch(() => ({}));
  if (!startResponse.ok) throw new Error(start.error || 'Could not start the upload');

  const { error: uploadError } = await supabase.storage
    .from('student-materials')
    .uploadToSignedUrl(start.path, start.token, file, { contentType: fileType });
  if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

  const finishResponse = await apiFetch('/api/admin/materials/direct-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'finish', studentId, fileType, path: start.path, fileName: displayName, fileSize: file.size }),
  });
  const finish = await finishResponse.json().catch(() => ({}));
  if (!finishResponse.ok) throw new Error(finish.error || 'Could not save the upload');
  return finish.data;
}
