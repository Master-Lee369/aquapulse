import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import bottlingPlantImg from '../../assets/images/bottling_plant_hero_1797496992171.jpg';
import bottlePourImg from '../../assets/images/aquapulse_bottle_pour_1797496596397.jpg';

const STEPS = [
  {
    number: '01',
    title: 'Register your plant & GSTIN',
    description:
      'Set up your company profile, plant code, BIS IS:14543 and FSSAI licenses in minutes under a single admin login.',
  },
  {
    number: '02',
    title: 'Add OEM sub-brands & rates',
    description:
      'Configure private-label quotas, per-case pricing, and invite each sub-brand owner to a strictly scoped read-only portal.',
  },
  {
    number: '03',
    title: 'Log shifts, stock & lab QC',
    description:
      'Record production batches by unit, receive vendor purchases into inventory, and clear TDS and pH checks before dispatch.',
  },
  {
    number: '04',
    title: 'Invoice, collect & reconcile',
    description:
      'Issue GST bills, send payment reminders, accept verified online balance payments, and export PDF, Excel, or CSV statements.',
  },
] as const;

export const HowItWorksSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const stepsRef = useRef<HTMLDivElement | null>(null);
  const videoContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const stepsInView = useInView(stepsRef, { once: true, amount: 'some' });
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [fallbackImgErr, setFallbackImgErr] = useState(false);

  // Lazy-load the process video only when scrolled near the viewport
  useEffect(() => {
    if (prefersReducedMotion || !videoContainerRef.current) return;
    const node = videoContainerRef.current;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoadVideo(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadVideo(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (!shouldLoadVideo || !videoRef.current || prefersReducedMotion) return;
    const el = videoRef.current;
    el.load();
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback image stays visible cleanly when autoplay is restricted
      });
    }
  }, [shouldLoadVideo, prefersReducedMotion]);

  return (
    <section id="how-it-works" className="bg-surface py-16 lg:py-24 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="max-w-2xl mb-12 lg:mb-14 space-y-3">
          <p className="text-xs font-semibold text-vibrant-aqua tracking-[0.04em]">
            How it works
          </p>
          <h2 className="font-headline text-[30px] sm:text-[36px] lg:text-[42px] leading-[1.12] tracking-[-0.02em] font-semibold text-deep-teal text-balance">
            Four steps from filling line to cleared payment.
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left: 4 numbered steps connected by an animated vertical water line */}
          <div ref={stepsRef} className="lg:col-span-6 relative">
            {/* Base water track */}
            <div
              aria-hidden="true"
              className="absolute left-[23px] top-6 bottom-6 w-[3px] rounded-full bg-light-aqua/65 overflow-hidden"
            >
              <motion.div
                initial={prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                animate={stepsInView || prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-full h-full origin-top bg-gradient-to-b from-vibrant-aqua via-deep-teal to-vibrant-aqua"
              >
                <span className="water-line-glint block w-full h-16 bg-gradient-to-b from-transparent via-white/80 to-transparent" />
              </motion.div>
            </div>

            <ol className="relative space-y-7 lg:space-y-8">
              {STEPS.map((step, idx) => (
                <motion.li
                  key={step.number}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
                  animate={stepsInView || prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.48,
                    delay: prefersReducedMotion ? 0 : 0.12 + idx * 0.14,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="flex items-start gap-5"
                >
                  <div className="relative z-10 shrink-0 w-12 h-12 rounded-full bg-surface border-2 border-vibrant-aqua shadow-[0_6px_18px_rgba(22,171,169,0.2)] flex items-center justify-center font-mono tabular-nums text-sm font-semibold text-deep-teal">
                    {step.number}
                  </div>
                  <div className="pt-1 pb-2">
                    <h3 className="font-headline text-lg font-semibold text-deep-teal">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-[1.65] text-muted max-w-md">
                      {step.description}
                    </p>
                  </div>
                </motion.li>
              ))}
            </ol>
          </div>

          {/* Right: Lazy-loaded video slot (/public/videos/process.mp4) with high-res fallback */}
          <div
            ref={videoContainerRef}
            className="lg:col-span-6 relative rounded-panel overflow-hidden border border-border-subtle bg-deep-teal-dark min-h-[340px] lg:min-h-full shadow-[0_22px_54px_rgba(0,84,83,0.12)]"
          >
            {/* Always-visible lazy-loaded visual fallback beneath the video */}
            {!fallbackImgErr ? (
              <img
                src={bottlingPlantImg}
                alt="Automated stainless steel packaged drinking water bottling line"
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setFallbackImgErr(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-deep-teal to-vibrant-aqua flex items-center justify-center p-10 text-white">
                <p className="font-headline text-xl font-semibold">High-Speed Bottling Workflow</p>
              </div>
            )}

            {/* Video layer (/public/videos/process.mp4) mounted only when near viewport */}
            {shouldLoadVideo && !videoFailed && !prefersReducedMotion && (
              <video
                ref={videoRef}
                src="/videos/process.mp4"
                muted
                loop
                playsInline
                autoPlay
                preload="none"
                poster={bottlePourImg}
                onCanPlay={(e) => {
                  if (e.currentTarget.readyState >= 2) {
                    setVideoReady(true);
                  }
                }}
                onError={() => {
                  setVideoReady(false);
                  setVideoFailed(true);
                }}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
                  videoReady ? 'opacity-100' : 'opacity-0'
                }`}
                aria-hidden="true"
              />
            )}

            {/* Subtle scrim + quiet editorial caption */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#00201F]/80 via-[#003736]/35 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-6 flex items-end justify-between gap-4 text-white">
              <div>
                <p className="font-headline text-base font-semibold">
                  End-to-end plant traceability
                </p>
                <p className="text-xs text-light-aqua/85 mt-0.5">
                  Rinsing · Filling · QC Sign-Off · GST Dispatch
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
