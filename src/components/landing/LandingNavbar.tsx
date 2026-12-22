import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AquaPulseLogo } from '../AquaPulseLogo';

interface LandingNavbarProps {
  isAuthenticated: boolean;
}

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'Contact', href: '#contact' },
] as const;

export const LandingNavbar: React.FC<LandingNavbarProps> = ({ isAuthenticated }) => {
  const headerRef = useRef<HTMLElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // Passive scroll listener that mutates a DOM data attribute directly (zero setState on scroll).
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    let lastScrolled: boolean | null = null;

    const onScroll = () => {
      const next = window.scrollY > 24;
      if (next !== lastScrolled) {
        lastScrolled = next;
        header.dataset.scrolled = next ? 'true' : 'false';
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setMenuOpen(false);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <header
      ref={headerRef}
      data-scrolled="false"
      data-menu-open={menuOpen ? 'true' : 'false'}
      className="group fixed inset-x-0 top-0 z-40 transition-colors duration-200 bg-transparent border-b border-white/10 data-[scrolled=true]:bg-[rgba(255,255,255,0.92)] data-[scrolled=true]:border-[#C6ECEB]/75 data-[scrolled=true]:shadow-[0_4px_14px_rgba(0,84,83,0.07)] data-[menu-open=true]:bg-[rgba(255,255,255,0.92)] data-[menu-open=true]:border-[#C6ECEB]/75 data-[menu-open=true]:shadow-[0_4px_14px_rgba(0,84,83,0.07)]"
    >
      <div className="max-w-[1200px] mx-auto px-6 h-[72px] flex items-center justify-between gap-8">
        <Link
          to="/landing"
          onClick={() => setMenuOpen(false)}
          className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-vibrant-aqua rounded-md"
        >
          <span className="inline-flex group-data-[scrolled=true]:hidden group-data-[menu-open=true]:hidden">
            <AquaPulseLogo size="sm" inverted />
          </span>
          <span className="hidden group-data-[scrolled=true]:inline-flex group-data-[menu-open=true]:inline-flex">
            <AquaPulseLogo size="sm" />
          </span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-8 text-sm font-medium"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="group/link relative py-1 whitespace-nowrap shrink-0 transition-colors text-white/85 hover:text-white group-data-[scrolled=true]:text-deep-teal/80 group-data-[scrolled=true]:hover:text-deep-teal group-data-[menu-open=true]:text-deep-teal/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-vibrant-aqua rounded-sm"
            >
              {item.label}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-0.5 h-[1.5px] origin-left scale-x-0 transition-transform duration-200 group-hover/link:scale-x-100 bg-light-aqua group-data-[scrolled=true]:bg-vibrant-aqua group-data-[menu-open=true]:bg-vibrant-aqua"
              />
            </a>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-4 shrink-0">
          {isAuthenticated ? (
            <Link
              to="/workspace"
              className="inline-flex items-center justify-center rounded-full px-6 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors bg-[#C6ECEB] text-[#005453] hover:bg-white shadow-[0_6px_22px_rgba(0,84,83,0.28)] group-data-[scrolled=true]:bg-[#005453] group-data-[scrolled=true]:text-white group-data-[scrolled=true]:hover:bg-[#005453]/90 group-data-[scrolled=true]:shadow-[0_6px_18px_rgba(0,84,83,0.2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16ABA9]"
            >
              Open workspace
            </Link>
          ) : (
            <>
              <Link
                to="/"
                className="text-sm font-semibold whitespace-nowrap shrink-0 px-3 py-2 rounded-full transition-colors text-white/95 hover:text-white hover:bg-white/12 group-data-[scrolled=true]:text-[#005453] group-data-[scrolled=true]:hover:bg-[#E6EFEF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16ABA9]"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-full px-5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors bg-[#C6ECEB] text-[#005453] hover:bg-white shadow-[0_6px_22px_rgba(0,84,83,0.3)] group-data-[scrolled=true]:bg-[#005453] group-data-[scrolled=true]:text-white group-data-[scrolled=true]:hover:bg-[#005453]/90 group-data-[scrolled=true]:shadow-[0_6px_18px_rgba(0,84,83,0.22)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#16ABA9]"
              >
                Register your company
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors cursor-pointer text-white hover:bg-white/15 group-data-[scrolled=true]:text-deep-teal group-data-[scrolled=true]:hover:bg-mist group-data-[menu-open=true]:text-deep-teal group-data-[menu-open=true]:hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua"
        >
          {menuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
        </button>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="lg:hidden bg-[rgba(255,255,255,0.96)] border-b border-[#C6ECEB]/75 shadow-[0_6px_18px_rgba(0,84,83,0.09)]"
          >
            <nav aria-label="Mobile navigation" className="max-w-[1200px] mx-auto px-6 py-5 flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="py-3 text-sm font-medium text-deep-teal hover:text-vibrant-aqua border-b border-border-subtle/50 last:border-b-0 transition-colors"
                >
                  {item.label}
                </a>
              ))}

              <div className="pt-4 mt-2 flex flex-col sm:flex-row gap-3">
                {isAuthenticated ? (
                  <Link
                    to="/workspace"
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex items-center justify-center rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-6 py-3 text-sm font-semibold whitespace-nowrap hover:opacity-95 transition-opacity"
                  >
                    Open workspace
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/"
                      onClick={() => setMenuOpen(false)}
                      className="inline-flex items-center justify-center rounded-full border border-border-strong px-6 py-3 text-sm font-semibold text-deep-teal hover:bg-mist whitespace-nowrap transition-colors"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMenuOpen(false)}
                      className="inline-flex items-center justify-center rounded-full bg-deep-teal text-on-deep-teal px-6 py-3 text-sm font-semibold hover:bg-deep-teal-dark whitespace-nowrap transition-colors"
                    >
                      Register your company
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
