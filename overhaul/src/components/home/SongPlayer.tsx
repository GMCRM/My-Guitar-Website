'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { PauseIcon, PlayIcon, XMarkIcon } from '@heroicons/react/24/solid';
import type { Song } from '@/lib/showcase';

interface PlayerState {
  songs: Song[];
  current: Song | null;
  playing: boolean;
  /** Plays the song, or pauses it if it's already playing. */
  toggle: (song: Song) => void;
  /** Pauses whatever is playing (e.g. when a video starts). */
  pause: () => void;
}

const PlayerContext = createContext<PlayerState | null>(null);

export function useSongPlayer() {
  const value = useContext(PlayerContext);
  if (!value) throw new Error('useSongPlayer must be used inside SongPlayerProvider');
  return value;
}

/** One audio element for the whole page, so only one song plays at a time. */
export function SongPlayerProvider({ songs, children }: { songs: Song[]; children: React.ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [current, setCurrent] = useState<Song | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState({ time: 0, duration: 0 });

  const toggle = useCallback(
    (song: Song) => {
      const element = audio.current;
      if (!element) return;
      if (current?.id === song.id) {
        if (element.paused) element.play().catch(() => setPlaying(false));
        else element.pause();
        return;
      }
      setCurrent(song);
      element.src = song.url;
      element.play().catch(() => setPlaying(false));
    },
    [current]
  );

  const pause = useCallback(() => audio.current?.pause(), []);

  const playNext = () => {
    if (!current) return;
    const index = songs.findIndex((s) => s.id === current.id);
    const next = songs[index + 1];
    if (next) toggle(next);
  };

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    const onTime = () => setProgress({ time: element.currentTime, duration: element.duration || 0 });
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    element.addEventListener('timeupdate', onTime);
    element.addEventListener('loadedmetadata', onTime);
    element.addEventListener('play', onPlay);
    element.addEventListener('pause', onPause);
    return () => {
      element.removeEventListener('timeupdate', onTime);
      element.removeEventListener('loadedmetadata', onTime);
      element.removeEventListener('play', onPlay);
      element.removeEventListener('pause', onPause);
    };
  }, []);

  const close = () => {
    audio.current?.pause();
    setCurrent(null);
  };

  const format = (seconds: number) =>
    Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00';

  return (
    <PlayerContext.Provider value={{ songs, current, playing, toggle, pause }}>
      {children}
      <audio ref={audio} preload="none" onEnded={playNext} />

      {current && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#1f1612]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-[#f3ead9] backdrop-blur"
          role="region"
          aria-label="Now playing"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <button
              type="button"
              onClick={() => toggle(current)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f3ead9] text-[#1f1612]"
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="ml-0.5 h-5 w-5" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{current.title}</p>
              <div className="mt-1 flex items-center gap-2 text-xs tabular-nums text-[#cdbfa8]">
                <span>{format(progress.time)}</span>
                <input
                  type="range"
                  min={0}
                  max={progress.duration || 0}
                  step={0.5}
                  value={progress.time}
                  onChange={(e) => {
                    if (audio.current) audio.current.currentTime = Number(e.target.value);
                  }}
                  className="h-1 flex-1 cursor-pointer accent-[#d9a066]"
                  aria-label="Position in song"
                />
                <span>{format(progress.duration)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#cdbfa8] hover:text-white"
              aria-label="Stop and close player"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </PlayerContext.Provider>
  );
}
