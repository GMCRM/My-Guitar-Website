'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ForwardIcon, PauseIcon, PlayIcon, XMarkIcon } from '@heroicons/react/24/solid';
import type { Song } from '@/lib/showcase';

/** What a video player on the page hands the bottom bar so the bar can drive it. */
export interface VideoControls {
  title: string;
  playing: boolean;
  /** Label for the queue position, e.g. "Video 2 of 5". */
  detail?: string;
  hasNext: boolean;
  toggle: () => void;
  next: () => void;
  seek: (seconds: number) => void;
  stop: () => void;
  /** Current time and length in seconds. */
  progress: () => { time: number; duration: number };
  /** Scrolls the video into view. */
  reveal: () => void;
}

interface PlayerState {
  songs: Song[];
  current: Song | null;
  playing: boolean;
  /** Plays the song, or pauses it if it's already playing. */
  toggle: (song: Song) => void;
  /** Pauses whatever song is playing (e.g. when a video starts). */
  pause: () => void;
  /** A video reports itself here while it's the thing playing; null to leave the bar. */
  setVideo: (video: VideoControls | null) => void;
}

const PlayerContext = createContext<PlayerState | null>(null);

export function useSongPlayer() {
  const value = useContext(PlayerContext);
  if (!value) throw new Error('useSongPlayer must be used inside SongPlayerProvider');
  return value;
}

const format = (seconds: number) =>
  Number.isFinite(seconds) && seconds > 0 ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00';

/**
 * One audio element for the whole page, so only one song plays at a time, and
 * one "now playing" bar at the bottom for whichever is playing: a song or a video.
 */
export function SongPlayerProvider({ songs, children }: { songs: Song[]; children: React.ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [current, setCurrent] = useState<Song | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState({ time: 0, duration: 0 });
  const [video, setVideoState] = useState<VideoControls | null>(null);
  const [videoProgress, setVideoProgress] = useState({ time: 0, duration: 0 });
  const [source, setSource] = useState<'song' | 'video' | null>(null);
  const videoRef = useRef<VideoControls | null>(null);

  const toggle = useCallback(
    (song: Song) => {
      const element = audio.current;
      if (!element) return;
      setSource('song');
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

  const setVideo = useCallback((next: VideoControls | null) => {
    videoRef.current = next;
    setVideoState(next);
    if (next?.playing) setSource('video');
    if (!next) setSource((s) => (s === 'video' ? null : s));
  }, []);

  const nextSong = () => {
    if (!current) return null;
    return songs[songs.findIndex((s) => s.id === current.id) + 1] ?? null;
  };

  const playNext = () => {
    const next = nextSong();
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

  // The YouTube player has no time events, so read its clock while the bar shows it.
  const showingVideo = source === 'video' && video !== null;
  useEffect(() => {
    if (!showingVideo) return;
    const read = () => {
      try {
        const p = videoRef.current?.progress();
        if (p) setVideoProgress(p);
      } catch {
        // The player isn't ready to report its time yet.
      }
    };
    read();
    const timer = window.setInterval(read, 500);
    return () => window.clearInterval(timer);
  }, [showingVideo, video?.title]);

  // Closing stops everything, so a paused song doesn't pop up in the video's place.
  const close = () => {
    if (showingVideo) videoRef.current?.stop();
    audio.current?.pause();
    setCurrent(null);
    setSource(null);
  };

  let bar: {
    title: string;
    detail?: string;
    playing: boolean;
    time: number;
    duration: number;
    onToggle: () => void;
    onSeek: (t: number) => void;
    onNext: (() => void) | null;
    onTitle?: () => void;
    kind: string;
  } | null = null;

  if (showingVideo && video) {
    bar = {
      title: video.title,
      detail: video.detail,
      playing: video.playing,
      time: videoProgress.time,
      duration: videoProgress.duration,
      onToggle: video.toggle,
      onSeek: (t) => {
        video.seek(t);
        setVideoProgress((p) => ({ ...p, time: t }));
      },
      onNext: video.hasNext ? video.next : null,
      onTitle: video.reveal,
      kind: 'video',
    };
  } else if (current) {
    const next = nextSong();
    bar = {
      title: current.title,
      playing,
      time: progress.time,
      duration: progress.duration,
      onToggle: () => toggle(current),
      onSeek: (t) => {
        if (audio.current) audio.current.currentTime = t;
      },
      onNext: next ? () => toggle(next) : null,
      kind: 'song',
    };
  }

  return (
    <PlayerContext.Provider value={{ songs, current, playing, toggle, pause, setVideo }}>
      {children}
      <audio ref={audio} preload="none" onEnded={playNext} />

      {bar && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#1f1612]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-[#f3ead9] backdrop-blur"
          role="region"
          aria-label="Now playing"
        >
          <div className="mx-auto flex max-w-3xl items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={bar.onToggle}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f3ead9] text-[#1f1612]"
              aria-label={bar.playing ? `Pause ${bar.kind}` : `Play ${bar.kind}`}
            >
              {bar.playing ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="ml-0.5 h-5 w-5" />}
            </button>
            <div className="min-w-0 flex-1">
              <p className="flex min-w-0 items-baseline gap-2 text-sm">
                {bar.onTitle ? (
                  <button type="button" onClick={bar.onTitle} className="truncate font-semibold hover:underline" title="Show the video">
                    {bar.title}
                  </button>
                ) : (
                  <span className="truncate font-semibold">{bar.title}</span>
                )}
                {bar.detail && <span className="hidden shrink-0 text-xs text-[#cdbfa8] sm:inline">{bar.detail}</span>}
              </p>
              <div className="mt-1 flex items-center gap-2 text-xs tabular-nums text-[#cdbfa8]">
                <span>{format(bar.time)}</span>
                <input
                  type="range"
                  min={0}
                  max={bar.duration || 0}
                  step={0.5}
                  value={Math.min(bar.time, bar.duration || 0)}
                  onChange={(e) => bar?.onSeek(Number(e.target.value))}
                  className="h-1 flex-1 cursor-pointer accent-[#d9a066]"
                  aria-label={`Position in ${bar.kind}`}
                />
                <span>{format(bar.duration)}</span>
              </div>
            </div>
            {bar.onNext && (
              <button
                type="button"
                onClick={bar.onNext}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#cdbfa8] hover:text-white"
                aria-label={`Next ${bar.kind}`}
              >
                <ForwardIcon className="h-5 w-5" />
              </button>
            )}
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
