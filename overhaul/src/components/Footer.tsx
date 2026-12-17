import Link from 'next/link';

interface FooterProps {
  /** Tailwind background class. Defaults to the site's espresso. */
  backgroundColor?: string;
}

const links = [
  { name: 'Music', href: '/music' },
  { name: 'Blog', href: '/blog' },
  { name: 'Lessons', href: '/contact-us' },
  { name: 'Student portal', href: '/portal' },
];

export default function Footer({ backgroundColor = 'bg-[#1f1612]' }: FooterProps) {
  return (
    <footer className={`${backgroundColor} text-[#f3ead9]`}>
      <div className="mx-auto flex max-w-7xl flex-col gap-6 border-t border-white/10 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-10 lg:px-16">
        <div>
          <p className="font-serif text-2xl font-semibold">Chief&apos;s Music</p>
          <p className="mt-1 text-sm text-[#cdbfa8]">Matai Cross · guitar and lessons</p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-[#e8dcc6] underline-offset-4 hover:text-white hover:underline">
                  {link.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="pb-8 text-center text-xs text-[#cdbfa8]">&copy; {new Date().getFullYear()} Chief&apos;s Music</p>
    </footer>
  );
}
