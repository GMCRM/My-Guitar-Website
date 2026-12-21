import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import HomeHero from '@/components/home/HomeHero';
import SongList from '@/components/home/SongList';
import FeaturedVideo from '@/components/home/FeaturedVideo';
import StoryTimeline from '@/components/home/StoryTimeline';
import StudentsLink from '@/components/home/StudentsLink';
import ArrowRelay from '@/components/motion/ArrowRelay';
import { SongPlayerProvider } from '@/components/home/SongPlayer';
import { loadLatestPosts, loadPerformances, loadSongs } from '@/lib/showcase';

// Rebuilt at most every five minutes, so new songs, videos and posts show up
// without a redeploy.
export const revalidate = 300;

export default async function HomePage() {
  const [songs, performances, posts] = await Promise.all([loadSongs(), loadPerformances(), loadLatestPosts(3)]);
  const featured = performances[0];

  return (
    <SongPlayerProvider songs={songs}>
      <Navigation />
      <main>
        <HomeHero hasVideo={Boolean(featured)} />

        {featured && <FeaturedVideo performance={featured} total={performances.length} />}

        <SongList />

        <StoryTimeline />

        {/* For current students: straight to practice */}
        <section className="bg-[#2f3a1f] px-5 py-20 text-white sm:px-10 lg:px-16 lg:py-24">
          <div className="mx-auto max-w-5xl lg:flex lg:items-end lg:justify-between lg:gap-12">
            <div className="max-w-xl">
              <h2 className="font-serif text-4xl font-semibold sm:text-5xl">For my students</h2>
              <p className="mt-4 text-lg leading-relaxed text-[#d9e4c8]">
                Log today&apos;s practice, open your chord charts and tabs, tune up, and play along with backing tracks.
              </p>
            </div>
            <div className="mt-8 lg:mt-0 lg:shrink-0">
              <StudentsLink />
            </div>
          </div>
        </section>

        {posts.length > 0 && (
          <section className="bg-[#f6f1e7] px-5 py-20 text-[#2b1d14] sm:px-10 lg:px-16 lg:py-28">
            <div className="mx-auto max-w-5xl">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <h2 className="font-serif text-4xl font-semibold sm:text-5xl">From the blog</h2>
                <Link href="/blog" className="relay inline-flex items-center gap-1.5 text-base font-semibold text-[#8a4a12] underline-offset-4 hover:underline">
                  All posts
                  <ArrowRelay />
                </Link>
              </div>
              <ul className="mt-10 grid gap-8 md:grid-cols-3">
                {posts.map((post) => (
                  <li key={post.id}>
                    <Link href={`/blog/${post.id}`} className="group block">
                      {post.date && !Number.isNaN(new Date(post.date).getTime()) && (
                        <p className="text-sm text-[#6b5a4a]">
                          {new Date(post.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                        </p>
                      )}
                      <h3 className="mt-2 text-xl font-semibold leading-snug group-hover:text-[#8a4a12]">{post.title}</h3>
                      {post.excerpt && <p className="mt-2 line-clamp-3 text-base text-[#4a3b2f]">{post.excerpt}</p>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Lessons: there for anyone who wants them, not the headline */}
        <section className="bg-[#1f1612] px-5 py-16 text-[#f3ead9] sm:px-10 lg:px-16">
          <div className="mx-auto flex max-w-5xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-3xl font-semibold">Lessons</h2>
              <p className="mt-2 max-w-lg text-lg text-[#e8dcc6]">
                I teach acoustic guitar, fingerstyle and strumming, whether you&apos;re just starting or refining your technique.
              </p>
            </div>
            <Link
              href="/contact-us"
              className="square-fill inline-flex min-h-12 shrink-0 items-center self-start rounded-full border border-[#f3ead9]/40 px-6 text-base font-semibold hover:border-[#f3ead9] sm:self-auto"
            >
              Ask about lessons
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </SongPlayerProvider>
  );
}
