'use client';

import { useRef, useState } from 'react';
import { ChevronDownIcon, PauseIcon, PlayIcon } from '@heroicons/react/24/solid';
import { gsap, useGSAP, prefersReducedMotion } from '@/lib/motion';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import PenUnderline from '@/components/motion/PenUnderline';
import { useSongPlayer } from './SongPlayer';

gsap.registerPlugin(ScrollTrigger);

/** How many songs show before "Show all". */
const COLLAPSED = 6;

/** Original songs, browsable by name, each playable in place. Compact so the videos aren't far below. */
export default function SongList() {
  const scope = useRef<HTMLElement>(null);
  const { songs, current, playing, toggle } = useSongPlayer();
  const [expanded, setExpanded] = useState(false);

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
  const currentIndex = current ? songs.findIndex((s) => s.id === current.id) : -1;
  // Keep the song that's playing visible even when the list is collapsed.
  const limit = expanded ? songs.length : Math.max(COLLAPSED, currentIndex + 1);
  const shown = songs.slice(0, limit);
  const hidden = songs.length - shown.length;

  return (
    <section ref={scope} id="songs" className="bg-[#f6f1e7] px-5 py-14 text-[#2b1d14] sm:px-10 lg:px-16 lg:py-20">
      <div className="mx-auto max-w-5xl">
        <h2 className="font-serif text-4xl font-semibold sm:text-5xl">
          Original <PenUnderline>songs</PenUnderline>
        </h2>
        <p className="mt-3 max-w-xl text-lg text-[#6b5a4a]">
          I&apos;ve written 25 songs, chords and lyrics. Here {songs.length === 1 ? 'is one' : `are ${songs.length}`} of them.
        </p>

        <ol className="mt-8 border-t border-[#e4dccb] md:columns-2 md:gap-x-10">
          {shown.map((song, index) => {
            const isCurrent = current?.id === song.id;
            const isPlaying = isCurrent && playing;
            return (
              <li key={song.id} className="song-row break-inside-avoid border-b border-[#e4dccb]">
                <button
                  type="button"
                  onClick={() => toggle(song)}
                  className={`group flex w-full items-center gap-3 py-2.5 text-left sm:gap-4 ${isCurrent ? 'text-[#8a4a12]' : ''}`}
                  aria-label={`${isPlaying ? 'Pause' : 'Play'} ${song.title}`}
                >
                  <span className="w-6 text-right text-sm tabular-nums text-[#6b5a4a]">{index + 1}</span>
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                      isCurrent ? 'bg-[#8a4a12] text-white' : 'bg-[#2b1d14] text-[#f6f1e7] group-hover:bg-[#8a4a12]'
                    }`}
                    aria-hidden="true"
                  >
                    {isPlaying ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="ml-0.5 h-5 w-5" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-base font-semibold sm:text-lg">{song.title}</span>
                  {isPlaying && <PlayingBars />}
                </button>
              </li>
            );
          })}
        </ol>

        {(hidden > 0 || (expanded && songs.length > COLLAPSED)) && (
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-[#2b1d14]/25 px-5 text-sm font-semibold hover:border-[#2b1d14]"
          >
            {expanded ? 'Show fewer' : `Show all ${songs.length} songs`}
            <ChevronDownIcon className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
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
