'use client';

import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid';
import { useSongPlayer } from '@/components/home/SongPlayer';

/** Starts the first song, or pauses/resumes whatever is playing. */
export default function PlayAllButton() {
  const { songs, current, playing, toggle } = useSongPlayer();
  if (songs.length === 0) return null;
  const target = current ?? songs[0];
  return (
    <button
      type="button"
      onClick={() => toggle(target)}
      className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f3ead9] px-6 text-base font-semibold text-[#1f1612] hover:bg-white"
    >
      {playing ? <PauseIcon className="h-5 w-5" aria-hidden="true" /> : <PlayIcon className="h-5 w-5" aria-hidden="true" />}
      {playing ? 'Pause' : current ? 'Resume' : 'Play the songs'}
    </button>
  );
}
