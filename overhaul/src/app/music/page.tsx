import Link from 'next/link';
import { ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import SongList from '@/components/home/SongList';
import { SongPlayerProvider } from '@/components/home/SongPlayer';
import PerformanceGallery from '@/components/music/PerformanceGallery';
import PlayAllButton from '@/components/music/PlayAllButton';
import { loadPerformances, loadSongs } from '@/lib/showcase';

export const revalidate = 300;

export const metadata = {
  title: "Music | Chief's Music",
  description: 'Original songs and live acoustic performances by Matai Cross.',
};

const YOUTUBE_CHANNEL = 'https://www.youtube.com/@grantmataicross8825/featured';

export default async function MusicPage() {
  const [songs, performances] = await Promise.all([loadSongs(), loadPerformances()]);
  const empty = songs.length === 0 && performances.length === 0;

  return (
    <SongPlayerProvider songs={songs}>
      <Navigation />
      <main>
        <header className="bg-[#1f1612] px-5 pb-16 pt-16 text-[#f3ead9] sm:px-10 lg:px-16 lg:pb-20 lg:pt-24">
          <div className="mx-auto max-w-5xl">
            <h1 className="font-serif text-5xl font-semibold leading-none sm:text-7xl">Music</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#e8dcc6] sm:text-xl">
              Original songs and live performances. Songs keep playing while you look around the site.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <PlayAllButton />
              {performances.length > 0 && (
                <a
                  href="#performances"
                  className="inline-flex min-h-12 items-center rounded-full border border-[#f3ead9]/40 px-6 text-base font-semibold hover:border-[#f3ead9]"
                >
                  Watch performances
                </a>
              )}
            </div>
          </div>
        </header>

        <SongList />

        <PerformanceGallery performances={performances} />

        {empty && (
          <section className="bg-[#f6f1e7] px-5 py-20 text-[#2b1d14] sm:px-10">
            <div className="mx-auto max-w-3xl">
              <p className="text-lg text-[#6b5a4a]">New recordings are on the way. In the meantime, my videos are on YouTube.</p>
            </div>
          </section>
        )}

        <section className="border-t border-white/10 bg-[#1f1612] px-5 py-16 text-[#f3ead9] sm:px-10 lg:px-16">
          <div className="mx-auto flex max-w-5xl flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-3xl font-semibold">Want to play these?</h2>
              <p className="mt-2 max-w-lg text-lg text-[#e8dcc6]">
                I teach fingerstyle and strumming, and we can learn any of these songs together.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/contact-us"
                className="inline-flex min-h-12 items-center rounded-full bg-[#f3ead9] px-6 text-base font-semibold text-[#1f1612] hover:bg-white"
              >
                Ask about lessons
              </Link>
              <a
                href={YOUTUBE_CHANNEL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[#f3ead9]/40 px-6 text-base font-semibold hover:border-[#f3ead9]"
              >
                YouTube channel
                <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </SongPlayerProvider>
  );
}
