import React, { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ArrowUp, Check, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AquaPulseLogo } from '../AquaPulseLogo';
import { WaveDivider } from './WaveDivider';

const FOOTER_COLUMNS = [
  {
    heading: 'Product',
    links: [
      { label: 'Features', href: '#features', isRoute: false },
      { label: 'How it works', href: '#how-it-works', isRoute: false },
      { label: 'Pack formats', href: '#products', isRoute: false },
      { label: 'Pricing', href: '#pricing', isRoute: false },
    ],
  },
  {
    heading: 'Operations',
    links: [
      { label: 'Production & QC', href: '#features', isRoute: false },
      { label: 'Purchases', href: '#features', isRoute: false },
      { label: 'Inventory', href: '#features', isRoute: false },
      { label: 'Reports & exports', href: '#features', isRoute: false },
    ],
  },
  {
    heading: 'Compliance',
    links: [
      { label: 'GST HSN 22011010', href: '#features', isRoute: false },
      { label: 'BIS IS:14543 QC', href: '#products', isRoute: false },
      { label: 'Audit Trail', href: '#features', isRoute: false },
      { label: 'Role Isolation', href: '#features', isRoute: false },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'Login', href: '/', isRoute: true },
      { label: 'Register plant', href: '/register', isRoute: true },
      { label: 'Contact us', href: '#contact', isRoute: false },
      { label: 'Open workspace', href: '/workspace', isRoute: true },
    ],
  },
] as const;

export const LandingFooter: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [subscribed, setSubscribed] = useState(false);

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter a valid email address.');
      return;
    }
    setSubscribed(true);
    setEmail('');
  };

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <div className="relative bg-deep-teal">
      <WaveDivider topColor="#E6EFEF" bottomColor="#005453" crestColor="#16ABA9" />

      <footer
        id="contact"
        className="relative overflow-hidden bg-deep-teal text-white pt-12 pb-10 scroll-mt-20"
      >
        {/* Subtle slow-moving water ambiance */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="footer-water-layer-1 absolute -top-24 -left-24 w-[560px] h-[400px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(22,171,169,0.22) 0%, rgba(22,171,169,0) 70%)',
            }}
          />
          <div
            className="footer-water-layer-2 absolute -bottom-24 right-0 w-[600px] h-[420px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(198,236,235,0.16) 0%, rgba(198,236,235,0) 70%)',
            }}
          />
        </div>

        <div className="relative z-10 max-w-[1200px] mx-auto px-6">
          {/* Top row: Brand + Contact + Newsletter */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-12 border-b border-white/15">
            <div className="lg:col-span-5 space-y-5">
              <AquaPulseLogo size="sm" inverted />
              <p className="text-sm leading-[1.65] text-light-aqua/82 max-w-sm">
                Operations, quality control, GST invoicing, and partner ledger software designed for packaged drinking water plants.
              </p>

              <div className="space-y-2.5 text-xs text-light-aqua/85 pt-1">
                <p className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-vibrant-aqua shrink-0" aria-hidden="true" />
                  <a href="mailto:hello@aquapulse.app" className="hover:text-white transition-colors">
                    hello@aquapulse.app
                  </a>
                </p>
                <p className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-vibrant-aqua shrink-0" aria-hidden="true" />
                  <span>+91 20 6712 4400 · Mon–Sat, 9 AM–7 PM IST</span>
                </p>
                <p className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-vibrant-aqua shrink-0" aria-hidden="true" />
                  <span>Pune, Maharashtra · India</span>
                </p>
              </div>
            </div>

            {/* 4 Link Columns */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {FOOTER_COLUMNS.map((col) => (
                <div key={col.heading} className="space-y-3.5">
                  <h3 className="font-headline text-xs font-semibold text-light-aqua tracking-[0.04em]">
                    {col.heading}
                  </h3>
                  <ul className="space-y-2.5 text-sm text-white/80">
                    {col.links.map((link) => (
                      <li key={link.label}>
                        {link.isRoute ? (
                          <Link
                            to={link.href}
                            className="hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua rounded-sm"
                          >
                            {link.label}
                          </Link>
                        ) : (
                          <a
                            href={link.href}
                            className="hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua rounded-sm"
                          >
                            {link.label}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Newsletter & Social row */}
          <div className="py-8 border-b border-white/15 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1">
              <h3 className="font-headline text-base font-semibold text-white">
                Plant operations updates
              </h3>
              <p className="text-xs text-light-aqua/80">
                Occasional product notes on GST billing, QC logs, and bottling workflows.
              </p>
            </div>

            <div className="w-full lg:w-auto lg:min-w-[400px]">
              {subscribed ? (
                <div
                  role="status"
                  className="inline-flex items-center gap-2 rounded-full bg-white/12 border border-light-aqua/35 px-5 py-2.5 text-xs font-medium text-light-aqua"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Thanks for subscribing. We’ll keep updates concise.</span>
                </div>
              ) : (
                <form onSubmit={handleSubscribe} noValidate className="space-y-1.5">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <label htmlFor="footer-newsletter-email" className="sr-only">
                      Email address
                    </label>
                    <input
                      id="footer-newsletter-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="you@plantcompany.in"
                      className="flex-1 rounded-full bg-white/10 border border-white/25 px-4 py-2.5 text-sm text-white placeholder:text-light-aqua/55 focus:border-light-aqua focus:outline-none focus:bg-white/15 transition-colors"
                    />
                    <button
                      type="submit"
                      className="rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-6 py-2.5 text-xs font-semibold whitespace-nowrap hover:brightness-105 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
                    >
                      Subscribe
                    </button>
                  </div>
                  {error && (
                    <p role="alert" className="text-xs text-light-aqua pl-4">
                      {error}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Bottom bar: Copyright, Social Icons, Back to top */}
          <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-5 text-xs text-light-aqua/75">
            <p>© {new Date().getFullYear()} AquaPulse Bottling Plant &amp; GST Workspace.</p>

            <div className="flex items-center gap-5">
              {/* Social icons */}
              <div className="flex items-center gap-3">
                <a
                  href="#contact"
                  aria-label="AquaPulse on LinkedIn"
                  className="w-9 h-9 rounded-full border border-white/20 inline-flex items-center justify-center text-light-aqua/85 hover:text-white hover:border-light-aqua hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                  </svg>
                </a>
                <a
                  href="#contact"
                  aria-label="AquaPulse on X"
                  className="w-9 h-9 rounded-full border border-white/20 inline-flex items-center justify-center text-light-aqua/85 hover:text-white hover:border-light-aqua hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                <a
                  href="#contact"
                  aria-label="AquaPulse on YouTube"
                  className="w-9 h-9 rounded-full border border-white/20 inline-flex items-center justify-center text-light-aqua/85 hover:text-white hover:border-light-aqua hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                    <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.52 3.55 12 3.55 12 3.55s-7.52 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.86.51 9.38.51 9.38.51s7.52 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8M9.55 15.57V8.43L15.82 12z" />
                  </svg>
                </a>
              </div>

              <button
                type="button"
                onClick={scrollToTop}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/8 px-4 py-2 text-xs font-semibold text-white hover:bg-white/16 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
              >
                <span>Back to top</span>
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
