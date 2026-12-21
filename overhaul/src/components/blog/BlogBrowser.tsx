'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import ArrowRelay from '@/components/motion/ArrowRelay';
import HopGroup from '@/components/motion/HopGroup';
import { formatPostDate, readingMinutes, type Post } from '@/lib/posts';

/** Search and tag filter over the posts, newest first, with the newest shown larger. */
export default function BlogBrowser({ posts }: { posts: Post[] }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((post) => post.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [posts]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (tag && !post.tags.includes(tag)) return false;
      if (!q) return true;
      return [post.title, post.excerpt, post.content].some((field) => field.toLowerCase().includes(q));
    });
  }, [posts, query, tag]);

  const filtering = Boolean(query.trim() || tag);
  const [lead, ...rest] = filtering ? [undefined, ...shown] : shown;

  return (
    <div>
      {posts.length > 3 && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <label className="relative block sm:w-80">
            <span className="sr-only">Search posts</span>
            <MagnifyingGlassIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6b5a4a]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search posts"
              className="min-h-12 w-full rounded-full border border-[#d8ccb6] bg-white pl-11 pr-4 text-base text-[#2b1d14] placeholder:text-[#8a7a68] focus:border-[#8a4a12] focus:outline-none focus:ring-2 focus:ring-[#8a4a12]/20"
            />
          </label>
          {tags.length > 0 && (
            <HopGroup
              activeKey={tag ?? ''}
              pillClassName="rounded-full bg-[#2b1d14]"
              className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0"
            >
              {[null, ...tags].map((name) => {
                const active = tag === name;
                return (
                  <button
                    key={name ?? 'all'}
                    type="button"
                    onClick={() => setTag(name)}
                    aria-pressed={active}
                    data-hop-active={active}
                    className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${
                      active ? 'bg-[#2b1d14] text-[#f6f1e7]' : 'border border-[#d8ccb6] text-[#4a3b2f] hover:border-[#2b1d14]'
                    }`}
                  >
                    <span className="hop-content">{name ?? 'All'}</span>
                  </button>
                );
              })}
            </HopGroup>
          )}
        </div>
      )}

      {shown.length === 0 && (
        <p className="mt-12 text-lg text-[#6b5a4a]">
          {filtering ? 'No posts match that. Try another word or tag.' : 'No posts yet. Check back soon.'}
        </p>
      )}

      {lead && (
        <Link href={`/blog/${lead.id}`} className="group relay mt-12 grid gap-6 md:grid-cols-2 md:items-center md:gap-10">
          {lead.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lead.imageUrl} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />
          )}
          <div className={lead.imageUrl ? '' : 'md:col-span-2 md:max-w-2xl'}>
            <PostMeta post={lead} />
            <h2 className="mt-3 font-serif text-3xl font-semibold leading-tight group-hover:text-[#8a4a12] sm:text-4xl">{lead.title}</h2>
            {lead.excerpt && <p className="mt-3 text-lg leading-relaxed text-[#4a3b2f]">{lead.excerpt}</p>}
            <span className="mt-4 inline-flex items-center gap-1.5 text-base font-semibold text-[#8a4a12]">
              Read the post
              <ArrowRelay />
            </span>
          </div>
        </Link>
      )}

      {rest.length > 0 && (
        <ul className={`grid gap-x-10 divide-y divide-[#e4dccb] border-y border-[#e4dccb] md:grid-cols-2 md:divide-y-0 md:border-0 ${lead ? 'mt-16' : 'mt-10'}`}>
          {rest.map((post) =>
            post ? (
              <li key={post.id} className="md:border-t md:border-[#e4dccb]">
                <Link href={`/blog/${post.id}`} className="group flex gap-5 py-6">
                  <div className="min-w-0 flex-1">
                    <PostMeta post={post} />
                    <h3 className="mt-2 text-xl font-semibold leading-snug group-hover:text-[#8a4a12]">{post.title}</h3>
                    {post.excerpt && <p className="mt-2 line-clamp-2 text-base text-[#4a3b2f]">{post.excerpt}</p>}
                  </div>
                  {post.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.imageUrl} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-24" />
                  )}
                </Link>
              </li>
            ) : null
          )}
        </ul>
      )}
    </div>
  );
}

function PostMeta({ post }: { post: Post }) {
  const date = formatPostDate(post.date);
  const parts = [date, `${readingMinutes(post.content)} min read`].filter(Boolean);
  return <p className="text-sm text-[#6b5a4a]">{parts.join(' · ')}</p>;
}
