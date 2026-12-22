import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface CtaRippleBandProps {
  isAuthenticated: boolean;
}

export const CtaRippleBand: React.FC<CtaRippleBandProps> = ({ isAuthenticated }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section id="pricing" className="bg-mist py-16 lg:py-24 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-6">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0.6, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '300px 0px', amount: 'some' }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-panel bg-gradient-to-br from-[#005453] via-[#066968] to-[#16ABA9] px-8 py-14 sm:px-14 sm:py-16 lg:py-20 text-white shadow-[0_6px_20px_rgba(0,84,83,0.14)]"
        >
          {/* Animated concentric water ripple rings */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <span className="cta-ripple-ring cta-ripple-delay-1 absolute left-1/2 top-1/2 w-[320px] h-[320px]" />
            <span className="cta-ripple-ring cta-ripple-delay-2 absolute left-1/2 top-1/2 w-[320px] h-[320px]" />
            <span className="cta-ripple-ring cta-ripple-delay-3 absolute left-1/2 top-1/2 w-[320px] h-[320px]" />
            <div
              className="absolute -top-24 -right-20 w-[400px] h-[400px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(198,236,235,0.22) 0%, rgba(198,236,235,0) 70%)',
              }}
            />
            <div
              className="absolute -bottom-24 -left-20 w-[360px] h-[360px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(0,32,31,0.34) 0%, rgba(0,32,31,0) 70%)',
              }}
            />
          </div>

          <div className="relative z-10 max-w-2xl mx-auto text-center space-y-6">
            <p className="text-xs font-semibold text-light-aqua tracking-[0.04em]">
              Simple plant-wide pricing
            </p>
            <h2 className="font-headline text-[30px] sm:text-[38px] lg:text-[44px] leading-[1.1] tracking-[-0.025em] font-semibold text-white text-balance">
              Ready to run every bottling shift on one ledger?
            </h2>
            <p className="text-[15px] sm:text-[16px] leading-[1.65] text-white/85 max-w-xl mx-auto">
              Start your company workspace with production, GST billing, purchases, inventory alerts, reports, and read-only sub-brand portals included under one account.
            </p>

            <div className="pt-3 flex flex-wrap items-center justify-center gap-4">
              <Link
                to={isAuthenticated ? '/workspace' : '/register'}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-light-aqua text-deep-teal-deepest px-7 py-3.5 text-sm font-semibold whitespace-nowrap shadow-[0_12px_28px_rgba(0,32,31,0.22)] hover:bg-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>{isAuthenticated ? 'Open workspace' : 'Register your company'}</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>

              {!isAuthenticated && (
                <Link
                  to="/"
                  className="inline-flex items-center justify-center rounded-full border border-light-aqua/55 bg-white/12 text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Login
                </Link>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
