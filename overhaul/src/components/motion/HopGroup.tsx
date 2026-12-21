'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

interface Props extends React.HTMLAttributes<HTMLDivElement> {
  /** Changes whenever the selection does. */
  activeKey: string;
  /** Color and corner radius of the moving highlight. */
  pillClassName: string;
}

/** A little longer than the .hop-pill transition in globals.css. */
const SLIDE_MS = 320;

/**
 * A row (or grid) of choices whose highlight slides to the newly chosen one.
 * Mark the chosen child with data-hop-active="true" and wrap each child's
 * content in <span className="hop-content"> so it sits above the highlight.
 * Until the highlight is placed, the chosen child shows its own background.
 */
export default function HopGroup({ activeKey, pillClassName, className = '', children, ...rest }: Props) {
  const group = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const slidingUntil = useRef(0);

  const place = (slide: boolean) => {
    const box = group.current;
    const mark = pill.current;
    const target = box?.querySelector<HTMLElement>('[data-hop-active="true"]');
    if (!box || !mark || !target) return;
    if (!slide) mark.style.transition = 'none';
    mark.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
    mark.style.width = `${target.offsetWidth}px`;
    mark.style.height = `${target.offsetHeight}px`;
    box.dataset.hopReady = 'true';
    if (!slide) {
      void mark.offsetWidth; // apply the jump before transitions come back
      mark.style.transition = '';
    }
  };

  useIsoLayoutEffect(() => {
    if (placed.current) slidingUntil.current = performance.now() + SLIDE_MS;
    place(placed.current);
    placed.current = true;
  }, [activeKey]);

  // Wrapping, rotation and late-loading fonts all move the choices.
  useEffect(() => {
    const box = group.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    let first = true;
    const observer = new ResizeObserver(() => {
      if (first) first = false;
      // Mid-slide (new content can add a scrollbar), steer rather than jump.
      else place(performance.now() < slidingUntil.current);
    });
    observer.observe(box);
    box.querySelectorAll('[data-hop-active]').forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={group} className={`hop-group ${className}`} {...rest}>
      <span ref={pill} className={`hop-pill ${pillClassName}`} aria-hidden="true" />
      {children}
    </div>
  );
}
