import { extractYouTubeId } from './youtubeId';

/** The YouTube video id if this backing track is a YouTube video, otherwise null. */
export function backingTrackYouTubeId(audioUrl: string | null | undefined): string | null {
  if (!audioUrl || !/youtu\.?be/i.test(audioUrl)) return null;
  return extractYouTubeId(audioUrl);
}
