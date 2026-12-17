'use client';

import { useRef } from 'react';
import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSongPlayer } from './SongPlayer';

gsap.registerPlugin(ScrollTrigger);

/** Original songs, browsable by name, each playable in place. */
export default function SongList() {
  const scope = useRef<HTMLElement>(null);
  const { songs, current, playing, toggle } = useSongPlayer();

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      ScrollTrigger.batch('.song-row', {
        start: 'top 92%',
        once: true,
        onEnter: (rows) => gsap.from(rows, { y: 18, opacity: 0, duration: 0.5, ease: 'power2.out', stagger: 0.06 }),
      });
    },
    { scope, dependencies: [songs.length] }
  );

  if (songs.length === 0) return null;

  return (
    <section ref={scope} id="songs" className="bg-[#f6f1e7] px-5 py-20 text-[#2b1d14] sm:px-10 lg:px-16 lg:py-28">
      <div className="mx-auto max-w-3xl">
        <h2 className="font-serif text-4xl font-semibold sm:text-5xl">Original songs</h2>
        <p className="mt-3 max-w-xl text-lg text-[#6b5a4a]">
          I&apos;ve written 25 songs, chords and lyrics. Here {songs.length === 1 ? 'is one' : `are ${songs.length}`} of them.
        </p>

        <ol className="mt-10 divide-y divide-[#e4dccb] border-y border-[#e4dccb]">
          {songs.map((song, index) => {
            const isCurrent = current?.id === song.id;
            const isPlaying = isCurrent && playing;
            return (
              <li key={song.id} className="song-row">
                <button
                  type="button"
                  onClick={() => toggle(song)}
                  className={`group flex w-full items-center gap-4 py-4 text-left sm:gap-6 ${isCurrent ? 'text-[#8a4a12]' : ''}`}
                  aria-label={`${isPlaying ? 'Pause' : 'Play'} ${song.title}`}
                >
                  <span className="w-6 text-right text-sm tabular-nums text-[#6b5a4a]">{index + 1}</span>
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                      isCurrent ? 'bg-[#8a4a12] text-white' : 'bg-[#2b1d14] text-[#f6f1e7] group-hover:bg-[#8a4a12]'
                    }`}
                    aria-hidden="true"
                  >
                    {isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="ml-0.5 h-5 w-5" />}
                  </span>
                  <span className="flex-1 text-lg font-semibold sm:text-xl">{song.title}</span>
                  {isPlaying && <PlayingBars />}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Three small bars that move while a song plays (still with reduced motion). */
function PlayingBars() {
  return (
    <span className="flex h-5 items-end gap-0.5" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1 origin-bottom rounded-sm bg-current motion-safe:animate-[playing_0.9s_ease-in-out_infinite]"
          style={{ height: '100%', animationDelay: `${i * 0.18}s`, transform: 'scaleY(0.5)' }}
        />
      ))}
    </span>
  );
}
