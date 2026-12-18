'use client';

import { useState } from 'react';
import { ShareIcon } from '@heroicons/react/24/outline';

/** Opens the phone's share sheet, or copies the link on a computer. */
export default function ShareButton({ title }: { title: string }) {
  const [status, setStatus] = useState('');

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus('Link copied');
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
      setStatus('Could not share');
    }
    setTimeout(() => setStatus(''), 2500);
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#d8ccb6] px-5 text-base font-semibold text-[#2b1d14] hover:border-[#2b1d14]"
      >
        <ShareIcon className="h-5 w-5" aria-hidden="true" />
        Share this post
      </button>
      <span role="status" className="text-sm text-[#6b5a4a]">
        {status}
      </span>
    </div>
  );
}
