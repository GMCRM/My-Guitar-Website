'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PlayIcon } from '@heroicons/react/24/solid';
import ArrowRelay from '@/components/motion/ArrowRelay';
import type { Performance } from '@/lib/showcase';

/**
 * One performance, shown as its thumbnail until played. YouTube's player only
 * loads on tap, which keeps the page fast.
 */
export default function FeaturedVideo({ performance, total }: { performance: Performance; total: number }) {
  const [playing, setPlaying] = useState(false);

  return (
    <section id="performance" className="bg-[#1f1612] px-5 py-20 text-[#f3ead9] sm:px-10 lg:px-16 lg:py-28">
      <div className="mx-auto max-w-5xl">
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
          {playing ? (
            <iframe
              className="absolute inset-0 h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${performance.youtubeId}?autoplay=1&rel=0`}
              title={performance.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="group absolute inset-0 h-full w-full"
              aria-label={`Play ${performance.title}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://img.youtube.com/vi/${performance.youtubeId}/hqdefault.jpg`}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover opacity-85 group-hover:opacity-100"
              />
              <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#f3ead9] text-[#1f1612] shadow-xl group-hover:scale-105">
                <PlayIcon className="ml-1 h-9 w-9" aria-hidden="true" />
              </span>
            </button>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-serif text-3xl font-semibold sm:text-4xl">{performance.title}</h2>
          {total > 1 && (
            <Link href="/music" className="relay inline-flex items-center gap-1.5 text-base font-semibold text-[#d9a066] underline-offset-4 hover:underline">
              All {total} performances
              <ArrowRelay />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
