'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';

const SUBJECTS = [
  'Guitar Lessons Inquiry',
  'Music Collaboration',
  'YouTube Channel Question',
  'Performance Booking',
  'General Question',
  'Other',
];

type Stage = 'idle' | 'sending' | 'sent' | 'thanks';

/** How long the button's check shows before the thank-you replaces the form. */
const CHECK_MS = 1000;

const EMPTY = { name: '', email: '', phone: '', subject: SUBJECTS[0], message: '' };

const field =
  'mt-2 block w-full rounded-xl border border-[#d8ccb6] bg-white px-4 py-3 text-base text-[#2b1d14] placeholder:text-[#8a7a68] focus:border-[#8a4a12] focus:outline-none focus:ring-2 focus:ring-[#8a4a12]/20';
const label = 'block text-base font-semibold text-[#2b1d14]';

export default function ContactForm() {
  const [form, setForm] = useState(EMPTY);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const showThanks = useRef<number | undefined>(undefined);
  const thanks = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => window.clearTimeout(showThanks.current), []);

  // The form (and the focused button) is gone, so move focus to the thank-you.
  useEffect(() => {
    if (stage === 'thanks') thanks.current?.focus();
  }, [stage]);

  const update = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    if (!form.name.trim() || !form.message.trim()) {
      setError('Please add your name and a message.');
      return;
    }
    busy.current = true;
    setStage('sending');
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Your message didn’t send. Please try again.');
      setStage('sent');
      showThanks.current = window.setTimeout(() => {
        setForm(EMPTY);
        setStage('thanks');
        busy.current = false;
      }, CHECK_MS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your message didn’t send. Please try again.');
      setStage('idle');
      busy.current = false;
    }
  };

  if (stage === 'thanks') {
    return (
      <div className="rounded-2xl bg-white p-8 ring-1 ring-[#e4dccb]">
        <CheckCircleIcon className="h-10 w-10 text-[#535925]" aria-hidden="true" />
        <h2 ref={thanks} tabIndex={-1} className="mt-4 outline-none font-serif text-3xl font-semibold">Thanks, your message is on its way.</h2>
        <p className="mt-3 text-lg text-[#4a3b2f]">I usually reply within 24 to 48 hours.</p>
        <button
          type="button"
          onClick={() => setStage('idle')}
          className="mt-6 text-base font-semibold text-[#8a4a12] underline-offset-4 hover:underline"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6 rounded-2xl bg-white p-6 ring-1 ring-[#e4dccb] sm:p-8">
      <div>
        <label htmlFor="name" className={label}>
          Name
        </label>
        <input id="name" name="name" autoComplete="name" value={form.name} onChange={update} required className={field} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="email" className={label}>
            Email
          </label>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" value={form.email} onChange={update} className={field} />
        </div>
        <div>
          <label htmlFor="phone" className={label}>
            Phone
          </label>
          <input id="phone" name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={update} className={field} />
        </div>
      </div>
      <p className="-mt-3 text-sm text-[#6b5a4a]">Leave an email or phone number so I can reply.</p>

      <div>
        <label htmlFor="subject" className={label}>
          What&apos;s it about?
        </label>
        <select id="subject" name="subject" value={form.subject} onChange={update} className={field}>
          {SUBJECTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="message" className={label}>
          Message
        </label>
        <textarea
          id="message"
          name="message"
          rows={6}
          value={form.message}
          onChange={update}
          required
          className={`${field} resize-y`}
          placeholder="For lessons, tell me how long you've played, what you'd like to learn, and when you're free."
        />
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-[#fbeae5] px-4 py-3 text-base text-[#8a2a12]">
          {error}
        </p>
      )}

      <SendButton stage={stage} />
      <p role="status" className="sr-only">
        {stage === 'sending' ? 'Sending your message' : stage === 'sent' ? 'Message sent' : ''}
      </p>
    </form>
  );
}

/** The label rolls from "Send message" to "Sending…" to a check, only once the server has confirmed. */
function SendButton({ stage }: { stage: Stage }) {
  const step = stage === 'idle' ? 0 : stage === 'sending' ? 1 : 2;
  const place = (i: number) => (i === step ? 'now' : i < step ? 'after' : 'before');

  // aria-disabled rather than disabled, so keyboard focus isn't dropped mid-send.
  return (
    <button
      type="submit"
      aria-disabled={step > 0}
      className={`inline-grid min-h-12 w-full place-items-center overflow-hidden rounded-full px-8 text-base font-semibold text-[#f6f1e7] transition-colors duration-200 sm:w-auto ${
        step === 2 ? 'bg-[#535925]' : step === 1 ? 'cursor-default bg-[#2b1d14]/70' : 'bg-[#2b1d14] hover:bg-[#8a4a12]'
      }`}
    >
      <span className="send-label" data-place={place(0)} aria-hidden={step !== 0}>
        Send message
      </span>
      <span className="send-label" data-place={place(1)} aria-hidden={step !== 1}>
        Sending…
      </span>
      <span className="send-label" data-place={place(2)} aria-hidden={step !== 2}>
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path className="send-check" d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
        </svg>
        Sent
      </span>
    </button>
  );
}
