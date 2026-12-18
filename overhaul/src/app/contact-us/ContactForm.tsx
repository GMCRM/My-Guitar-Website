'use client';

import { useState } from 'react';
import { CheckCircleIcon } from '@heroicons/react/24/outline';

const SUBJECTS = [
  'Guitar Lessons Inquiry',
  'Music Collaboration',
  'YouTube Channel Question',
  'Performance Booking',
  'General Question',
  'Other',
];

const EMPTY = { name: '', email: '', phone: '', subject: SUBJECTS[0], message: '' };

const field =
  'mt-2 block w-full rounded-xl border border-[#d8ccb6] bg-white px-4 py-3 text-base text-[#2b1d14] placeholder:text-[#8a7a68] focus:border-[#8a4a12] focus:outline-none focus:ring-2 focus:ring-[#8a4a12]/20';
const label = 'block text-base font-semibold text-[#2b1d14]';

export default function ContactForm() {
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const update = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.message.trim()) {
      setError('Please add your name and a message.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Your message didn’t send. Please try again.');
      setSent(true);
      setForm(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your message didn’t send. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="rounded-2xl bg-white p-8 ring-1 ring-[#e4dccb]">
        <CheckCircleIcon className="h-10 w-10 text-[#535925]" aria-hidden="true" />
        <h2 className="mt-4 font-serif text-3xl font-semibold">Thanks, your message is on its way.</h2>
        <p className="mt-3 text-lg text-[#4a3b2f]">I usually reply within 24 to 48 hours.</p>
        <button
          type="button"
          onClick={() => setSent(false)}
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

      <button
        type="submit"
        disabled={sending}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#2b1d14] px-8 text-base font-semibold text-[#f6f1e7] hover:bg-[#8a4a12] disabled:opacity-60 sm:w-auto"
      >
        {sending ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
