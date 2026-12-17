'use client';

import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { renderScale } from './materialSource';

interface Props {
  pdf: PDFDocumentProxy;
  /** CSS width each page is drawn at. */
  width: number;
  /** The scrolling element, used to draw only pages near the screen. */
  scroller: HTMLElement | null;
}

interface PageSize {
  width: number;
  height: number;
}

/** Every page of a PDF, top to bottom, drawn by PDF.js so it works on any phone. */
export default function PdfPages({ pdf, width, scroller }: Props) {
  const [sizes, setSizes] = useState<PageSize[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result: PageSize[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const viewport = page.getViewport({ scale: 1 });
        result.push({ width: viewport.width, height: viewport.height });
      }
      if (!cancelled) setSizes(result);
    })().catch(() => {
      if (!cancelled) setSizes([]);
    });
    return () => {
      cancelled = true;
    };
  }, [pdf]);

  if (!sizes) {
    return <div className="mx-auto aspect-[8.5/11] w-full animate-pulse rounded bg-white/90" />;
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {sizes.map((size, index) => (
        <PdfPage
          key={index}
          pdf={pdf}
          pageNumber={index + 1}
          size={size}
          width={width}
          scroller={scroller}
          total={sizes.length}
        />
      ))}
    </div>
  );
}

function PdfPage({
  pdf,
  pageNumber,
  size,
  width,
  scroller,
  total,
}: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  size: PageSize;
  width: number;
  scroller: HTMLElement | null;
  total: number;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(pageNumber <= 2);
  const [drawnWidth, setDrawnWidth] = useState(0);
  const height = (width * size.height) / size.width;

  // Draw only pages within a couple of screens of the view.
  useEffect(() => {
    const element = holder.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scroller,
      rootMargin: '150% 0px',
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller]);

  // Redraw at the new size shortly after zooming stops; until then the old
  // drawing is stretched, which keeps pinch-zoom smooth.
  useEffect(() => {
    if (!near || !width || Math.abs(drawnWidth - width) < 1) return;
    let task: RenderTask | null = null;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvas.current) return;
        const viewport = page.getViewport({ scale: renderScale(size.width, size.height, width) });
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.floor(viewport.width);
        offscreen.height = Math.floor(viewport.height);
        const context = offscreen.getContext('2d');
        if (!context) return;
        task = page.render({ canvasContext: context, viewport, background: '#ffffff' });
        await task.promise;
        if (cancelled || !canvas.current) return;
        // Swap in the finished drawing at once so the page never flashes blank.
        canvas.current.width = offscreen.width;
        canvas.current.height = offscreen.height;
        canvas.current.getContext('2d')?.drawImage(offscreen, 0, 0);
        setDrawnWidth(width);
      } catch {
        // Cancelled by a newer zoom level, or the page failed; the next change retries.
      }
    }, drawnWidth === 0 ? 0 : 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [near, width, drawnWidth, pdf, pageNumber, size.width, size.height]);

  return (
    <div
      ref={holder}
      data-page-top
      className="relative bg-white shadow-[0_2px_12px_rgba(0,0,0,0.35)]"
      style={{ width, height }}
    >
      <canvas
        ref={canvas}
        className="block h-full w-full"
        role="img"
        aria-label={`Page ${pageNumber} of ${total}`}
      />
      {drawnWidth === 0 && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-stone-500">
          Loading page {pageNumber}…
        </div>
      )}
    </div>
  );
}
