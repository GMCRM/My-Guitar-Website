'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowPathRoundedSquareIcon,
  ArrowTopRightOnSquareIcon,
  ArrowUturnLeftIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlayIcon,
} from '@heroicons/react/24/solid';
import { loadYouTubeApi, type YouTubePlayer } from '@/lib/youtube';

export interface LessonVideo {
  id: string;
  youtube_id: string;
  title?: string | null;
  description?: string | null;
  thumbnail_url?: string | null;
  created_at?: string | null;
}

const SPEEDS = [0.5, 0.75, 1];
const NEW_FOR_DAYS = 7;

function isNew(video: LessonVideo) {
  if (!video.created_at) return false;
  const added = new Date(video.created_at).getTime();
  return Number.isFinite(added) && Date.now() - added < NEW_FOR_DAYS * 86400000;
}

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Remembers, on this device, which videos the student has opened. */
function useWatched(studentId: string) {
  const key = `portal-watched-videos:${studentId}`;
  const [watched, setWatched] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setWatched(new Set(JSON.parse(localStorage.getItem(key) || '[]')));
    } catch {
      setWatched(new Set());
    }
  }, [key]);
  const mark = useCallback(
    (id: string) =>
      setWatched((prev) => {
        if (prev.has(id)) return prev;
        const next = new Set(prev).add(id);
        try {
          localStorage.setItem(key, JSON.stringify([...next]));
        } catch {
          // Storage full or blocked: the tick just won't be remembered.
        }
        return next;
      }),
    [key]
  );
  return { watched, mark };
}

/**
 * Lesson videos from the teacher: a player built for practising (slow down,
 * jump back, loop a section), the teacher's note, and the list of videos.
 */
