'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bars3Icon, XMarkIcon, UserIcon, CogIcon, ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import SignInDialog from '@/components/SignInDialog';

const navigation = [
  { name: 'Home', href: '/' },
  { name: 'Music', href: '/music' },
  { name: 'Blog', href: '/blog' },
  { name: 'Contact', href: '/contact-us' },
];

export default function Navigation() {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [hasTeacherAccess, setHasTeacherAccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [signInOpen, setSignInOpen] = useState(false);
  const [afterSignIn, setAfterSignIn] = useState<string | null>(null);
  const isSuperAdmin = user?.email === 'grantmatai@gmail.com';
  const portalLabel = isSuperAdmin ? 'Admin Panel' : 'Teacher Portal';

  const checkTeacherAccess = async (userEmail?: string) => {
    if (!userEmail) {
      setHasTeacherAccess(false);
      return;
    }

    if (userEmail === 'grantmatai@gmail.com') {
      setHasTeacherAccess(true);
      return;
    }

    const { data, error } = await supabase
      .from('teachers')
      .select('id')
      .eq('email', userEmail)
      .eq('is_active', true)
      .single();

    setHasTeacherAccess(!error && !!data);
  };

  useEffect(() => {
    // Read the saved session straight from storage (no network) so the header
    // knows you're signed in right away on every page, instead of showing
    // "Sign In" while it asks the server.
    let active = true;
    const apply = (nextUser: User | null) => {
      if (!active) return;
      setUser(nextUser);
      setLoading(false);
      // Run the teacher lookup outside the auth callback: awaiting a Supabase
      // query inside onAuthStateChange can stall the auth client.
      setTimeout(() => { if (active) checkTeacherAccess(nextUser?.email); }, 0);
    };

    supabase.auth.getSession().then(({ data: { session } }) => apply(session?.user ?? null));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      apply(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const handleSignIn = () => {
    setAfterSignIn(null);
    setSignInOpen(true);
  };
  const closeSignIn = useCallback(() => setSignInOpen(false), []);

  // Other parts of the site can open sign-in, e.g. the home page's student link:
  // window.dispatchEvent(new CustomEvent('chiefs:sign-in', { detail: { next: '/portal' } }))
  useEffect(() => {
    const open = (event: Event) => {
      setAfterSignIn((event as CustomEvent<{ next?: string }>).detail?.next ?? null);
      setSignInOpen(true);
    };
    window.addEventListener('chiefs:sign-in', open);
    return () => window.removeEventListener('chiefs:sign-in', open);
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#1f1612]">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8" aria-label="Global">
        <div className="flex shrink-0 lg:flex-1">
          <Link href="/" className="-m-1.5 p-1.5 flex items-center space-x-3 whitespace-nowrap">
            <div className="h-12 w-12 flex items-center justify-center">
              <img 
                src="/guitar-logo.png" 
                alt="Chief's Music Logo" 
                className="w-10 h-10 object-contain"
              />
            </div>
            <div>
              <span className="text-white font-bold text-xl">Chief&apos;s Music</span>
              <p className="text-white text-opacity-80 text-sm">Guitar & Lessons</p>
            </div>
          </Link>
        </div>
        
        <div className="flex lg:hidden">
          <button
            type="button"
            className="-m-2.5 inline-flex items-center justify-center rounded-md p-2.5 text-white"
            onClick={() => setMobileMenuOpen(true)}
          >
            <span className="sr-only">Open main menu</span>
            <Bars3Icon className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
        
        <div className="hidden lg:ml-8 lg:flex lg:gap-x-7 xl:gap-x-12">
          {navigation.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className="text-sm font-semibold leading-6 text-white hover:text-white hover:text-opacity-80 transition-colors"
            >
              {item.name}
            </Link>
          ))}
          
          {/* Show authentication-based navigation items */}
          {loading ? null : user ? (
            <>
              <Link
                href="/portal"
                className="text-sm font-semibold leading-6 text-white hover:text-white hover:text-opacity-80 transition-colors"
              >
                Student Portal
              </Link>
              {hasTeacherAccess && (
                <Link
                  href="/admin"
                  className="text-sm font-semibold leading-6 text-white hover:text-white hover:text-opacity-80 transition-colors"
                >
                  {portalLabel}
                </Link>
              )}
              <button
                onClick={handleSignOut}
                className="text-sm font-semibold leading-6 text-white hover:text-white hover:text-opacity-80 transition-colors"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              onClick={handleSignIn}
              className="text-sm font-semibold leading-6 text-white hover:text-white hover:text-opacity-80 transition-colors"
            >
              Sign In
            </button>
          )}
        </div>
        
        <div className="hidden lg:flex lg:flex-1 lg:justify-end">
        </div>
      </nav>
      
      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden">
          <div className="fixed inset-0 z-50" />
          <div className="fixed inset-y-0 right-0 z-50 w-full overflow-y-auto px-6 py-6 sm:max-w-sm sm:ring-1 sm:ring-gray-900/10" style={{backgroundColor: '#1f1612'}}>
            <div className="flex items-center justify-between">
              <Link href="/" className="-m-1.5 p-1.5 flex items-center space-x-2">
                <div className="h-8 w-8 flex items-center justify-center">
                  <img 
                    src="/guitar-logo.png" 
                    alt="Chief's Music Logo" 
                    className="w-full h-full object-contain filter brightness-0 invert"
                  />
                </div>
                <span className="text-white font-bold">Chief&apos;s Music</span>
              </Link>
              <button
                type="button"
                className="-m-2.5 rounded-md p-2.5 text-white"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="sr-only">Close menu</span>
                <XMarkIcon className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-6 flow-root">
              <div className="-my-6 divide-y divide-gray-500/10">
                <div className="space-y-2 py-6">
                  {navigation.map((item) => (
                    <Link
                      key={item.name}
                      href={item.href}
                      className="-mx-3 block rounded-lg px-3 py-2 text-base font-semibold leading-7 text-white hover:bg-white hover:bg-opacity-20 hover:text-white"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {item.name}
                    </Link>
                  ))}
                  
                  {/* Show authentication-based navigation items */}
                  {loading ? null : user ? (
                    <>
                      <Link
                        href="/portal"
                        className="flex items-center -mx-3 rounded-lg px-3 py-2 text-base font-semibold leading-7 text-white hover:bg-white hover:bg-opacity-20 hover:text-white"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <UserIcon className="mr-3 h-5 w-5" />
                        Student Portal
                      </Link>
                      {hasTeacherAccess && (
                        <Link
                          href="/admin"
                          className="flex items-center -mx-3 rounded-lg px-3 py-2 text-base font-semibold leading-7 text-white hover:bg-white hover:bg-opacity-20 hover:text-white"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          <CogIcon className="mr-3 h-5 w-5" />
                          {portalLabel}
                        </Link>
                      )}
                      <button
                        onClick={() => {
                          handleSignOut();
                          setMobileMenuOpen(false);
                        }}
                        className="flex items-center -mx-3 rounded-lg px-3 py-2 text-base font-semibold leading-7 text-white hover:bg-white hover:bg-opacity-20 hover:text-white w-full text-left"
                      >
                        <ArrowRightOnRectangleIcon className="mr-3 h-5 w-5" />
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        handleSignIn();
                        setMobileMenuOpen(false);
                      }}
                      className="flex items-center -mx-3 rounded-lg px-3 py-2 text-base font-semibold leading-7 text-white hover:bg-white hover:bg-opacity-20 hover:text-white w-full text-left"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <SignInDialog open={signInOpen} onClose={closeSignIn} next={afterSignIn} />
    </header>
  );
}
