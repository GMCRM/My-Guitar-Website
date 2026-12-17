'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DocumentTextIcon } from '@heroicons/react/24/outline';
import MaterialReader from './MaterialReader';
import { displayName, getMaterialUrl, getPdf, materialKind, renderScale, type Material } from './materialSource';

interface Props {
  materials: Material[];
  studentId: string;
  practice: { loggedToday: boolean; readOnly: boolean; onLog: () => void };
  emptyMessage?: React.ReactNode;
}

/** The student's chord charts, tabs and sheet music, each opening full-screen. */
export default function MaterialsPanel({ materials, studentId, practice, emptyMessage }: Props) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const thumbs = useRef<Map<number, HTMLElement>>(new Map());

  const getOriginRect = useCallback((index: number) => {
    const element = thumbs.current.get(index);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const onScreen = rect.bottom > 0 && rect.top < window.innerHeight;
    return onScreen ? rect : null;
  }, []);

  // Scroll the matching thumbnail into view so closing animates back to it.
  const changeIndex = useCallback((index: number) => {
    setOpenIndex(index);
    thumbs.current.get(index)?.scrollIntoView({ block: 'nearest' });
  }, []);

  useEffect(() => {
    if (openIndex !== null && openIndex >= materials.length) setOpenIndex(null);
  }, [materials.length, openIndex]);

  if (materials.length === 0) {
    return (
      <section className="portal-card rounded-3xl p-8 text-center">
        <DocumentTextIcon className="mx-auto h-12 w-12 portal-muted" aria-hidden="true" />
        <div className="mt-3 portal-ink">{emptyMessage ?? 'No materials yet. Your teacher will add them here.'}</div>
      </section>
    );
  }

  return (
    <section aria-labelledby="materials-heading">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="materials-heading" className="text-xl font-semibold portal-ink">
          Your materials
        </h2>
        <p className="text-sm portal-muted">Tap one to open it full-screen</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
        {materials.map((material, index) => (
          <li key={material.id}>
            <button
              type="button"
              onClick={() => setOpenIndex(index)}
              className="group block w-full overflow-hidden rounded-2xl text-left portal-card focus-visible:outline-offset-4"
            >
              <span
                ref={(element) => {
                  if (element) thumbs.current.set(index, element);
                  else thumbs.current.delete(index);
                }}
                className="block aspect-[4/5] overflow-hidden bg-[var(--portal-paper)]"
              >
                <Thumbnail material={material} studentId={studentId} />
              </span>
              <span className="block px-3 py-2.5">
                <span className="line-clamp-2 text-sm font-semibold leading-snug portal-ink">{displayName(material)}</span>
                <span className="mt-0.5 block text-xs portal-muted">
                  {materialKind(material) === 'pdf' ? 'PDF' : materialKind(material) === 'image' ? 'Photo' : 'File'} ·{' '}
                  {new Date(material.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {openIndex !== null && materials[openIndex] && (
        <MaterialReader
          materials={materials}
          index={openIndex}
          onIndexChange={changeIndex}
          onClose={() => setOpenIndex(null)}
          studentId={studentId}
          getOriginRect={getOriginRect}
          practice={practice}
        />
      )}
    </section>
  );
}

/** A real preview: the photo itself, or a PDF's first page. Loads when scrolled near. */
function Thumbnail({ material, studentId }: { material: Material; studentId: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const kind = materialKind(material);

  useEffect(() => {
    const element = holder.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || kind === 'other') return;
    let cancelled = false;
    (async () => {
      try {
        if (kind === 'image') {
          const url = await getMaterialUrl(material, studentId);
          if (!cancelled) setImageUrl(url);
          return;
        }
        const pdf = await getPdf(material, studentId);
        const page = await pdf.getPage(1);
        const size = page.getViewport({ scale: 1 });
        const target = canvas.current;
        if (cancelled || !target) return;
        const viewport = page.getViewport({ scale: renderScale(size.width, size.height, target.clientWidth || 200) });
        target.width = Math.floor(viewport.width);
        target.height = Math.floor(viewport.height);
        const context = target.getContext('2d');
        if (context) await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise;
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, kind, material, studentId]);

  return (
    <span ref={holder} className="relative block h-full w-full">
      {kind === 'image' && imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="h-full w-full object-cover object-top" onError={() => setFailed(true)} />
      )}
      {kind === 'pdf' && !failed && <canvas ref={canvas} className="block w-full bg-white" aria-hidden="true" />}
      {(kind === 'other' || failed || (kind === 'image' && !imageUrl)) && (
        <span className="flex h-full w-full items-center justify-center">
          <DocumentTextIcon className="h-10 w-10 portal-muted" aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
