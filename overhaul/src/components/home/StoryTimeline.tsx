'use client';

import { useRef } from 'react';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

// Facts from Matai's own About text. Edit here to change the story.
const MOMENTS = [
  { when: 'Age 8', what: 'Picked up the guitar for the first time.' },
  { when: '25 songs', what: 'Wrote 25 original songs, chords and lyrics, playing both fingerstyle and strumming.' },
  { when: 'Washington, D.C.', what: 'Served an LDS mission in Washington, D.C.' },
  {
    when: 'Today',
    what: 'Teaching and performing, helping students find their own musical voice while building real technique.',
  },
];

/** The story, with a string that draws down the page as you scroll. */
export default function StoryTimeline() {
  const scope = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        '.story-string',
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          scrollTrigger: { trigger: '.story-list', start: 'top 75%', end: 'bottom 60%', scrub: 0.6 },
        }
      );
      gsap.utils.toArray<HTMLElement>('.story-moment').forEach((moment) => {
        gsap.from(moment, {
          opacity: 0.25,
          x: 12,
          duration: 0.6,
          ease: 'power2.out',
          scrollTrigger: { trigger: moment, start: 'top 70%', toggleActions: 'play none none reverse' },
        });
        gsap.from(moment.querySelector('.story-dot'), {
          scale: 0.4,
          backgroundColor: '#e4dccb',
          duration: 0.4,
          ease: 'back.out(3)',
          scrollTrigger: { trigger: moment, start: 'top 70%', toggleActions: 'play none none reverse' },
        });
      });
    },
    { scope }
  );

  return (
    <section ref={scope} className="bg-[#f6f1e7] px-5 py-20 text-[#2b1d14] sm:px-10 lg:px-16 lg:py-28">
      <div className="mx-auto grid max-w-5xl gap-12 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="font-serif text-4xl font-semibold sm:text-5xl">How I got here</h2>
          <p className="mt-4 max-w-sm text-lg text-[#6b5a4a]">
            Music has been part of my life since I was a kid. Now I get to pass it on.
          </p>
        </div>

        <ol className="story-list relative pl-10">
          <span className="absolute bottom-2 left-[11px] top-2 w-0.5 bg-[#e4dccb]" aria-hidden="true" />
          <span
            className="story-string absolute bottom-2 left-[11px] top-2 w-0.5 origin-top bg-[#8a4a12]"
            aria-hidden="true"
          />
          {MOMENTS.map((moment) => (
            <li key={moment.when} className="story-moment relative pb-12 last:pb-0">
              <span
                className="story-dot absolute -left-10 top-1.5 h-6 w-6 rounded-full border-4 border-[#f6f1e7] bg-[#8a4a12]"
                aria-hidden="true"
              />
              <h3 className="text-2xl font-semibold">{moment.when}</h3>
              <p className="mt-2 text-lg leading-relaxed text-[#4a3b2f]">{moment.what}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
