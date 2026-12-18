'use client';

import { PlayIcon } from '@heroicons/react/24/solid';

/**
 * A YouTube video shown as its thumbnail until played. YouTube's player only
 * loads on tap, which keeps the page fast.
 */
export default function LiteYouTube({
  youtubeId,
  title,
  playing,
  onPlay,
}: {
  youtubeId: string;
  title: string;
  playing: boolean;
  onPlay: () => void;
}) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
      {playing ? (
        <iframe
          className="absolute inset-0 h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button
          type="button"
          onClick={onPlay}
          className="group absolute inset-0 h-full w-full"
          aria-label={`Play ${title}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`}
            alt=""
            className="h-full w-full object-cover opacity-85 group-hover:opacity-100"
          />
          <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#f3ead9] text-[#1f1612] shadow-xl group-hover:scale-105">
            <PlayIcon className="ml-1 h-9 w-9" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}
