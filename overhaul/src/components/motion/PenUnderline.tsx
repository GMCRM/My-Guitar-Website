'use client';

import { useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';

gsap.registerPlugin(ScrollTrigger);

/** A pen stroke that draws under a word when it scrolls into view. Best kept to one heading a page. */
export default function PenUnderline({ children }: { children: React.ReactNode }) {
  const scope = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        '.pen-stroke',
        { clipPath: 'inset(-20% 100% -20% 0%)' },
        {
          clipPath: 'inset(-20% 0% -20% 0%)',
          duration: 0.7,
          delay: 0.15,
          ease: 'power2.inOut',
          scrollTrigger: { trigger: scope.current, start: 'top 80%', once: true },
        }
      );
    },
    { scope }
  );

  return (
    <span ref={scope} className="relative inline-block">
      {children}
      <svg
        className="pen-stroke pointer-events-none absolute -bottom-[0.16em] left-[-2%] h-[0.22em] w-[104%] text-[#bc6a1b]"
        viewBox="0 0 200 16"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M2 10 C 30 4, 62 3, 98 6 S 168 11, 198 4 C 170 11, 130 12, 98 10 S 30 9, 2 10 Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
