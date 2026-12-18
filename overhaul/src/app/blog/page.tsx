import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import BlogBrowser from '@/components/blog/BlogBrowser';
import { loadAllPosts } from '@/lib/showcase';

export const revalidate = 300;

export const metadata = {
  title: "Blog | Chief's Music",
  description: 'Notes on guitar, songwriting, practice and teaching from Matai Cross.',
};

export default async function BlogPage() {
  const posts = await loadAllPosts();

  return (
    <>
      <Navigation />
      <main className="min-h-screen bg-[#f6f1e7] text-[#2b1d14]">
        <header className="bg-[#1f1612] px-5 pb-14 pt-16 text-[#f3ead9] sm:px-10 lg:px-16 lg:pb-16 lg:pt-24">
          <div className="mx-auto max-w-5xl">
            <h1 className="font-serif text-5xl font-semibold leading-none sm:text-7xl">Blog</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#e8dcc6] sm:text-xl">
              Notes on guitar, songwriting, practice and teaching.
            </p>
          </div>
        </header>
        <div className="px-5 py-14 sm:px-10 lg:px-16 lg:py-20">
          <div className="mx-auto max-w-5xl">
            <BlogBrowser posts={posts} />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
