import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface HeroSectionProps {
  isAuthenticated: boolean;
  onEnterDemo?: () => void;
}

const HEADLINE_LINES = [
  ['Every', 'drop', 'counted.'],
  ['Every', 'rupee', 'tracked.'],
] as const;

const VIDEO_CANDIDATES = [
  '/videos/hero.mp4',
  '/assets/aistudio/Water_surface_with_ripples_8882d35c_c38d0438.mp4',
] as const;

const BUBBLE_CLASSES = [
  'bubble-pos-1',
  'bubble-pos-2',
  'bubble-pos-3',
  'bubble-pos-4',
  'bubble-pos-5',
  'bubble-pos-6',
  'bubble-pos-7',
] as const;

const DROPLET_CLASSES = [
  'droplet-pos-1',
  'droplet-pos-2',
  'droplet-pos-3',
  'droplet-pos-4',
  'droplet-pos-5',
] as const;

interface HeroStat {
  target: number;
  suffix: string;
  label: string;
  detail: string;
  formatComma?: boolean;
}

const HERO_STATS: HeroStat[] = [
  {
    target: 12400,
    suffix: '+',
    label: 'Cases per shift',
    detail: 'Tracked across active lines',
    formatComma: true,
  },
  {
    target: 18,
    suffix: '%',
    label: 'GST tax split',
    detail: 'HSN 22011010 compliant',
  },
  {
    target: 65,
    suffix: ' ppm',
    label: 'Target TDS check',
    detail: 'BIS IS:14543 lab sign-off',
  },
  {
    target: 100,
    suffix: '%',
    label: 'Ledger traceability',
    detail: 'Sub-brand payments & audits',
  },
];

const CountUpValue: React.FC<{
  target: number;
  suffix: string;
  formatComma?: boolean;
  active: boolean;
}> = ({ target, suffix, formatComma = false, active }) => {
  const prefersReducedMotion = useReducedMotion();
  const [value, setValue] = useState(prefersReducedMotion ? target : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setValue(target);
      return;
    }
    if (!active) return;

    let frameId = 0;
    const duration = 1250;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [active, target, prefersReducedMotion]);

  const formatted = formatComma ? value.toLocaleString('en-IN') : String(value);

  return (
    <span className="font-mono tabular-nums text-[28px] sm:text-[32px] font-semibold leading-none tracking-tight text-deep-teal">
      {formatted}
      <span className="text-vibrant-aqua">{suffix}</span>
    </span>
  );
};

