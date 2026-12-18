// Pitch detection for the guitar tuner: the McLeod Pitch Method (MPM).
//
// MPM computes a normalized autocorrelation (the NSDF) and takes the first
// peak that is nearly as strong as the strongest one. That choice is what
// keeps it from jumping an octave on a low E, whose second harmonic is often
// louder than its fundamental. Autocorrelation is done with an FFT so it is
// cheap enough to run on every animation frame on a phone.
//
// Pure functions only: no browser APIs, so this file can be tested in Node.

export interface PitchResult {
  /** Detected fundamental in Hz. */
  freq: number;
  /** 0..1, how periodic the signal is. Above ~0.9 is a clean note. */
  clarity: number;
  /** Root-mean-square level of the frame, 0..1. */
  rms: number;
}

export interface DetectOptions {
  minFreq?: number;
  maxFreq?: number;
  /** Frames quieter than this are treated as silence. */
  minRms?: number;
  /** Frames less periodic than this are ignored. */
  minClarity?: number;
  /** MPM's "k": take the first peak at least this fraction of the highest. */
  peakThreshold?: number;
}

const DEFAULTS: Required<DetectOptions> = {
  minFreq: 55, // below a drop-C low string
  maxFreq: 1200, // well above the 12th fret of the high E
  minRms: 0.006,
  minClarity: 0.8,
  peakThreshold: 0.9,
};

// Reused work buffers, keyed by FFT size.
const scratch = new Map<number, { re: Float64Array; im: Float64Array }>();

function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const tRe = re[b] * curRe - im[b] * curIm;
        const tIm = re[b] * curIm + im[b] * curRe;
        re[b] = re[a] - tRe;
        im[b] = im[a] - tIm;
        re[a] += tRe;
        im[a] += tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

/** Finds the pitch of one frame of audio, or null for silence or noise. */
export function detectPitch(input: Float32Array, sampleRate: number, options: DetectOptions = {}): PitchResult | null {
  const opts = { ...DEFAULTS, ...options };
  const n = input.length;

  let mean = 0;
  for (let i = 0; i < n; i++) mean += input[i];
  mean /= n;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const v = input[i] - mean;
    energy += v * v;
  }
  const rms = Math.sqrt(energy / n);
  if (rms < opts.minRms) return null;

  const maxLag = Math.min(n - 1, Math.ceil(sampleRate / opts.minFreq) + 2);
  const minLag = Math.max(2, Math.floor(sampleRate / opts.maxFreq));

  // Autocorrelation r(tau) = IFFT(|FFT(x)|^2), zero-padded to avoid wrap-around.
  let size = 1;
  while (size < n * 2) size <<= 1;
  let buf = scratch.get(size);
  if (!buf) {
    buf = { re: new Float64Array(size), im: new Float64Array(size) };
    scratch.set(size, buf);
  }
  const { re, im } = buf;
  re.fill(0);
  im.fill(0);
  for (let i = 0; i < n; i++) re[i] = input[i] - mean;
  fft(re, im, false);
  for (let i = 0; i < size; i++) {
    re[i] = re[i] * re[i] + im[i] * im[i];
    im[i] = 0;
  }
  fft(re, im, true);
  // re[tau] / size is now r(tau).

  // m(tau) = sum over the overlap of x[j]^2 + x[j+tau]^2, updated as tau grows.
  const nsdf = new Float64Array(maxLag + 1);
  let m = 2 * energy;
  const centered = (i: number) => input[i] - mean;
  for (let tau = 0; tau <= maxLag; tau++) {
    if (tau > 0) {
      const a = centered(tau - 1);
      const b = centered(n - tau);
      m -= a * a + b * b;
    }
    nsdf[tau] = m > 1e-12 ? (2 * (re[tau] / size)) / m : 0;
  }

  // Key maxima: the highest point between each upward and downward zero crossing,
  // starting after the NSDF first goes negative.
  const peaks: number[] = [];
  let tau = 1;
  while (tau < maxLag && nsdf[tau] > 0) tau++;
  let best = -1;
  for (; tau < maxLag; tau++) {
    if (nsdf[tau - 1] <= 0 && nsdf[tau] > 0) {
      best = tau;
    } else if (best >= 0 && nsdf[tau] > 0) {
      if (nsdf[tau] > nsdf[best]) best = tau;
    } else if (best >= 0 && nsdf[tau] <= 0) {
      peaks.push(best);
      best = -1;
    }
  }
  if (best >= 0) peaks.push(best);

  const usable = peaks.filter((p) => p >= minLag);
  if (usable.length === 0) return null;
  const highest = Math.max(...usable.map((p) => nsdf[p]));
  if (highest < opts.minClarity) return null;
  const chosen = usable.find((p) => nsdf[p] >= opts.peakThreshold * highest)!;

  // Parabolic interpolation for a lag between samples.
  const y0 = nsdf[chosen - 1];
  const y1 = nsdf[chosen];
  const y2 = nsdf[chosen + 1] ?? y1;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const period = chosen + Math.max(-0.5, Math.min(0.5, shift));
  const clarity = Math.min(1, y1 - 0.25 * (y0 - y2) * shift);

  return { freq: sampleRate / period, clarity, rms };
}

