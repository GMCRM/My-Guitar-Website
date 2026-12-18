// Blog post shapes and small helpers, safe to use in the browser.

export interface PostSummary {
  id: string;
  title: string;
  excerpt: string;
  date: string;
  imageUrl?: string | null;
}

export interface Post extends PostSummary {
  content: string;
  author: string | null;
  tags: string[];
}

/** "June 3, 2026", or '' if the date can't be read. */
export function formatPostDate(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** Minutes to read, at about 200 words a minute. */
export function readingMinutes(text: string): number {
  const words = text.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
