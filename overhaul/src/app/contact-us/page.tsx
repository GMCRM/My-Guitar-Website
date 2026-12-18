import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import ContactForm from './ContactForm';

export const metadata = {
  title: "Contact | Chief's Music",
  description: 'Ask Matai Cross about guitar lessons, collaborations or performances.',
};

export default function ContactPage() {
  return (
    <>
      <Navigation />
      <main className="bg-[#f6f1e7] text-[#2b1d14]">
        <header className="bg-[#1f1612] px-5 pb-14 pt-16 text-[#f3ead9] sm:px-10 lg:px-16 lg:pb-16 lg:pt-24">
          <div className="mx-auto max-w-5xl">
            <h1 className="font-serif text-5xl font-semibold leading-none sm:text-7xl">Get in touch</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#e8dcc6] sm:text-xl">
              Questions about lessons, my music, or playing together? Send me a message.
            </p>
          </div>
        </header>

        <div className="px-5 py-14 sm:px-10 lg:px-16 lg:py-20">
          <div className="mx-auto grid max-w-5xl gap-12 lg:grid-cols-[1fr_20rem] lg:gap-16">
            <ContactForm />

            <aside className="space-y-10 text-lg">
              <div>
                <h2 className="font-serif text-2xl font-semibold">Lessons</h2>
                <p className="mt-2 leading-relaxed text-[#4a3b2f]">
                  Beginner and intermediate guitar: strumming, fingerstyle and songwriting.
                </p>
              </div>
              <div>
                <h2 className="font-serif text-2xl font-semibold">Where</h2>
                <p className="mt-2 leading-relaxed text-[#4a3b2f]">Near Kansas City, Missouri.</p>
              </div>
              <div>
                <h2 className="font-serif text-2xl font-semibold">When you&apos;ll hear back</h2>
                <p className="mt-2 leading-relaxed text-[#4a3b2f]">
                  Usually within 24 to 48 hours. For lessons, I&apos;ll send a few times that work and we can talk through your goals.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
