'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ForwardIcon, PlayIcon } from '@heroicons/react/24/solid';
import type { Performance } from '@/lib/showcase';
import { useSongPlayer } from '@/components/home/SongPlayer';
import { tiltHandlers } from '@/lib/tilt';
import { loadYouTubeApi, type YouTubePlayer } from '@/lib/youtube';

/**
 * The performances as a queue: press play on any of them and, when it ends,
 * the next one starts by itself, through to the last.
 */
export default function PerformanceGallery({ performances }: { performances: Performance[] }) {
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [finished, setFinished] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);
  const [videoIsPlaying, setVideoIsPlaying] = useState(false);

  const section = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const loadedId = useRef<string | null>(null);
  const videoPlaying = useRef(false);
  const live = useRef({ index, autoNext, count: performances.length });
  live.current = { index, autoNext, count: performances.length };

  const { pause: pauseSong, playing: songPlaying, setVideo } = useSongPlayer();
  const playFromRef = useRef<(i: number) => void>(() => {});
  const pauseSongRef = useRef(pauseSong);
  pauseSongRef.current = pauseSong;

  const advance = useCallback(() => {
    const { index: current, autoNext: auto, count } = live.current;
    if (!auto) return;
    if (current + 1 < count) setIndex(current + 1);
    else setFinished(true);
  }, []);

  // Create the YouTube player the first time something is played.
  useEffect(() => {
    if (!started || fallback || player.current || !host.current) return;
    let cancelled = false;
    const mount = document.createElement('div');
    host.current.appendChild(mount);
    const first = performances[live.current.index];
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        loadedId.current = first.youtubeId;
        player.current = new YT.Player(mount, {
          videoId: first.youtubeId,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
          events: {
            onReady: (e) => {
              setReady(true);
              e.target.playVideo();
            },
            onStateChange: (e) => {
              videoPlaying.current = e.data === YT.PlayerState.PLAYING;
              // Buffering between videos counts as still playing, so the bar doesn't flicker.
              if (e.data !== YT.PlayerState.BUFFERING) setVideoIsPlaying(e.data === YT.PlayerState.PLAYING);
              if (e.data === YT.PlayerState.PLAYING) pauseSongRef.current();
              if (e.data === YT.PlayerState.ENDED) advance();
            },
            // A video that can't be embedded or was removed: move on rather than stall.
            onError: () => advance(),
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFallback(true);
      });
    return () => {
      cancelled = true;
    };
  }, [started, fallback, performances, advance]);

  // Switch videos inside the same player, which keeps autoplay allowed on phones.
  useEffect(() => {
    const video = performances[index];
    if (!video || !player.current || loadedId.current === video.youtubeId) return;
    loadedId.current = video.youtubeId;
    player.current.loadVideoById(video.youtubeId);
  }, [index, performances]);

  // A song started from the list pauses the video, and the other way round.
  useEffect(() => {
    if (songPlaying && videoPlaying.current) player.current?.pauseVideo();
  }, [songPlaying]);

  useEffect(
    () => () => {
      player.current?.destroy();
      player.current = null;
    },
    []
  );

  // Show the video in the page's "now playing" bar, so it can be paused,
  // skipped or scrubbed from anywhere on the page.
  const count = performances.length;
  const currentTitle = performances[index]?.title ?? '';
  useEffect(() => {
    if (!started || fallback || !ready || !player.current) {
      setVideo(null);
      return;
    }
    setVideo({
      title: currentTitle,
      playing: videoIsPlaying,
      detail: count > 1 ? `Video ${index + 1} of ${count}` : undefined,
      hasNext: index + 1 < count,
      toggle: () => {
        if (videoPlaying.current) player.current?.pauseVideo();
        else player.current?.playVideo();
      },
      next: () => playFromRef.current(index + 1),
      seek: (seconds) => player.current?.seekTo(seconds, true),
      stop: () => player.current?.pauseVideo(),
      progress: () => ({ time: player.current?.getCurrentTime() || 0, duration: player.current?.getDuration() || 0 }),
      reveal: () => section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    });
  }, [started, fallback, ready, videoIsPlaying, index, count, currentTitle, setVideo]);

  useEffect(() => () => setVideo(null), [setVideo]);

  if (performances.length === 0) return null;
  const current = performances[index];
  const next = performances[index + 1];

  const playFrom = (i: number, scroll = false) => {
    pauseSong();
    setFinished(false);
    setIndex(i);
    setStarted(true);
    // Choosing the video already loaded (e.g. after the queue finished) restarts it.
    if (player.current && loadedId.current === performances[i].youtubeId) player.current.loadVideoById(performances[i].youtubeId);
    if (scroll) section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  playFromRef.current = playFrom;

  return (
    <section id="performances" className="bg-[#1f1612] px-5 py-20 text-[#f3ead9] sm:px-10 lg:px-16 lg:py-28">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-4xl font-semibold sm:text-5xl">Performances</h2>
            <p className="mt-3 max-w-xl text-lg text-[#cdbfa8]">
              {performances.length === 1
                ? 'A live performance.'
                : `${performances.length} live performances. Press play and they’ll run one after another.`}
            </p>
          </div>
          {performances.length > 1 && !started && (
            <button
              type="button"
              onClick={() => playFrom(0, true)}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f3ead9] px-6 text-base font-semibold text-[#1f1612] hover:bg-white"
            >
              <PlayIcon className="h-5 w-5" aria-hidden="true" />
              Play all
            </button>
          )}
        </div>

        <div ref={section} className="mt-10 scroll-mt-24">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
            {started && !fallback && <div ref={host} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" />}
            {started && fallback && (
              <iframe
                key={current.youtubeId}
                className="absolute inset-0 h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${current.youtubeId}?autoplay=1&rel=0&playsinline=1`}
                title={current.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            )}
            {!started && (
              <button type="button" onClick={() => playFrom(index)} className="group absolute inset-0 h-full w-full" aria-label={`Play ${current.title}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://img.youtube.com/vi/${current.youtubeId}/hqdefault.jpg`}
                  alt=""
                  className="h-full w-full object-cover opacity-85 group-hover:opacity-100"
                />
                <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#f3ead9] text-[#1f1612] shadow-xl group-hover:scale-105">
                  <PlayIcon className="ml-1 h-9 w-9" aria-hidden="true" />
                </span>
              </button>
            )}
            {finished && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 text-center">
                <p className="font-serif text-2xl font-semibold">That’s all of them. Thanks for watching.</p>
                <button
                  type="button"
                  onClick={() => playFrom(0)}
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#f3ead9] px-6 text-base font-semibold text-[#1f1612]"
                >
                  <PlayIcon className="h-5 w-5" aria-hidden="true" />
                  Play again from the start
                </button>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-serif text-2xl font-semibold sm:text-3xl">{current.title}</h3>
              {performances.length > 1 && (
                <p className="mt-1 text-base text-[#cdbfa8]" aria-live="polite">
                  {index + 1} of {performances.length}
                  {next && autoNext && !fallback ? ` · Up next: ${next.title}` : ''}
                </p>
              )}
            </div>
            {performances.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoNext}
                  onClick={() => setAutoNext((on) => !on)}
                  disabled={fallback}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#f3ead9]/30 px-4 text-sm font-semibold disabled:opacity-50"
                >
                  <span className={`relative h-5 w-9 rounded-full transition-colors ${autoNext && !fallback ? 'bg-[#d9a066]' : 'bg-[#f3ead9]/25'}`} aria-hidden="true">
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${autoNext && !fallback ? 'left-[1.125rem]' : 'left-0.5'}`} />
                  </span>
                  Play next automatically
                </button>
                {next && (
                  <button
                    type="button"
                    onClick={() => playFrom(index + 1)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#f3ead9]/30 px-4 text-sm font-semibold hover:border-[#f3ead9]"
                  >
                    <ForwardIcon className="h-4 w-4" aria-hidden="true" />
                    Next
                  </button>
                )}
              </div>
            )}
          </div>
          {fallback && (
            <p className="mt-2 text-sm text-[#cdbfa8]">YouTube’s player controls didn’t load, so videos won’t move on by themselves. Use Next.</p>
          )}
        </div>

        {performances.length > 1 && (
          <ol className="mt-12 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
            {performances.map((video, i) => {
              const isCurrent = i === index;
              return (
                <li key={video.id}>
                  <button
                    type="button"
                    onClick={() => playFrom(i, true)}
                    aria-current={isCurrent ? 'true' : undefined}
                    className="tilt group block w-full text-left"
                    {...tiltHandlers}
                  >
                    <span
                      className={`tilt-card relative block aspect-video overflow-hidden rounded-xl bg-black ring-2 ring-offset-2 ring-offset-[#1f1612] ${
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
                      <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold tabular-nums">{i + 1}</span>
                      {isCurrent && started ? (
                        <span className="absolute bottom-2 left-2 rounded-full bg-[#d9a066] px-2.5 py-1 text-xs font-semibold text-[#1f1612]">Now playing</span>
                      ) : (
                        <span className="absolute bottom-2 left-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ead9]/90 text-[#1f1612]">
                          <PlayIcon className="ml-0.5 h-4 w-4" aria-hidden="true" />
                        </span>
                      )}
                    </span>
                    <span className={`mt-3 block text-base font-semibold leading-snug ${isCurrent ? 'text-[#d9a066]' : ''}`}>{video.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
