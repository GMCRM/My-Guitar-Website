'use client';

import { useRef, useState } from 'react';
import { PlayIcon } from '@heroicons/react/24/solid';
import type { Performance } from '@/lib/showcase';
import { useSongPlayer } from '@/components/home/SongPlayer';
import LiteYouTube from './LiteYouTube';

/** One big player, with every other performance as a thumbnail to pick from. */
export default function PerformanceGallery({ performances }: { performances: Performance[] }) {
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLDivElement>(null);
  const { pause } = useSongPlayer();

  if (performances.length === 0) return null;
  const current = performances[selected];

  const play = () => {
    pause();
    setPlaying(true);
  };

  const choose = (index: number) => {
    pause();
    setSelected(index);
    setPlaying(true);
    player.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section id="performances" className="bg-[#1f1612] px-5 py-20 text-[#f3ead9] sm:px-10 lg:px-16 lg:py-28">
      <div className="mx-auto max-w-5xl">
        <h2 className="font-serif text-4xl font-semibold sm:text-5xl">Performances</h2>
        <p className="mt-3 max-w-xl text-lg text-[#cdbfa8]">
          {performances.length === 1 ? 'A live performance.' : `${performances.length} live performances. Pick one to watch.`}
        </p>

        <div ref={player} className="mt-10 scroll-mt-24">
          <LiteYouTube key={current.youtubeId} youtubeId={current.youtubeId} title={current.title} playing={playing} onPlay={play} />
          <h3 className="mt-5 font-serif text-2xl font-semibold sm:text-3xl">{current.title}</h3>
        </div>

        {performances.length > 1 && (
          <ul className="mt-12 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
            {performances.map((video, index) => {
              const isCurrent = index === selected;
              return (
                <li key={video.id}>
                  <button
                    type="button"
                    onClick={() => choose(index)}
                    aria-current={isCurrent ? 'true' : undefined}
                    className="group block w-full text-left"
                  >
                    <span
                      className={`relative block aspect-video overflow-hidden rounded-xl bg-black ring-2 ring-offset-2 ring-offset-[#1f1612] ${
                        isCurrent ? 'ring-[#d9a066]' : 'ring-transparent group-hover:ring-[#f3ead9]/40'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://img.youtube.com/vi/${video.youtubeId}/mqdefault.jpg`}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover opacity-80 group-hover:opacity-100"
                      />
                      {!isCurrent && (
                        <span className="absolute bottom-2 left-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ead9]/90 text-[#1f1612]">
                          <PlayIcon className="ml-0.5 h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className={`mt-3 block text-base font-semibold leading-snug ${isCurrent ? 'text-[#d9a066]' : ''}`}>
                      {video.title}
                      {isCurrent && <span className="sr-only"> (now showing)</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
