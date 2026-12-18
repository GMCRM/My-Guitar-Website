// Loads YouTube's IFrame Player API once, for players that need to know when
// a video ends (the plain embed can't tell the page).

export interface YouTubePlayer {
  loadVideoById(videoId: string): void;
  cueVideoById?(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  getPlayerState(): number;
  getCurrentTime(): number;
  getDuration(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setPlaybackRate?(rate: number): void;
  getPlaybackRate?(): number;
  getAvailablePlaybackRates?(): number[];
  destroy(): void;
}

export interface YouTubeNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      host?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayer }) => void;
        onStateChange?: (event: { data: number; target: YouTubePlayer }) => void;
        onError?: (event: { data: number; target: YouTubePlayer }) => void;
      };
    }
  ) => YouTubePlayer;
  PlayerState: { ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
}

let loading: Promise<YouTubeNamespace> | null = null;

export function loadYouTubeApi(timeoutMs = 10000): Promise<YouTubeNamespace> {
  const w = window as unknown as { YT?: YouTubeNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player && w.YT.loaded) return Promise.resolve(w.YT);
  if (loading) return loading;

  loading = new Promise<YouTubeNamespace>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      loading = null;
      reject(new Error('YouTube player API did not load'));
    }, timeoutMs);
    const previous = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      previous?.();
      window.clearTimeout(timer);
      resolve(w.YT!);
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timer);
        loading = null;
        script.remove();
        reject(new Error('YouTube player API failed to load'));
      };
      document.head.appendChild(script);
    }
  });
  return loading;
}
