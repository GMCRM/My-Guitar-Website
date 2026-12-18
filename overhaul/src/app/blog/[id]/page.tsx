import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import PostBody from '@/components/blog/PostBody';
import ShareButton from '@/components/blog/ShareButton';
import { loadAllPosts, loadPost } from '@/lib/showcase';
import { formatPostDate, readingMinutes } from '@/lib/posts';

export const revalidate = 300;

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  const { id } = await params;
  const post = await loadPost(id);
  if (!post) return { title: "Post not found | Chief's Music" };
  return {
    title: `${post.title} | Chief's Music`,
    description: post.excerpt || undefined,
    openGraph: { title: post.title, description: post.excerpt || undefined, images: post.imageUrl ? [post.imageUrl] : undefined },
  };
}

export default async function BlogPostPage({ params }: Params) {
  const { id } = await params;
  const [post, all] = await Promise.all([loadPost(id), loadAllPosts()]);
  if (!post) notFound();

  const more = all.filter((p) => p.id !== post.id).slice(0, 2);
  const meta = [formatPostDate(post.date), `${readingMinutes(post.content)} min read`, post.author ? `By ${post.author}` : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Navigation />
      <main className="bg-[#f6f1e7] text-[#2b1d14]">
        <article className="px-5 pb-16 pt-10 sm:px-10 lg:pt-16">
          <div className="mx-auto max-w-2xl">
            <Link href="/blog" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#8a4a12] hover:underline">
              <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
              All posts
            </Link>

            <p className="mt-8 text-sm text-[#6b5a4a]">{meta}</p>
            <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight sm:text-5xl">{post.title}</h1>
            {post.excerpt && <p className="mt-5 text-xl leading-relaxed text-[#4a3b2f]">{post.excerpt}</p>}
            {post.tags.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <li key={tag} className="rounded-full border border-[#d8ccb6] px-3 py-1 text-sm text-[#4a3b2f]">
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {post.imageUrl && (
            <div className="mx-auto mt-10 max-w-4xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={post.imageUrl} alt="" className="max-h-[70vh] w-full rounded-2xl object-cover" />
            </div>
          )}

          <div className="mx-auto mt-10 max-w-2xl">
            <PostBody content={post.content} />
            <div className="mt-14 border-t border-[#e4dccb] pt-8">
              <ShareButton title={post.title} />
            </div>
          </div>
        </article>

        {more.length > 0 && (
          <section className="border-t border-[#e4dccb] px-5 py-16 sm:px-10">
            <div className="mx-auto max-w-2xl">
              <h2 className="font-serif text-3xl font-semibold">More from the blog</h2>
              <ul className="mt-6 divide-y divide-[#e4dccb]">
                {more.map((p) => (
                  <li key={p.id}>
                    <Link href={`/blog/${p.id}`} className="group block py-5">
                      <p className="text-sm text-[#6b5a4a]">{formatPostDate(p.date)}</p>
                      <h3 className="mt-1 text-xl font-semibold group-hover:text-[#8a4a12]">{p.title}</h3>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}