const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Hz to a MIDI note number (fractional), with A4 = a4 Hz. */
export function freqToMidi(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4);
}

export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function noteName(midi: number): { name: string; octave: number } {
  const rounded = Math.round(midi);
  return { name: NOTE_NAMES[((rounded % 12) + 12) % 12], octave: Math.floor(rounded / 12) - 1 };
}

/** Cents from `target` Hz to `freq` Hz: positive means sharp. */
export function centsOff(freq: number, target: number): number {
  return 1200 * Math.log2(freq / target);
}

export interface TuningString {
  /** MIDI note number of the open string. */
  midi: number;
}

export interface Tuning {
  id: string;
  name: string;
  /** Low string first. */
  strings: number[];
}

// MIDI numbers: E2=40 A2=45 D3=50 G3=55 B3=59 E4=64
export const TUNINGS: Tuning[] = [
  { id: 'standard', name: 'Standard (E A D G B E)', strings: [40, 45, 50, 55, 59, 64] },
  { id: 'drop-d', name: 'Drop D (D A D G B E)', strings: [38, 45, 50, 55, 59, 64] },
  { id: 'half-down', name: 'Half step down (E♭ A♭ D♭ G♭ B♭ E♭)', strings: [39, 44, 49, 54, 58, 63] },
  { id: 'full-down', name: 'Whole step down (D G C F A D)', strings: [38, 43, 48, 53, 57, 62] },
  { id: 'open-g', name: 'Open G (D G D G B D)', strings: [38, 43, 50, 55, 59, 62] },
  { id: 'open-d', name: 'Open D (D A D F♯ A D)', strings: [38, 45, 50, 54, 57, 62] },
  { id: 'dadgad', name: 'DADGAD', strings: [38, 45, 50, 55, 57, 62] },
  { id: 'drop-c', name: 'Drop C (C G C F A D)', strings: [36, 43, 48, 53, 57, 62] },
];

/**
 * Smooths raw detections into a steady reading: drops one-off outliers and
 * octave slips, takes a median, then eases toward it, faster when far off
 * (so turning the peg feels immediate) and slower when close (so the needle
 * settles instead of jittering).
 */
export class PitchTracker {
  private recent: number[] = [];
  private smoothed: number | null = null;
  private pending: number[] = [];
  private lastHeard = 0;

  /** How long a reading is held after the note fades, in ms. */
  holdMs = 900;

  reset() {
    this.recent = [];
    this.smoothed = null;
    this.pending = [];
  }

  /** Feed one detection (or null for silence). Returns the steady MIDI value, or null. */
  push(midi: number | null, now: number): number | null {
    if (midi === null) {
      if (this.smoothed !== null && now - this.lastHeard > this.holdMs) this.reset();
      return this.smoothed;
    }

    if (this.smoothed !== null) {
      // A big change has to repeat before it is believed: one stray frame (an
      // octave slip, the pick noise of the next pluck) is ignored, while three
      // agreeing frames mean a new string really was plucked.
      if (Math.abs(midi - this.smoothed) > 0.6) {
        this.pending.push(midi);
        if (this.pending.length < 3 || spread(this.pending.slice(-3)) > 0.5) {
          if (this.pending.length > 6) this.pending.shift();
          return this.smoothed;
        }
        this.recent = this.pending.slice(-3);
        this.smoothed = median(this.recent);
        this.pending = [];
        this.lastHeard = now;
        return this.smoothed;
      }
    }
    this.pending = [];
    this.lastHeard = now;
    this.recent.push(midi);
    if (this.recent.length > 5) this.recent.shift();
    const target = median(this.recent);
    if (this.smoothed === null) {
      this.smoothed = target;
    } else {
      const distanceCents = Math.abs(target - this.smoothed) * 100;
      const alpha = distanceCents > 20 ? 0.6 : distanceCents > 5 ? 0.35 : 0.18;
      this.smoothed += alpha * (target - this.smoothed);
    }
    return this.smoothed;
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function spread(values: number[]): number {
  return Math.max(...values) - Math.min(...values);
}
