'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckIcon, MicrophoneIcon, SpeakerWaveIcon } from '@heroicons/react/24/solid';
import { PitchTracker, TUNINGS, detectPitch, freqToMidi, midiToFreq, noteName } from '@/lib/tuner/pitch';

/** Within this many cents counts as in tune (GuitarTuna-style tolerance). */
const IN_TUNE_CENTS = 3;
/** How long a string has to stay in tune before it gets its check mark. */
const HOLD_MS = 350;

type Status = 'idle' | 'starting' | 'listening' | 'error';

interface Reading {
  /** Index of the string being tuned, in the current tuning. */
  target: number;
  cents: number;
  heardMidi: number;
  hz: number;
}

const STORAGE = { tuning: 'tuner.tuning', a4: 'tuner.a4' };

function stored(key: string, fallback: string) {
  if (typeof window === 'undefined') return fallback;
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export default function GuitarTuner() {
  const [tuningId, setTuningId] = useState('standard');
  const [a4, setA4] = useState(440);
  const loadedSettings = useRef(false);
  const [auto, setAuto] = useState(true);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [reading, setReading] = useState<Reading | null>(null);
  const [tuned, setTuned] = useState<Set<number>>(new Set());
  const [hearing, setHearing] = useState(false);

  const tuning = TUNINGS.find((t) => t.id === tuningId) ?? TUNINGS[0];

  const needle = useRef<HTMLDivElement>(null);
  const audio = useRef<{
    ctx: AudioContext;
    stream: MediaStream;
    analyser: AnalyserNode;
    buffer: Float32Array<ArrayBuffer>;
    raf: number;
    wakeLock?: WakeLockSentinel | null;
  } | null>(null);
  const tracker = useRef(new PitchTracker());
  const inTuneSince = useRef<number | null>(null);
  const lastPaint = useRef(0);
  // Settings the audio loop reads without restarting.
  const live = useRef({ strings: tuning.strings, auto, selected, a4 });
  live.current = { strings: tuning.strings, auto, selected, a4 };

  // Saved settings are read after mount so the server and browser render alike.
  useEffect(() => {
    const savedTuning = stored(STORAGE.tuning, 'standard');
    if (TUNINGS.some((t) => t.id === savedTuning)) setTuningId(savedTuning);
    const savedA4 = Number(stored(STORAGE.a4, '440'));
    if (savedA4 >= 430 && savedA4 <= 450) setA4(savedA4);
    loadedSettings.current = true;
  }, []);

  useEffect(() => {
    if (!loadedSettings.current) return;
    try {
      localStorage.setItem(STORAGE.tuning, tuningId);
      localStorage.setItem(STORAGE.a4, String(a4));
    } catch {
      /* private mode: settings just won't persist */
    }
  }, [tuningId, a4]);

  // A new tuning or reference pitch starts the check marks over.
  useEffect(() => {
    setTuned(new Set());
    setSelected(0);
    tracker.current.reset();
  }, [tuningId, a4]);

  const stop = useCallback(() => {
    const current = audio.current;
    audio.current = null;
    if (current) {
      cancelAnimationFrame(current.raf);
      current.stream.getTracks().forEach((track) => track.stop());
      current.ctx.close().catch(() => {});
      current.wakeLock?.release().catch(() => {});
    }
    tracker.current.reset();
    inTuneSince.current = null;
    setReading(null);
    setHearing(false);
    setStatus((s) => (s === 'error' ? s : 'idle'));
  }, []);

  const loop = useCallback(() => {
    const current = audio.current;
    if (!current) return;
    current.raf = requestAnimationFrame(loop);
    const { strings, auto: isAuto, selected: chosen, a4: ref } = live.current;

    current.analyser.getFloatTimeDomainData(current.buffer);
    const lowest = midiToFreq(Math.min(...strings), ref);
    const result = detectPitch(current.buffer, current.ctx.sampleRate, { minFreq: Math.max(45, lowest * 0.7) });
    const now = performance.now();
    const steady = tracker.current.push(result ? freqToMidi(result.freq, ref) : null, now);

    if (steady === null) {
      inTuneSince.current = null;
      if (now - lastPaint.current > 120) {
        lastPaint.current = now;
        setReading(null);
        setHearing(Boolean(result));
      }
      return;
    }

    let target = chosen;
    if (isAuto) {
      let bestDistance = Infinity;
      strings.forEach((midi, index) => {
        const distance = Math.abs(steady - midi);
        if (distance < bestDistance) {
          bestDistance = distance;
          target = index;
        }
      });
    }
    const cents = (steady - strings[target]) * 100;

    // The needle moves every frame, straight on the DOM, without a React render.
    if (needle.current) {
      const clamped = Math.max(-50, Math.min(50, cents));
      needle.current.style.left = `${50 + clamped}%`;
      needle.current.dataset.state = Math.abs(cents) <= IN_TUNE_CENTS ? 'in' : Math.abs(cents) <= 15 ? 'near' : 'off';
    }

    if (Math.abs(cents) <= IN_TUNE_CENTS) {
      inTuneSince.current ??= now;
      if (now - inTuneSince.current >= HOLD_MS) {
        setTuned((prev) => {
          if (prev.has(target)) return prev;
          navigator.vibrate?.(40);
          return new Set(prev).add(target);
        });
      }
    } else {
      inTuneSince.current = null;
    }

    if (now - lastPaint.current > 60) {
      lastPaint.current = now;
      setHearing(true);
      setReading({ target, cents, heardMidi: steady, hz: midiToFreq(steady, ref) });
    }
  }, []);

  const start = useCallback(async () => {
    if (audio.current) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError('This browser can’t use the microphone. Try Safari or Chrome on an up-to-date phone.');
      return;
    }
    setStatus('starting');
    try {
      // Phone voice processing (echo cancellation, noise suppression, auto gain)
      // smears pitch, so ask for the raw microphone.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const ctx = new AudioContext();
      await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 40;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1500;
      const analyser = ctx.createAnalyser();
      // About 85 ms of sound per frame: several cycles of even a drop-C low string.
      analyser.fftSize = ctx.sampleRate > 50000 ? 8192 : 4096;
      source.connect(highpass).connect(lowpass).connect(analyser);

      let wakeLock: WakeLockSentinel | null = null;
      try {
        wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
      } catch {
        /* the screen may dim; tuning still works */
      }

      audio.current = { ctx, stream, analyser, buffer: new Float32Array(analyser.fftSize), raf: 0, wakeLock };
      setStatus('listening');
      loop();
    } catch (err) {
      const name = (err as DOMException)?.name;
      setStatus('error');
      setError(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Microphone access is blocked. Allow the microphone for this site in your browser settings, then tap Start again.'
          : name === 'NotFoundError'
            ? 'No microphone was found on this device.'
            : 'The microphone couldn’t start. Close other apps using it and try again.'
      );
    }
  }, [loop]);

  // Stop when leaving the tab, hiding the page, or locking the phone.
  useEffect(() => {
    const onHide = () => document.hidden && stop();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      stop();
    };
  }, [stop]);

  const reference = useRef<AudioContext | null>(null);
  const playReference = (index: number) => {
    const ctx = audio.current?.ctx ?? (reference.current ??= new AudioContext());
    ctx.resume().catch(() => {});
    playPluck(ctx, midiToFreq(tuning.strings[index], a4));
  };

  const chooseString = (index: number) => {
    setAuto(false);
    setSelected(index);
    tracker.current.reset();
    playReference(index);
  };

  const running = status === 'listening';
  const target = reading ? reading.target : auto ? null : selected;
  const targetNote = target !== null ? noteName(tuning.strings[target]) : null;
  const cents = reading?.cents ?? 0;
  const inTune = reading !== null && Math.abs(cents) <= IN_TUNE_CENTS;
  const allTuned = tuned.size === tuning.strings.length;

  let instruction = running ? 'Play a string' : 'Tap Start, then play a string';
  if (running && reading) {
    const off = Math.round(Math.abs(cents));
    if (inTune) instruction = 'In tune';
    else if (cents < 0) instruction = off > 50 ? 'Much too low: tighten' : `Too low by ${off}: tighten`;
    else instruction = off > 50 ? 'Much too high: loosen' : `Too high by ${off}: loosen`;
  }

  return (
    <section className="portal-card rounded-3xl p-5 sm:p-8" aria-labelledby="tuner-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="tuner-heading" className="text-xl font-semibold portal-ink">
          Tuner
        </h2>
        <label className="flex items-center gap-2 text-sm portal-muted">
          <span className="sr-only">Tuning</span>
          <select
            value={tuningId}
            onChange={(e) => setTuningId(e.target.value)}
            className="max-w-[15rem] rounded-full border border-[#d8ccb6] bg-white px-3 py-2 text-sm font-semibold text-[#2b1d14]"
          >
            {TUNINGS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mx-auto mt-6 max-w-lg">
        {/* Readout: the string to tune and which way to turn */}
        <div className="flex flex-col items-center text-center">
          <div
            className={`flex h-32 w-32 items-center justify-center rounded-full border-4 transition-colors duration-150 ${
              inTune
                ? 'border-[#4f7a2a] bg-[#4f7a2a] text-white'
                : reading && Math.abs(cents) <= 15
                  ? 'border-[#c98a2b] bg-[#fff7e8] text-[#2b1d14]'
                  : 'border-[#e4dccb] bg-white text-[#2b1d14]'
            }`}
            aria-hidden="true"
          >
            {inTune ? (
              <CheckIcon className="h-16 w-16" />
            ) : (
              <span className="font-serif text-6xl font-semibold leading-none">
                {targetNote ? targetNote.name : '–'}
                {targetNote && <sub className="ml-0.5 align-baseline text-2xl font-normal">{targetNote.octave}</sub>}
              </span>
            )}
          </div>
          <p className="mt-4 min-h-8 text-2xl font-semibold portal-ink" aria-live="polite">
            {instruction}
          </p>
          <p className="mt-1 min-h-5 text-sm tabular-nums portal-muted">
            {reading
              ? `Hearing ${noteName(reading.heardMidi).name}${noteName(reading.heardMidi).octave} · ${reading.hz.toFixed(1)} Hz`
              : running
                ? hearing
                  ? 'Listening…'
                  : 'Listening… pluck one string and let it ring'
                : ' '}
          </p>
        </div>

        {/* Gauge: flat on the left, sharp on the right, the green band is in tune */}
        <div className="relative mt-6 h-16 select-none" aria-hidden="true">
          <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[#d8ccb6]" />
          <div
            className="absolute top-2 bottom-2 rounded-md bg-[#4f7a2a]/20"
            style={{ left: `${50 - IN_TUNE_CENTS}%`, width: `${IN_TUNE_CENTS * 2}%` }}
          />
          {Array.from({ length: 21 }, (_, i) => i * 5 - 50).map((c) => (
            <div
              key={c}
              className={`absolute top-1/2 w-px -translate-y-1/2 ${c === 0 ? 'h-12 bg-[#4f7a2a]' : c % 25 === 0 ? 'h-8 bg-[#b8ab95]' : 'h-4 bg-[#d8ccb6]'}`}
              style={{ left: `${50 + c}%` }}
            />
          ))}
          <div
            ref={needle}
            data-state="off"
            className={`tuner-needle absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full ${reading ? 'opacity-100' : 'opacity-0'}`}
            style={{ left: '50%' }}
          />
          <span className="absolute -bottom-5 left-0 text-sm font-semibold portal-muted">♭</span>
          <span className="absolute -bottom-5 right-0 text-sm font-semibold portal-muted">♯</span>
        </div>

        {/* Strings, low to high. Tap one to tune just that string and hear it. */}
        <div className="mt-10">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold portal-ink">{allTuned ? 'All strings in tune' : 'Strings'}</p>
            <button
              type="button"
              onClick={() => {
                setAuto(true);
                tracker.current.reset();
              }}
              aria-pressed={auto}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${auto ? 'bg-[#2f3a1f] text-white' : 'border border-[#d8ccb6] portal-ink'}`}
            >
              Auto detect {auto ? 'on' : 'off'}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-6 gap-2">
            {tuning.strings.map((midi, index) => {
              const n = noteName(midi);
              const isTarget = target === index;
              const isTuned = tuned.has(index);
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => chooseString(index)}
                  aria-label={`String ${6 - index}, ${n.name}${n.octave}${isTuned ? ', in tune' : ''}. Play reference note`}
                  aria-pressed={!auto && selected === index}
                  className={`relative flex min-h-14 flex-col items-center justify-center rounded-2xl border text-lg font-semibold ${
                    isTarget ? 'border-[#2f3a1f] bg-[#2f3a1f] text-white' : 'border-[#e4dccb] bg-white text-[#2b1d14]'
                  }`}
                >
                  {n.name}
                  <span className={`text-[11px] font-normal ${isTarget ? 'text-white/70' : 'portal-muted'}`}>{n.octave}</span>
                  {isTuned && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#4f7a2a] text-white">
                      <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-sm portal-muted">
            <SpeakerWaveIcon className="h-4 w-4" aria-hidden="true" />
            Tap a string to hear it and tune only that one.
          </p>
        </div>

        {error && (
          <p role="alert" className="mt-6 rounded-2xl bg-[#fbeae5] px-4 py-3 text-base text-[#8a2a12]">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={running ? stop : start}
          disabled={status === 'starting'}
          className={`mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-semibold ${
            running ? 'border border-[#d8ccb6] bg-white text-[#2b1d14]' : 'portal-button'
          }`}
        >
          <MicrophoneIcon className="h-5 w-5" aria-hidden="true" />
          {status === 'starting' ? 'Starting…' : running ? 'Stop' : 'Start tuner'}
        </button>

        <details className="mt-6 text-sm portal-muted">
          <summary className="cursor-pointer font-semibold portal-ink">Reference pitch: A = {a4} Hz</summary>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={() => setA4((v) => Math.max(430, v - 1))} className="h-10 w-10 rounded-full border border-[#d8ccb6] text-lg portal-ink" aria-label="Lower reference pitch">
              −
            </button>
            <span className="w-20 text-center text-base tabular-nums portal-ink">{a4} Hz</span>
            <button type="button" onClick={() => setA4((v) => Math.min(450, v + 1))} className="h-10 w-10 rounded-full border border-[#d8ccb6] text-lg portal-ink" aria-label="Raise reference pitch">
              +
            </button>
            {a4 !== 440 && (
              <button type="button" onClick={() => setA4(440)} className="font-semibold text-[#8a4a12]">
                Reset to 440
              </button>
            )}
          </div>
          <p className="mt-2">Leave this at 440 unless you&apos;re matching a piano or recording tuned differently.</p>
        </details>
      </div>
    </section>
  );
}

/** A short plucked-string tone: exact pitch, harmonics that fade like a real string. */
function playPluck(ctx: AudioContext, freq: number) {
  const now = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.exponentialRampToValueAtTime(0.5, now + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
  out.connect(ctx.destination);
  [1, 0.6, 0.35, 0.2, 0.12, 0.08].forEach((amp, i) => {
    const k = i + 1;
    if (freq * k > ctx.sampleRate / 2) return;
    const osc = ctx.createOscillator();
    osc.frequency.value = freq * k;
    const g = ctx.createGain();
    g.gain.setValueAtTime(amp / 2.4, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 / (1 + i * 0.6));
    osc.connect(g).connect(out);
    osc.start(now);
    osc.stop(now + 2.5);
  });
}
