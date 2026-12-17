'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowDownTrayIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';
import PdfPages from './PdfPages';
import { displayName, getMaterialUrl, getPdf, materialKind, type Material } from './materialSource';

interface Props {
  materials: Material[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  studentId: string;
  /** Where the reader opens from and closes back to (the thumbnail). */
  getOriginRect: (index: number) => DOMRect | null;
  practice: { loggedToday: boolean; readOnly: boolean; onLog: () => void };
}

type Source =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'pdf'; pdf: PDFDocumentProxy }
  | { status: 'image'; url: string }
  | { status: 'other' };

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
const PAD_X = 8;
const PAD_TOP = 64;
const PAD_BOTTOM = 128;
/** Auto-scroll speeds in pixels per second; 0 is off. */
const SCROLL_SPEEDS = [0, 12, 22, 35, 55];

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export default function MaterialReader({
  materials,
  index,
  onIndexChange,
  onClose,
  studentId,
  getOriginRect,
  practice,
}: Props) {
  const material = materials[index];
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const topBar = useRef<HTMLDivElement>(null);

  const [source, setSource] = useState<Source>({ status: 'loading' });
  const [viewWidth, setViewWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [chrome, setChrome] = useState(true);
  const [speedIndex, setSpeedIndex] = useState(0);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [attempt, setAttempt] = useState(0);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const pendingScroll = useRef<{ left: number; top: number } | null>(null);
  const closing = useRef(false);

  const baseWidth = Math.max(0, viewWidth - PAD_X * 2);
  const contentWidth = baseWidth * zoom;
  const hasPrevious = index > 0;
  const hasNext = index < materials.length - 1;

  // ----- Load the file -----
  useEffect(() => {
    let cancelled = false;
    setSource({ status: 'loading' });
    setZoom(1);
    setSpeedIndex(0);
    if (scroller.current) scroller.current.scrollTo({ top: 0, left: 0 });

    const kind = materialKind(material);
    (async () => {
      try {
        if (kind === 'pdf') {
          const pdf = await getPdf(material, studentId);
          if (!cancelled) setSource({ status: 'pdf', pdf });
        } else if (kind === 'image') {
          const url = await getMaterialUrl(material, studentId);
          if (!cancelled) setSource({ status: 'image', url });
        } else if (!cancelled) {
          setSource({ status: 'other' });
        }
      } catch {
        if (!cancelled) setSource({ status: 'error', message: "This file couldn't be opened. Check your connection and try again." });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [material, studentId, attempt]);

  // ----- Size, scroll lock, screen wake lock, focus -----
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    setScrollEl(element);
    const measure = () => setViewWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();

    // Keep the screen on while reading music on a stand.
    type WakeLock = { release: () => Promise<void> };
    let lock: WakeLock | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLock> } };
    const requestLock = () => {
      if (document.visibilityState !== 'visible' || !nav.wakeLock) return;
      nav.wakeLock
        .request('screen')
        .then((l) => {
          lock = l;
        })
        .catch(() => {});
    };
    requestLock();
    document.addEventListener('visibilitychange', requestLock);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('visibilitychange', requestLock);
      lock?.release().catch(() => {});
      previousFocus?.focus?.();
    };
  }, []);

  // ----- Zoom, keeping the point under the finger in place -----
  const zoomAt = useCallback((next: number, clientX: number, clientY: number, from = zoomRef.current) => {
    const element = scroller.current;
    const target = clampZoom(next);
    if (!element || Math.abs(target - from) < 0.01) {
      setZoom(target);
      return;
    }
    const rect = element.getBoundingClientRect();
    const fx = clientX - rect.left;
    const fy = clientY - rect.top;
    const ratio = target / from;
    pendingScroll.current = {
      left: (element.scrollLeft + fx - PAD_X) * ratio + PAD_X - fx,
      top: (element.scrollTop + fy - PAD_TOP) * ratio + PAD_TOP - fy,
    };
    setZoom(target);
  }, []);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && pendingScroll.current) {
      element.scrollLeft = pendingScroll.current.left;
      element.scrollTop = pendingScroll.current.top;
      pendingScroll.current = null;
    }
  }, [zoom]);

  const zoomFromCenter = (next: number) => {
    const rect = scroller.current?.getBoundingClientRect();
    if (!rect) return setZoom(clampZoom(next));
    zoomAt(next, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  // ----- Page turning -----
  const pageTops = () => {
    const element = content.current;
    if (!element) return [0];
    const pages = Array.from(element.querySelectorAll<HTMLElement>('[data-page-top]'));
    return pages.length ? pages.map((p) => p.offsetTop) : [0];
  };

  // Turned pages sit just below the top bar.
  const turnOffset = () => (topBar.current?.offsetHeight ?? PAD_TOP) + 4;

  const scrollToY = (top: number) => {
    scroller.current?.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const nextPage = () => {
    const element = scroller.current;
    if (!element) return;
    const current = element.scrollTop;
    const atBottom = current + element.clientHeight >= element.scrollHeight - 4;
    if (atBottom) {
      if (hasNext) onIndexChange(index + 1);
      return;
    }
    // A page is "turned to" when its top sits just under the top bar.
    const nextTop = pageTops()
      .map((top) => top - turnOffset())
      .find((top) => top > current + 4);
    const screenful = current + element.clientHeight * 0.85;
    scrollToY(nextTop !== undefined ? Math.min(nextTop, screenful) : screenful);
  };

  const previousPage = () => {
    const element = scroller.current;
    if (!element) return;
    const current = element.scrollTop;
    if (current <= 4) {
      if (hasPrevious) onIndexChange(index - 1);
      return;
    }
    const tops = pageTops()
      .map((top) => top - turnOffset())
      .filter((top) => top < current - 4);
    const previousTop = tops.length ? tops[tops.length - 1] : 0;
    const screenful = current - element.clientHeight * 0.85;
    scrollToY(Math.max(previousTop, screenful, 0));
  };

  // ----- Touch: pinch to zoom and swipe between files -----
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;

    let pinch: { distance: number; zoom: number; x: number; y: number; scale: number } | null = null;
    let swipe: { x: number; y: number; time: number } | null = null;

    const distance = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        event.preventDefault();
        swipe = null;
        pinch = {
          distance: distance(event.touches),
          zoom: zoomRef.current,
          x: (event.touches[0].clientX + event.touches[1].clientX) / 2,
          y: (event.touches[0].clientY + event.touches[1].clientY) / 2,
          scale: 1,
        };
        const rect = element.getBoundingClientRect();
        if (content.current) {
          content.current.style.transformOrigin = `${element.scrollLeft + pinch.x - rect.left - PAD_X}px ${
            element.scrollTop + pinch.y - rect.top - PAD_TOP
          }px`;
        }
      } else if (event.touches.length === 1) {
        swipe = { x: event.touches[0].clientX, y: event.touches[0].clientY, time: Date.now() };
      }
    };

    const onMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const wanted = clampZoom(pinch.zoom * (distance(event.touches) / pinch.distance));
      pinch.scale = wanted / pinch.zoom;
      if (content.current) content.current.style.transform = `scale(${pinch.scale})`;
    };

    const onEnd = (event: TouchEvent) => {
      if (pinch && event.touches.length < 2) {
        const { zoom: from, scale, x, y } = pinch;
        pinch = null;
        if (content.current) content.current.style.transform = '';
        zoomAt(from * scale, x, y, from);
        return;
      }
      if (swipe && event.changedTouches.length === 1 && zoomRef.current <= 1.01) {
        const dx = event.changedTouches[0].clientX - swipe.x;
        const dy = event.changedTouches[0].clientY - swipe.y;
        const quick = Date.now() - swipe.time < 600;
        if (quick && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) {
          if (dx < 0 && hasNext) onIndexChange(index + 1);
          if (dx > 0 && hasPrevious) onIndexChange(index - 1);
        }
      }
      swipe = null;
    };

    // Stops Safari zooming the whole page instead of the music.
    const stopGesture = (event: Event) => event.preventDefault();

    element.addEventListener('touchstart', onStart, { passive: false });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    element.addEventListener('gesturestart', stopGesture);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
      element.removeEventListener('gesturestart', stopGesture);
    };
  }, [zoomAt, index, hasNext, hasPrevious, onIndexChange]);

  // ----- Taps: edges turn pages, double tap zooms, middle shows/hides controls -----
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const tapTimer = useRef<number | null>(null);

  const onTap = (event: React.MouseEvent) => {
    const element = scroller.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const relativeX = (event.clientX - rect.left) / rect.width;

    if (zoomRef.current <= 1.01 && relativeX < 0.22) return previousPage();
    if (zoomRef.current <= 1.01 && relativeX > 0.78) return nextPage();

    const now = Date.now();
    const previous = lastTap.current;
    if (previous && now - previous.time < 300 && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 40) {
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
      lastTap.current = null;
      zoomAt(zoomRef.current > 1.01 ? 1 : DOUBLE_TAP_ZOOM, event.clientX, event.clientY);
      return;
    }
    lastTap.current = { time: now, x: event.clientX, y: event.clientY };
    tapTimer.current = window.setTimeout(() => setChrome((c) => !c), 300);
  };

  useEffect(() => () => {
    if (tapTimer.current) window.clearTimeout(tapTimer.current);
  }, []);

  // ----- Auto-scroll for long tabs -----
  useEffect(() => {
    const speed = SCROLL_SPEEDS[speedIndex];
    const element = scroller.current;
    if (!speed || !element) return;
    let frame = 0;
    let last = performance.now();
    let position = element.scrollTop;
    const step = (now: number) => {
      if (Math.abs(element.scrollTop - position) > 2) position = element.scrollTop; // the reader scrolled by hand
      position += (speed * (now - last)) / 1000;
      last = now;
      element.scrollTop = position;
      if (element.scrollTop + element.clientHeight >= element.scrollHeight - 1) {
        setSpeedIndex(0);
        return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [speedIndex, index]);

  // ----- Open from and close back to the thumbnail -----
  const insetFor = (rect: DOMRect | null) =>
    rect
      ? `inset(${rect.top}px ${window.innerWidth - rect.right}px ${window.innerHeight - rect.bottom}px ${rect.left}px round 16px)`
      : null;

  useGSAP(
    () => {
      const from = insetFor(getOriginRect(index));
      if (!from || prefersReducedMotion()) return;
      gsap.fromTo(
        root.current,
        { clipPath: from },
        { clipPath: 'inset(0px 0px 0px 0px round 0px)', duration: 0.45, ease: 'power3.inOut', clearProps: 'clipPath' }
      );
    },
    { scope: root }
  );

  const { contextSafe } = useGSAP({ scope: root });
  const close = contextSafe(() => {
    if (closing.current) return;
    closing.current = true;
    setSpeedIndex(0);
    const to = insetFor(getOriginRect(index));
    if (!to || prefersReducedMotion()) return onClose();
    gsap.to(root.current, { clipPath: to, duration: 0.35, ease: 'power3.inOut', onComplete: onClose });
  });

  // ----- Keyboard -----
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'ArrowRight' || event.key === 'PageDown') nextPage();
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') previousPage();
      else if (event.key === '+' || event.key === '=') zoomFromCenter(zoomRef.current + 0.5);
      else if (event.key === '-') zoomFromCenter(zoomRef.current - 0.5);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const download = async () => {
    try {
      window.location.href = await getMaterialUrl(material, studentId, true);
    } catch {
      setSource({ status: 'error', message: "The download couldn't start. Check your connection and try again." });
    }
  };

  const chromeClass = chrome ? 'opacity-100 translate-y-0' : 'pointer-events-none opacity-0';
  const barButton =
    'flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-white hover:bg-white/15 disabled:opacity-35';

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[60] bg-[#1c1b18] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={displayName(material)}
    >
      <div
        ref={scroller}
        onClick={onTap}
        className="absolute inset-0 overflow-auto overscroll-contain"
        style={{ touchAction: 'pan-x pan-y' }}
      >
        <div
          ref={content}
          className="mx-auto"
          style={{
            width: contentWidth || '100%',
            paddingTop: PAD_TOP,
            paddingBottom: PAD_BOTTOM,
            boxSizing: 'content-box',
            paddingLeft: PAD_X,
            paddingRight: PAD_X,
          }}
        >
          {source.status === 'loading' && (
            <div className="mx-auto mt-10 flex aspect-[8.5/11] w-full animate-pulse items-center justify-center rounded bg-white/10 text-white/80">
              Opening…
            </div>
          )}
          {source.status === 'error' && (
            <div className="mx-auto mt-16 max-w-sm rounded-2xl bg-white p-6 text-center text-stone-800">
              <p>{source.message}</p>
              <button
                type="button"
                className="mt-4 rounded-xl bg-[#535925] px-5 py-3 font-semibold text-white"
                onClick={(e) => {
                  e.stopPropagation();
                  setAttempt((a) => a + 1);
                }}
              >
                Try again
              </button>
            </div>
          )}
          {source.status === 'other' && (
            <div className="mx-auto mt-16 max-w-sm rounded-2xl bg-white p-6 text-center text-stone-800">
              <p className="font-semibold">{displayName(material)}</p>
              <p className="mt-2 text-sm text-stone-600">This file type can&apos;t be shown here. Download it to open it.</p>
            </div>
          )}
          {source.status === 'image' && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              data-page-top
              src={source.url}
              alt={displayName(material)}
              draggable={false}
              className="block h-auto w-full select-none bg-white shadow-[0_2px_12px_rgba(0,0,0,0.35)]"
            />
          )}
          {source.status === 'pdf' && contentWidth > 0 && (
            <PdfPages pdf={source.pdf} width={contentWidth} scroller={scrollEl} />
          )}
        </div>
      </div>

      {/* Top bar */}
      <div
        ref={topBar}
        className={`absolute inset-x-0 top-0 flex items-center gap-2 bg-[#1c1b18] px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] shadow-[0_1px_0_rgba(255,255,255,0.08)] transition-opacity duration-200 ${chromeClass}`}
      >
        <button ref={closeButton} type="button" onClick={close} className={barButton} aria-label="Close">
          <XMarkIcon className="h-6 w-6" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">{displayName(material)}</p>
          {materials.length > 1 && (
            <p className="text-xs text-white/75">
              {index + 1} of {materials.length}
            </p>
          )}
        </div>
        <button type="button" onClick={download} className={barButton} aria-label="Download">
          <ArrowDownTrayIcon className="h-6 w-6" />
        </button>
      </div>

      {/* Bottom bar */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-[#1c1b18] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-1px_0_rgba(255,255,255,0.08)] transition-opacity duration-200 ${chromeClass}`}
      >
        <div className="mx-auto flex max-w-xl items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onIndexChange(index - 1)}
            disabled={!hasPrevious}
            className={barButton}
            aria-label="Previous file"
          >
            <ChevronLeftIcon className="h-6 w-6" />
          </button>

          <div className="flex items-center gap-1">
            <button type="button" onClick={() => zoomFromCenter(zoom - 0.5)} disabled={zoom <= MIN_ZOOM} className={barButton} aria-label="Zoom out">
              <MagnifyingGlassMinusIcon className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => zoomFromCenter(1)}
              className="h-11 min-w-14 rounded-full px-2 text-sm font-semibold tabular-nums hover:bg-white/15"
              aria-label="Fit to width"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={() => zoomFromCenter(zoom + 0.5)} disabled={zoom >= MAX_ZOOM} className={barButton} aria-label="Zoom in">
              <MagnifyingGlassPlusIcon className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => setSpeedIndex((s) => (s + 1) % SCROLL_SPEEDS.length)}
              className={`h-11 rounded-full px-3 text-sm font-semibold ${speedIndex ? 'bg-white text-stone-900' : 'hover:bg-white/15'}`}
              aria-label={speedIndex ? `Auto-scroll speed ${speedIndex}. Tap to change.` : 'Start auto-scroll'}
            >
              {speedIndex ? `Scroll ${speedIndex}` : 'Auto-scroll'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onIndexChange(index + 1)}
            disabled={!hasNext}
            className={barButton}
            aria-label="Next file"
          >
            <ChevronRightIcon className="h-6 w-6" />
          </button>
        </div>

        {!practice.readOnly && (
          <div className="mx-auto mt-2 flex max-w-xl justify-center">
            {practice.loggedToday ? (
              <p className="flex h-10 items-center gap-2 text-sm font-medium text-[#d9e4c8]" role="status">
                <CheckIcon className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" /> Practice logged today
              </p>
            ) : (
              <button
                type="button"
                onClick={practice.onLog}
                className="h-10 rounded-full bg-[#87aa6a] px-5 text-sm font-semibold text-[#1d2412]"
              >
                Log today&apos;s practice
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