export default function LessonVideos({ videos, studentId, viewingAsTeacher = false }: { videos: LessonVideo[]; studentId: string; viewingAsTeacher?: boolean }) {
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [ready, setReady] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const { watched, mark } = useWatched(studentId);

  const host = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const loadedId = useRef<string | null>(null);
  const creating = useRef(false);
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  const current = videos[Math.min(index, videos.length - 1)];

  // Keep the selection valid when the list changes (e.g. the teacher adds one).
  useEffect(() => {
    if (index >= videos.length && videos.length > 0) setIndex(0);
  }, [videos.length, index]);

  // A different student: start fresh.
  useEffect(() => {
    setIndex(0);
    setLoop({ a: null, b: null });
  }, [studentId]);

  // Create the player the first time a video is played.
  useEffect(() => {
    if (!started || fallback || player.current || creating.current || !host.current || !current) return;
    creating.current = true;
    const mount = document.createElement('div');
    host.current.appendChild(mount);
    loadYouTubeApi()
      .then((YT) => {
        loadedId.current = current.youtube_id;
        player.current = new YT.Player(mount, {
          videoId: current.youtube_id,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1 },
          events: {
            onReady: (e) => {
              setReady(true);
              e.target.setPlaybackRate?.(speedRef.current);
              e.target.playVideo();
            },
          },
        });
      })
      .catch(() => setFallback(true))
      .finally(() => {
        creating.current = false;
      });
  }, [started, fallback, current]);

  // Switch videos inside the same player.
  useEffect(() => {
    if (!current || !player.current || !ready || loadedId.current === current.youtube_id) return;
    loadedId.current = current.youtube_id;
    player.current.loadVideoById(current.youtube_id);
    window.setTimeout(() => player.current?.setPlaybackRate?.(speedRef.current), 400);
  }, [current, ready]);

  useEffect(() => {
    if (ready) player.current?.setPlaybackRate?.(speed);
  }, [speed, ready]);

  // Looping a section: jump back to A whenever playback passes B.
  useEffect(() => {
    if (!ready || loop.a === null || loop.b === null) return;
    const timer = window.setInterval(() => {
      const { a, b } = loopRef.current;
      const t = player.current?.getCurrentTime?.() ?? 0;
      if (a !== null && b !== null && t >= b) player.current?.seekTo(a, true);
    }, 200);
    return () => window.clearInterval(timer);
  }, [ready, loop.a, loop.b]);

  useEffect(
    () => () => {
      player.current?.destroy();
      player.current = null;
    },
    []
  );

  useEffect(() => {
    if (started && current && !viewingAsTeacher) mark(current.id);
  }, [started, current, mark, viewingAsTeacher]);

  if (!current) return null;

  const choose = (i: number, scroll = false) => {
    setIndex(i);
    setStarted(true);
    setLoop({ a: null, b: null });
    if (scroll) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const back = (seconds: number) => {
    const t = player.current?.getCurrentTime?.() ?? 0;
    player.current?.seekTo(Math.max(0, t - seconds), true);
  };

  const loopStep = () => {
    const t = player.current?.getCurrentTime?.() ?? 0;
    if (loop.a === null) setLoop({ a: t, b: null });
    else if (loop.b === null) {
      if (t <= loop.a + 0.5) return;
      setLoop({ a: loop.a, b: t });
      player.current?.seekTo(loop.a, true);
    } else setLoop({ a: null, b: null });
  };

  const loopLabel =
    loop.a === null ? 'Loop: set start' : loop.b === null ? `Loop from ${clock(loop.a)}: set end` : `Looping ${clock(loop.a)}–${clock(loop.b)} · Stop`;

  const title = current.title || 'Lesson video';
  const controls = started && ready && !fallback;

  return (
    <section aria-label="Videos" className="space-y-5">
      <div ref={top} className="portal-hero scroll-mt-24 overflow-hidden rounded-3xl">
        <div className="relative aspect-video bg-black">
          {started && !fallback && <div ref={host} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" />}
          {started && fallback && (
            <iframe
              key={current.youtube_id}
              className="absolute inset-0 h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${current.youtube_id}?autoplay=1&rel=0&playsinline=1`}
              title={title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          )}
          {!started && (
            <button type="button" onClick={() => choose(index)} className="group absolute inset-0 h-full w-full" aria-label={`Play ${title}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current.thumbnail_url || `https://img.youtube.com/vi/${current.youtube_id}/hqdefault.jpg`}
                alt=""
                className="h-full w-full object-cover opacity-85 group-hover:opacity-100"
              />
              <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[var(--portal-deep)] shadow-xl group-hover:scale-105 sm:h-20 sm:w-20">
                <PlayIcon className="ml-1 h-8 w-8 sm:h-9 sm:w-9" aria-hidden="true" />
              </span>
            </button>
          )}
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold leading-snug portal-hero-text sm:text-xl">{title}</h2>
              {videos.length > 1 && (
                <p className="mt-0.5 text-sm portal-hero-muted">
                  Video {index + 1} of {videos.length}
                </p>
              )}
            </div>
            {videos.length > 1 && (
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => choose(index - 1)}
                  disabled={index === 0}
                  aria-label="Previous video"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => choose(index + 1)}
                  disabled={index === videos.length - 1}
                  aria-label="Next video"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30"
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>

          {current.description && (
            <div className="mt-4 rounded-2xl bg-white/10 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide portal-hero-muted">Note from your teacher</p>
              <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed portal-hero-text">{current.description}</p>
            </div>
          )}

          {/* Practice controls: only once YouTube's player is running. */}
          {controls && (
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Practice controls">
              <div className="flex rounded-full bg-white/10 p-1" role="group" aria-label="Speed">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    aria-pressed={speed === s}
                    className={`min-h-9 rounded-full px-3 text-sm font-semibold tabular-nums ${speed === s ? 'bg-[var(--portal-leaf)] text-[#1d2412]' : 'portal-hero-text hover:bg-white/10'}`}
                  >
                    {s === 1 ? 'Normal' : `${s}×`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => back(5)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-4 text-sm font-semibold hover:bg-white/20"
              >
                <ArrowUturnLeftIcon className="h-4 w-4" aria-hidden="true" />
                Back 5s
              </button>
              <button
                type="button"
                onClick={loopStep}
                aria-pressed={loop.b !== null}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ${loop.a !== null ? 'bg-[var(--portal-leaf)] text-[#1d2412]' : 'bg-white/10 hover:bg-white/20'}`}
              >
                <ArrowPathRoundedSquareIcon className="h-4 w-4" aria-hidden="true" />
                {loopLabel}
              </button>
            </div>
          )}
          {controls && loop.a !== null && loop.b === null && (
            <p className="mt-2 text-sm portal-hero-muted">Let it play to where the tricky part ends, then tap again.</p>
          )}

          <a
            href={`https://www.youtube.com/watch?v=${current.youtube_id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1 text-sm portal-hero-muted hover:text-white hover:underline"
          >
            Open in YouTube
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {videos.length > 1 && (
        <div className="portal-card rounded-3xl p-3 sm:p-4">
          <h3 className="px-2 pb-2 pt-1 text-base font-semibold portal-ink">All your videos</h3>
          <ol className="space-y-1">
            {videos.map((video, i) => {
              const active = i === index;
              const seen = watched.has(video.id);
              return (
                <li key={video.id}>
                  <button
                    type="button"
                    onClick={() => choose(i, true)}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left ${active ? 'bg-[var(--portal-paper)] ring-2 ring-[var(--portal-forest)]' : 'hover:bg-[var(--portal-paper)]'}`}
                  >
                    <span className="relative block aspect-video w-28 shrink-0 overflow-hidden rounded-xl bg-black sm:w-36">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={video.thumbnail_url || `https://img.youtube.com/vi/${video.youtube_id}/mqdefault.jpg`}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      {active && started && (
                        <span className="absolute inset-x-0 bottom-0 bg-[var(--portal-forest)] py-0.5 text-center text-[11px] font-semibold text-white">Playing</span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[15px] font-semibold leading-snug portal-ink">{video.title || 'Lesson video'}</span>
                      {video.description && <span className="mt-0.5 line-clamp-1 text-sm portal-muted">{video.description}</span>}
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        {isNew(video) && !seen && (
                          <span className="rounded-full bg-[var(--portal-bark)] px-2 py-0.5 text-[11px] font-semibold text-white">New</span>
                        )}
                        {seen && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--portal-forest)]">
                            <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                            Watched
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
