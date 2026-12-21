'use client';

import { useRef } from 'react';
import { PlayIcon, PauseIcon } from '@heroicons/react/24/solid';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';
import { useSongPlayer } from './SongPlayer';

/** The opening: the guitar, the name, and a way to hear it straight away. */
export default function HomeHero({ hasVideo }: { hasVideo: boolean }) {
  const scope = useRef<HTMLElement>(null);
  const { songs, current, playing, toggle } = useSongPlayer();
  const first = songs[0];
  const isFirstPlaying = playing && current?.id === first?.id;

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap.from('.hero-photo', { scale: 1.08, duration: 1.8, ease: 'power2.out' });
      gsap.from('.hero-line', { y: 28, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.12, delay: 0.15 });
    },
    { scope }
  );

  return (
    <section ref={scope} className="relative isolate overflow-hidden bg-[#1f1612] text-[#f3ead9] lg:grid lg:min-h-[calc(100svh-65px)] lg:grid-cols-[1.05fr_1fr]">
      {/* Photo: full-bleed behind the words on phones, its own column on wide screens */}
      <div className="absolute inset-0 -z-10 lg:relative lg:inset-auto lg:z-0 lg:order-2">
        <picture>
          <source
            type="image/webp"
            srcSet="/images/guitar-720.webp 720w, /images/guitar-1200.webp 1200w, /images/guitar-1800.webp 1800w"
            sizes="(min-width: 1024px) 50vw, 100vw"
          />
          <img
            src="/images/guitar-1200.jpg"
            alt="Matai's acoustic guitar leaning against a leather couch"
            className="hero-photo h-full w-full object-cover object-[50%_60%]"
            fetchPriority="high"
          />
        </picture>
        <div className="absolute inset-0 bg-gradient-to-t from-[#1f1612] via-[#1f1612]/70 to-[#1f1612]/10 lg:bg-gradient-to-r lg:from-[#1f1612] lg:via-transparent lg:to-transparent" />
      </div>

      <div className="flex min-h-[calc(100svh-65px)] flex-col justify-end px-5 pb-12 pt-32 sm:px-10 lg:order-1 lg:min-h-0 lg:justify-center lg:px-16 lg:py-24">
        <p className="hero-line text-base text-[#cdbfa8]">Chief&apos;s Music</p>
        <h1 className="hero-line mt-2 font-serif text-6xl font-semibold leading-[0.95] sm:text-7xl lg:text-8xl">
          Matai Cross
        </h1>
        <p className="hero-line mt-5 max-w-md text-lg leading-relaxed text-[#e8dcc6] sm:text-xl">
          Acoustic guitarist and songwriter. Fingerstyle and strumming, with vocals.
        </p>

        <div className="hero-line mt-8 flex flex-wrap items-center gap-3">
          {first && (
            <button
              type="button"
              onClick={() => toggle(first)}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f3ead9] px-6 text-base font-semibold text-[#1f1612] hover:bg-white"
            >
              {isFirstPlaying ? <PauseIcon className="h-5 w-5" aria-hidden="true" /> : <PlayIcon className="h-5 w-5" aria-hidden="true" />}
              {isFirstPlaying ? 'Pause' : 'Listen'}
              <span className="sr-only">: {first.title}</span>
            </button>
          )}
          {hasVideo && (
            <a
              href="#performance"
              className={`inline-flex min-h-12 items-center rounded-full px-6 text-base font-semibold ${
                first
                  ? 'square-fill border border-[#f3ead9]/40 text-[#f3ead9] hover:border-[#f3ead9]'
                  : 'bg-[#f3ead9] text-[#1f1612] hover:bg-white'
              }`}
            >
              Watch a performance
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
