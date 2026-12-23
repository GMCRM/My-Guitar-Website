'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline';
import { supabase } from '@/lib/supabase';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Where to go after signing in. Without it, the visitor stays on this page. */
  next?: string | null;
}

type Status = 'idle' | 'sending' | 'done';

/** Says what went wrong and what to do about it, instead of the raw auth message. */
function explain(error: { code?: string; status?: number; message: string }): string {
  if (error.code === 'invalid_credentials' || /invalid login/i.test(error.message)) {
    return "That email and password don't match. Check both and try again.";
  }
  if (error.status === 429) return 'Too many tries in a row. Wait a minute, then try again.';
  if (!error.status || /fetch/i.test(error.message)) {
    return "Couldn't reach the server. Check your connection and try again.";
  }
  return error.message;
}

/**
 * Sign-in for students and teachers. A frosted card: near the top on phones,
 * so the keyboard doesn't cover the form; centered and two-pane on wider screens.
 * A native modal dialog: it sits above everything, keeps focus inside, and
 * closes with Escape or Android's back gesture. Styles: "Sign-in" in globals.css.
 */
export default function SignInDialog({ open, onClose, next }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setStatus('idle');
      setError('');
      setPassword('');
      setShowPassword(false);
      el.showModal();
      // With a mouse, start typing right away. On touch screens, let people see
      // the page before the keyboard covers half of it.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) emailInput.current?.focus();
      else el.focus();
    } else if (!open && el.open) {
      setPassword('');
      el.close();
    }
  }, [open]);

  // Stay-on-this-page sign-ins show the check for a moment, then step aside.
  useEffect(() => {
    if (status !== 'done' || next) return;
    const timer = setTimeout(onClose, 900);
    return () => clearTimeout(timer);
  }, [status, next, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== 'idle') return;
    setStatus('sending');
    setError('');

    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) {
        setError(explain(authError));
        setStatus('idle');
        passwordInput.current?.focus();
        return;
      }
      setStatus('done');
      if (next) router.push(next);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setStatus('idle');
    }
  };

  const place = (label: Status) => {
    const order: Status[] = ['idle', 'sending', 'done'];
    const distance = order.indexOf(label) - order.indexOf(status);
    return distance === 0 ? 'now' : distance > 0 ? 'before' : 'after';
  };

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="sign-in-heading"
      className="sign-in"
      onClose={onClose}
      onPointerDown={(e) => {
        // The dialog itself is only hit outside the panel, on the backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sign-in-panel">
        <div className="sign-in-photo">
          <picture>
            <source type="image/webp" srcSet="/images/guitar-720.webp 720w, /images/guitar-1200.webp 1200w" sizes="(min-width: 640px) 340px, 100vw" />
            <img src="/images/guitar-1200.jpg" alt="" loading="lazy" />
          </picture>
        </div>

        <form onSubmit={handleSubmit} className="sign-in-form">
          <button type="button" onClick={onClose} className="sign-in-close">
            <span className="sr-only">Close sign in</span>
            <svg className="sign-in-x" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12" pathLength={1} />
              <path d="M18 6L6 18" pathLength={1} />
            </svg>
          </button>
          <h2 id="sign-in-heading" className="font-serif text-4xl font-semibold leading-none">
            Sign in
          </h2>
          <p className="sign-in-muted mt-1.5 text-base">For Chief&apos;s students and teachers.</p>

          <div className="mt-5">
            <label htmlFor="sign-in-email" className="block text-sm font-semibold">
              Email
            </label>
            <input
              ref={emailInput}
              id="sign-in-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'sign-in-error' : undefined}
              className="sign-in-input"
            />
          </div>

          <div className="mt-4">
            <label htmlFor="sign-in-password" className="block text-sm font-semibold">
              Password
            </label>
            <div className="relative">
              <input
                ref={passwordInput}
                id="sign-in-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'sign-in-error' : undefined}
                className="sign-in-input pr-14"
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute bottom-0 right-0 flex h-[3.25rem] w-13 items-center justify-center rounded-xl sign-in-muted"
              >
                {showPassword ? <EyeSlashIcon className="h-5 w-5" aria-hidden="true" /> : <EyeIcon className="h-5 w-5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div role="alert">
            {error && (
              <p id="sign-in-error" className="mt-3 text-sm font-medium leading-snug text-[#8f2410]">
                {error}
              </p>
            )}
          </div>

          <button type="submit" aria-disabled={status !== 'idle'} className="sign-in-submit">
            <span className="send-label" data-place={place('idle')} aria-hidden={status !== 'idle'}>
              Sign in
            </span>
            <span className="send-label" data-place={place('sending')} aria-hidden={status !== 'sending'}>
              Signing in
              <svg className="sign-in-string" viewBox="0 0 64 16" aria-hidden="true">
                <path d="M1 8 Q 32 -4 63 8" />
                <path d="M1 8 Q 32 20 63 8" />
                <path className="ringing" d="M1 8 Q 32 -4 63 8" />
              </svg>
            </span>
            <span className="send-label" data-place={place('done')} aria-hidden={status !== 'done'}>
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path className="send-check" d="M4 10.5l4 4 8-9" pathLength={1} />
              </svg>
              You&apos;re in
            </span>
          </button>

          <p className="sign-in-muted mt-4 text-sm">
            Forgot your password?{' '}
            <Link href="/contact-us" onClick={onClose} className="inline-block py-1 font-semibold text-[#7a3f0d] underline underline-offset-4 hover:text-[#602718]">
              Ask Chief to reset it
            </Link>
          </p>
        </form>
      </div>
    </dialog>
  );
}
