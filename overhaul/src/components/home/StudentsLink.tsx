'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

/** Opens the student portal, asking signed-out students to sign in first. */
export default function StudentsLink() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(Boolean(session)));
    return () => data.subscription.unsubscribe();
  }, []);

  const className =
    'inline-flex min-h-12 items-center rounded-full bg-[#f6f1e7] px-6 text-base font-semibold text-[#2f3a1f] hover:bg-white';

  if (signedIn) {
    return (
      <Link href="/portal" className={className}>
        Open the student portal
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new CustomEvent('chiefs:sign-in', { detail: { next: '/portal' } }))}
    >
      Sign in to the student portal
    </button>
  );
}