export const HeroSection: React.FC<HeroSectionProps> = ({ isAuthenticated, onEnterDemo }) => {
  const prefersReducedMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const statsRef = useRef<HTMLDivElement | null>(null);
  const statsInView = useInView(statsRef, { once: true, margin: '-40px' });

  const [sourceIndex, setSourceIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [videoExhausted, setVideoExhausted] = useState(false);

  const activeSource = !videoExhausted ? VIDEO_CANDIDATES[sourceIndex] : null;

  useEffect(() => {
    if (prefersReducedMotion || !videoRef.current || !activeSource) return;
    const el = videoRef.current;
    el.load();
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay may be blocked on strict browsers; animated fallback stays visible cleanly.
      });
    }
  }, [activeSource, prefersReducedMotion]);

  const handleVideoError = () => {
    setVideoReady(false);
    if (sourceIndex < VIDEO_CANDIDATES.length - 1) {
      setSourceIndex((idx) => idx + 1);
    } else {
      setVideoExhausted(true);
    }
  };

  let wordCounter = 0;

  return (
    <section className="relative bg-mist">
      {/* Full-screen Hero Stage */}
      <div className="relative min-h-[100svh] flex flex-col justify-center overflow-hidden bg-deep-teal-dark text-white">
        {/* Always-present animated teal-to-aqua gradient + floating glass bubbles fallback */}
        <div className="hero-gradient-bg absolute inset-0" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full bg-light-aqua/14 blur-3xl" />
          <div className="absolute top-1/3 -right-24 w-[520px] h-[520px] rounded-full bg-vibrant-aqua/22 blur-3xl" />
          {BUBBLE_CLASSES.map((cls) => (
            <span key={cls} className={`glass-bubble absolute ${cls}`} />
          ))}
        </div>

        {/* Video background slot (/public/videos/hero.mp4 with /public/images/hero-poster.jpg poster) */}
        {activeSource && !prefersReducedMotion && (
          <video
            key={activeSource}
            ref={videoRef}
            src={activeSource}
            muted
            loop
            playsInline
            autoPlay
            preload="auto"
            poster="/images/hero-poster.jpg"
            onCanPlay={(e) => {
              if (e.currentTarget.readyState >= 2) {
                setVideoReady(true);
              }
            }}
            onError={handleVideoError}
            className={`absolute inset-0 w-full h-full object-cover scale-[1.08] origin-top-left transition-opacity duration-1000 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />
        )}

        {/* Measured contrast scrim so white typography passes AA cleanly on every frame */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#00201F]/72 via-[#003736]/52 to-[#003736]/88"
        />

        {/* Subtle falling water droplets and bottom surface ripples */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[82px] sm:bottom-[98px] h-40 overflow-hidden"
        >
          {DROPLET_CLASSES.map((cls) => (
            <div key={cls} className={`absolute bottom-4 -translate-x-1/2 ${cls}`}>
              <span className="water-droplet block w-[5px] h-[14px] mx-auto" />
              <span className="water-ripple-ring absolute top-full left-1/2 w-[110px] h-[22px]" />
            </div>
          ))}
        </div>

        {/* Hero Typography & Actions */}
        <div className="relative z-10 max-w-[1200px] w-full mx-auto px-6 pt-32 pb-44 sm:pb-48 flex flex-col items-center text-center">
          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="text-xs sm:text-[13px] font-medium text-light-aqua/90 tracking-[0.04em] mb-6"
          >
            Packaged Water Manufacturing · BIS IS:14543 · HSN 2201
          </motion.p>

          <h1 className="font-headline font-semibold text-white text-[clamp(2.35rem,5.4vw,4.35rem)] leading-[1.08] tracking-[-0.025em] max-w-4xl text-balance">
            {HEADLINE_LINES.map((line, lineIdx) => (
              <span key={lineIdx} className="block">
                {line.map((word) => {
                  const idx = wordCounter++;
                  return (
                    <motion.span
                      key={`${lineIdx}-${word}`}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.55,
                        delay: prefersReducedMotion ? 0 : 0.1 + idx * 0.085,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`inline-block mr-[0.26em] last:mr-0 ${
                        lineIdx === 1 ? 'text-light-aqua' : 'text-white'
                      }`}
                    >
                      {word}
                    </motion.span>
                  );
                })}
              </span>
            ))}
          </h1>

          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.5,
              delay: prefersReducedMotion ? 0 : 0.62,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="mt-6 text-[15px] sm:text-[17px] leading-[1.65] text-white/82 max-w-[58ch]"
          >
            Track multi-brand bottling runs, verify batch TDS and pH lab sign-offs, and reconcile every GST invoice and sub-brand payment in one calm ledger.
          </motion.p>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.5,
              delay: prefersReducedMotion ? 0 : 0.78,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
          >
            <Link
              to={isAuthenticated ? '/workspace' : '/register'}
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-7 py-3.5 text-sm font-semibold whitespace-nowrap shadow-[0_12px_32px_rgba(22,171,169,0.34)] hover:brightness-105 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
            >
              <span>{isAuthenticated ? 'Open workspace' : 'Register your company'}</span>
              <ArrowRight
                className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>

            {onEnterDemo && !isAuthenticated ? (
              <button
                type="button"
                onClick={onEnterDemo}
                className="inline-flex items-center justify-center rounded-full border border-light-aqua/45 bg-white/10 backdrop-blur-md text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-white/18 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
              >
                Preview sample plant
              </button>
            ) : (
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-full border border-light-aqua/45 bg-white/10 backdrop-blur-md text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-white/18 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
              >
                See how it works
              </a>
            )}
          </motion.div>
        </div>

        {/* Soft layered SVG wave divider flowing into the #E6EFEF mist surface */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[-1px] z-10 w-full leading-none"
        >
          <svg
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            className="block w-full h-[64px] sm:h-[92px] lg:h-[112px]"
          >
            <path
              d="M0,48 C220,96 420,10 680,46 C960,84 1190,18 1440,54 L1440,120 L0,120 Z"
              fill="#C6ECEB"
              fillOpacity="0.28"
            />
            <path
              d="M0,66 C260,18 520,108 820,64 C1090,24 1275,78 1440,58 L1440,120 L0,120 Z"
              fill="#E6EFEF"
              fillOpacity="0.55"
            />
            <path
              d="M0,82 C280,116 540,42 840,76 C1120,108 1290,62 1440,80 L1440,120 L0,120 Z"
              fill="#E6EFEF"
            />
          </svg>
        </div>
      </div>

      {/* Overlapping Glass Stats Strip with Count-Up Numbers */}
      <div
        ref={statsRef}
        className="relative z-20 max-w-[1200px] mx-auto px-6 -mt-20 sm:-mt-24 pb-8"
      >
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          animate={statsInView || prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-panel bg-surface/82 backdrop-blur-xl border border-white/75 shadow-[0_20px_54px_rgba(0,84,83,0.12)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border-subtle/80 overflow-hidden"
        >
          {HERO_STATS.map((stat, idx) => (
            <div
              key={stat.label}
              className={`px-6 py-6 sm:px-7 sm:py-7 flex flex-col gap-1.5 ${
                idx % 2 === 1 ? 'border-l border-border-subtle/80 lg:border-l-0' : ''
              }`}
            >
              <CountUpValue
                target={stat.target}
                suffix={stat.suffix}
                formatComma={stat.formatComma}
                active={statsInView}
              />
              <p className="text-sm font-semibold text-deep-teal mt-1">{stat.label}</p>
              <p className="text-xs text-muted">{stat.detail}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};
