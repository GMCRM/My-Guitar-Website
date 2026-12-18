'use client';

import { apiFetch } from '@/lib/apiFetch';
import React, { useState, useEffect, useRef } from 'react';
import {
  SpeakerWaveIcon,
  MusicalNoteIcon,
  PlayIcon,
  StopIcon,
} from '@heroicons/react/24/outline';
import type { BackingTrack, StrummingPattern, MusicalKey } from '@/lib/types/practice';
import { backingTrackYouTubeId } from '@/lib/backingTrack';
import { loadYouTubeApi, type YouTubePlayer } from '@/lib/youtube';

interface Props {
  userId: string;
}

export default function GuitarPractice({ userId }: Props) {
  const [tracks, setTracks] = useState<BackingTrack[]>([]);
  const [patterns, setPatterns] = useState<StrummingPattern[]>([]);
  const [keys, setKeys] = useState<MusicalKey[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedTrack, setSelectedTrack] = useState<BackingTrack | null>(null);
  const [selectedKey, setSelectedKey] = useState<MusicalKey | null>(null);
  const [selectedPattern, setSelectedPattern] = useState<StrummingPattern | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  // Playback speed, 0.5 to 1.5. Pitch stays the same.
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  speedRef.current = speed;
  // What the track is really playing at (some tracks only change speed in steps).
  const [actualSpeed, setActualSpeed] = useState(1);

  const audioRef = useRef<HTMLAudioElement>(null);

  // YouTube backing tracks play through YouTube's own player, shown small.
  const ytId = selectedTrack ? backingTrackYouTubeId(selectedTrack.audio_url) : null;
  const ytHost = useRef<HTMLDivElement>(null);
  const ytPlayer = useRef<YouTubePlayer | null>(null);
  const ytReady = useRef(false);
  const ytLoaded = useRef<string | null>(null);
  const playWhenReady = useRef(false);
  const [ytError, setYtError] = useState('');

  // YouTube's player takes the speeds it offers; use the nearest one.
  const applyYouTubeSpeed = (player: YouTubePlayer, rate: number) => {
    const rates = player.getAvailablePlaybackRates?.() || [];
    const nearest = rates.length > 1 ? rates.reduce((a, b) => (Math.abs(b - rate) < Math.abs(a - rate) ? b : a)) : rate;
    player.setPlaybackRate?.(nearest);
    window.setTimeout(() => setActualSpeed(player.getPlaybackRate?.() ?? nearest), 250);
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.preservesPitch = true;
      audio.playbackRate = speed;
    }
    if (ytPlayer.current && ytReady.current) applyYouTubeSpeed(ytPlayer.current, speed);
    else setActualSpeed(speed);
  }, [speed]);

  useEffect(() => {
    if (!ytId) {
      // Back to an audio file: remove the YouTube player.
      ytPlayer.current?.destroy();
      ytPlayer.current = null;
      ytReady.current = false;
      ytLoaded.current = null;
      if (ytHost.current) ytHost.current.innerHTML = '';
      return;
    }
    setYtError('');
    if (ytPlayer.current) {
      if (ytLoaded.current !== ytId && ytReady.current) {
        ytLoaded.current = ytId;
        ytPlayer.current.cueVideoById?.(ytId);
        const p = ytPlayer.current;
        window.setTimeout(() => applyYouTubeSpeed(p, speedRef.current), 300);
      }
      return;
    }
    if (!ytHost.current) return;
    const mount = document.createElement('div');
    ytHost.current.innerHTML = '';
    ytHost.current.appendChild(mount);
    let cancelled = false;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        ytLoaded.current = ytId;
        ytPlayer.current = new YT.Player(mount, {
          videoId: ytId,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 0, rel: 0, playsinline: 1, modestbranding: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3 },
          events: {
            onReady: (e) => {
              applyYouTubeSpeed(e.target, speedRef.current);
              ytReady.current = true;
              if (playWhenReady.current) e.target.playVideo();
            },
            onStateChange: (e) => {
              if (e.data === YT.PlayerState.PLAYING) setIsPlaying(true);
              else if (e.data === YT.PlayerState.PAUSED) setIsPlaying(false);
              else if (e.data === YT.PlayerState.ENDED) {
                // Backing tracks loop.
                e.target.seekTo(0, true);
                e.target.playVideo();
              }
            },
            onError: () => {
              setIsPlaying(false);
              setYtError("This track can't be played right now. Ask your teacher for another one.");
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) setYtError("This track didn't load. Check your connection and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [ytId]);

  useEffect(
    () => () => {
      ytPlayer.current?.destroy();
      ytPlayer.current = null;
    },
    []
  );

  useEffect(() => {
    loadPracticeData();
  }, [userId]);

  const loadPracticeData = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/student/practice?studentId=${userId}`);
      const json = await res.json();
      if (json.success) {
        setTracks(json.data.tracks);
        setPatterns(json.data.patterns);
        setKeys(json.data.keys);
      }
    } catch (err) {
      console.error('Failed to load practice data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTrack = (track: BackingTrack) => {
    // Tracks that change speed in 25% steps: keep the chosen speed on a step.
    if (backingTrackYouTubeId(track.audio_url)) setSpeed((s) => Math.min(1.5, Math.max(0.5, Math.round(s * 4) / 4)));
    setSelectedTrack(track);
    setIsPlaying(false);
    playWhenReady.current = false;
    ytPlayer.current?.pauseVideo();
    if (audioRef.current) {
      audioRef.current.pause();
      if (backingTrackYouTubeId(track.audio_url)) {
        audioRef.current.removeAttribute('src');
      } else {
        audioRef.current.src = track.audio_url;
        audioRef.current.load();
      }
    }
  };

  const handleStartPractice = () => {
    if (!selectedTrack) return;
    if (ytId) {
      // Called straight from the tap, so phones allow the sound to start.
      if (ytPlayer.current && ytReady.current) ytPlayer.current.playVideo();
      else playWhenReady.current = true;
      setIsPlaying(true);
      return;
    }
    if (audioRef.current) {
      // Loading a new file resets its speed, so set it again on play.
      audioRef.current.playbackRate = speed;
      audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleStopPractice = () => {
    playWhenReady.current = false;
    if (ytId && ytPlayer.current) {
      ytPlayer.current.pauseVideo();
      ytPlayer.current.seekTo(0, true);
    }
    if (audioRef.current) {
      audioRef.current.pause();
      if (audioRef.current.src) audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
  };

  if (loading) {
    return (
      <div className="portal-card flex items-center justify-center rounded-3xl py-16" aria-busy="true">
        <span className="portal-muted">Loading practice tools…</span>
      </div>
    );
  }

  const hasNoContent = tracks.length === 0 && patterns.length === 0 && keys.length === 0;

  if (hasNoContent) {
    return (
      <section className="portal-card rounded-3xl p-8 text-center">
        <MusicalNoteIcon className="mx-auto mb-3 h-12 w-12 portal-muted" aria-hidden="true" />
        <p className="portal-ink">Nothing to play along with yet.</p>
        <p className="mt-1 text-sm portal-muted">
          Your teacher will add backing tracks, keys and strumming patterns for you here.
        </p>
      </section>
    );
  }

  const chip = (selected: boolean) =>
    `min-h-11 rounded-xl px-4 text-sm font-semibold ${selected ? 'portal-button' : 'portal-icon-button'}`;

  return (
    <div className="space-y-6">
      <audio ref={audioRef} loop preload="none" onEnded={() => setIsPlaying(false)} />

      {/* What to play, readable from a music stand */}
      <section className="portal-hero rounded-3xl p-5 sm:p-8" aria-labelledby="play-along-heading">
        <h2 id="play-along-heading" className="text-sm font-medium portal-hero-muted">
          {selectedTrack ? selectedTrack.name : 'Pick a backing track below'}
          {selectedKey ? ` · Key of ${selectedKey.key_name}` : ''}
        </h2>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center" aria-label="Chord progression">
          {([
            ['I', selectedKey?.chord_i],
            ['IV', selectedKey?.chord_iv],
            ['V', selectedKey?.chord_v],
          ] as const).map(([degree, chord]) => (
            <div key={degree} className="rounded-2xl portal-hero-tile py-4">
              <p className="text-xs portal-hero-muted">{degree}</p>
              <p className="mt-1 text-4xl font-bold sm:text-5xl">{chord || '–'}</p>
            </div>
          ))}
        </div>

        <p className="mt-5 text-center font-mono text-3xl tracking-[0.3em] sm:text-4xl" aria-label="Strumming pattern">
          {selectedPattern ? selectedPattern.pattern_string : '– – – –'}
        </p>
        {selectedPattern?.name && <p className="mt-1 text-center text-sm portal-hero-muted">{selectedPattern.name}</p>}

        {/* YouTube backing track: the student only hears it. YouTube's player
            sits underneath an audio card; the card lets taps through, so
            tapping it plays or pauses the player directly (which phones like). */}
        <div className={ytId ? 'mt-5' : 'hidden'}>
          <div className="relative mx-auto h-[200px] w-full max-w-sm overflow-hidden rounded-2xl bg-black">
            <div ref={ytHost} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" aria-hidden="true" />
            <div
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#3d4a28] via-[#2f3a1f] to-[#1d2412] px-4 text-center"
              data-testid="audio-card"
            >
              <span className="flex h-16 items-end gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`w-2.5 origin-bottom rounded-full bg-[var(--portal-leaf)] ${isPlaying ? 'motion-safe:animate-[playing_0.9s_ease-in-out_infinite]' : ''}`}
                    style={{ height: `${[55, 90, 70, 100, 60][i]}%`, animationDelay: `${i * 0.15}s`, transform: isPlaying ? undefined : 'scaleY(0.3)' }}
                  />
                ))}
              </span>
              <span className="max-w-full truncate text-base font-semibold portal-hero-text">{selectedTrack?.name}</span>
              <span className="text-xs portal-hero-muted">
                {ytError ? '' : isPlaying ? 'Playing · loops until you press Stop' : 'Backing track ready · tap here or press Play'}
              </span>
              {ytError && <span className="text-sm font-medium text-[#ffd8a8]">{ytError}</span>}
            </div>
          </div>
        </div>

        {selectedTrack && (
          <div className="mt-5 rounded-2xl portal-hero-tile px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="practice-speed" className="text-sm font-semibold portal-hero-text">
                Speed
              </label>
              <span className="text-sm tabular-nums portal-hero-muted" aria-live="polite">
                {Math.round(actualSpeed * 100)}%{actualSpeed < 1 ? ' · slower' : actualSpeed > 1 ? ' · faster' : ' · normal'}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <span className="text-xs portal-hero-muted" aria-hidden="true">Slow</span>
              <input
                id="practice-speed"
                type="range"
                min={0.5}
                max={1.5}
                step={ytId ? 0.25 : 0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-valuetext={`${Math.round(actualSpeed * 100)} percent`}
                className="h-2 flex-1 cursor-pointer accent-[var(--portal-leaf)]"
              />
              <span className="text-xs portal-hero-muted" aria-hidden="true">Fast</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[0.75, 1, 1.25].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSpeed(preset)}
                  aria-pressed={Math.abs(speed - preset) < 0.001}
                  className={`min-h-9 rounded-full px-3 text-xs font-semibold ${Math.abs(speed - preset) < 0.001 ? 'bg-[var(--portal-leaf)] text-[#1d2412]' : 'bg-white/10 portal-hero-text hover:bg-white/20'}`}
                >
                  {preset === 1 ? 'Normal' : `${Math.round(preset * 100)}%`}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6">
          {isPlaying ? (
            <button
              type="button"
              onClick={handleStopPractice}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#f6f1e7] text-lg font-semibold text-[var(--portal-deep)]"
            >
              <StopIcon className="h-6 w-6" aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartPractice}
              disabled={!selectedTrack}
              className="portal-action flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-semibold disabled:opacity-50"
            >
              <PlayIcon className="h-6 w-6" aria-hidden="true" />
              {selectedTrack ? 'Play backing track' : 'Pick a track to start'}
            </button>
          )}
        </div>
      </section>

      <section className="portal-card space-y-6 rounded-3xl p-5 sm:p-8" aria-label="Choose what to practice">
        {tracks.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold portal-ink">
              <SpeakerWaveIcon className="h-4 w-4" aria-hidden="true" /> Backing track
            </h3>
            <div className="flex flex-wrap gap-2">
              {tracks.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  aria-pressed={selectedTrack?.id === track.id}
                  onClick={() => handleSelectTrack(track)}
                  className={chip(selectedTrack?.id === track.id)}
                >
                  {track.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {keys.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold portal-ink">Key</h3>
            <div className="flex flex-wrap gap-2">
              {keys.map((key) => (
                <button
                  key={key.id}
                  type="button"
                  aria-pressed={selectedKey?.id === key.id}
                  onClick={() => setSelectedKey(key)}
                  className={chip(selectedKey?.id === key.id)}
                >
                  {key.key_name}
                </button>
              ))}
            </div>
          </div>
        )}

        {patterns.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold portal-ink">Strumming pattern</h3>
            <div className="flex flex-wrap gap-2">
              {patterns.map((pattern) => (
                <button
                  key={pattern.id}
                  type="button"
                  aria-pressed={selectedPattern?.id === pattern.id}
                  onClick={() => setSelectedPattern(pattern)}
                  className={`${chip(selectedPattern?.id === pattern.id)} py-2 text-left`}
                >
                  <span className="block font-mono text-base tracking-wider">{pattern.pattern_string}</span>
                  {pattern.name && <span className="block text-xs font-normal opacity-80">{pattern.name}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
