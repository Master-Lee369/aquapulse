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

const SESSION_HEADLINE_KEY = 'aquapulse_hero_headline_seen';

function hasHeadlineSeenThisSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_HEADLINE_KEY) === '1';
  } catch {
    return false;
  }
}

function markHeadlineSeenThisSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_HEADLINE_KEY, '1');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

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

// Updates DOM textContent directly via ref so zero React re-renders happen per frame.
const CountUpValue: React.FC<{
  target: number;
  suffix: string;
  formatComma?: boolean;
  active: boolean;
}> = ({ target, suffix, formatComma = false, active }) => {
  const prefersReducedMotion = useReducedMotion();
  const numRef = useRef<HTMLSpanElement | null>(null);
  const startedRef = useRef(false);

  const formatNum = (val: number) =>
    formatComma ? val.toLocaleString('en-IN') : String(val);

  useEffect(() => {
    const el = numRef.current;
    if (!el) return;

    if (prefersReducedMotion) {
      el.textContent = formatNum(target);
      return;
    }

    if (!active || startedRef.current) return;
    startedRef.current = true;

    let frameId = 0;
    const duration = 900;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (numRef.current) {
        numRef.current.textContent = formatNum(Math.round(target * eased));
      }
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [active, target, formatComma, prefersReducedMotion]);

  return (
    <span className="font-mono tabular-nums text-[28px] sm:text-[32px] font-semibold leading-none tracking-tight text-[#005453]">
      <span ref={numRef}>{prefersReducedMotion ? formatNum(target) : '0'}</span>
      <span className="text-[#16ABA9]">{suffix}</span>
    </span>
  );
};

export const HeroSection: React.FC<HeroSectionProps> = ({ isAuthenticated, onEnterDemo }) => {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const statsRef = useRef<HTMLDivElement | null>(null);
  const statsInView = useInView(statsRef, { once: true, margin: '-40px' });

  const [skipHeadlineAnim] = useState(
    () => Boolean(prefersReducedMotion) || hasHeadlineSeenThisSession()
  );

  useEffect(() => {
    markHeadlineSeenThisSession();
  }, []);

  // Pause the 3 waterline ripple rings when the hero scrolls out of view (direct DOM attr, zero setState)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        stage.dataset.heroVisible = visible ? 'true' : 'false';
      },
      { threshold: 0.02 }
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  let wordCounter = 0;

  return (
    <section className="relative bg-[#E6EFEF]">
      {/* Full-screen Hero Stage with layout/paint containment */}
      <div
        ref={stageRef}
        data-hero-visible="true"
        className="hero-stage relative min-h-[100svh] flex flex-col justify-center overflow-hidden bg-[#0A3A42] text-white"
        style={{ contain: 'layout paint' }}
      >
        {/* Image-shaped cover wrapper (1100/720) aligned identically to object-position 58% 12%
            so the 3 waterline ripple rings always lock to 58% left / 77% top of the bottle image */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute overflow-hidden"
          style={{
            aspectRatio: '1100 / 720',
            minWidth: '100%',
            minHeight: '100%',
            left: '58%',
            top: '12%',
            transform: 'translate(-58%, -12%)',
          }}
        >
          <picture>
            <source
              media="(max-width: 768px)"
              srcSet="/assets/aistudio/hero-768_0387629e.webp"
              type="image/webp"
            />
            <source
              media="(max-width: 1400px)"
              srcSet="/assets/aistudio/hero-1280_606b6a64.webp"
              type="image/webp"
            />
            <img
              src="/assets/aistudio/hero-1920_2a65192e.webp"
              alt=""
              width={1920}
              height={1257}
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover object-[58%_12%]"
            />
          </picture>

          {/* 3 thin concentric ripple rings at bottle waterline (transform + opacity only) */}
          {!prefersReducedMotion && (
            <div
              className="pointer-events-none absolute"
              style={{
                left: '58%',
                top: '77%',
                width: '260px',
                height: '76px',
                transform: 'translate(-50%, -50%)',
              }}
            >
              <span className="hero-waterline-ring hero-ring-1" />
              <span className="hero-waterline-ring hero-ring-2" />
              <span className="hero-waterline-ring hero-ring-3" />
            </div>
          )}
        </div>

        {/* Single static readability overlay (no blur) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(10,58,66,0.72) 0%, rgba(10,58,66,0.4) 38%, rgba(10,58,66,0) 62%)',
          }}
        />

        {/* Left-aligned Hero Typography & Actions (max 38% width on >= 1280px) */}
        <div className="relative z-10 max-w-[1200px] w-full mx-auto px-6 sm:px-8 pt-28 pb-44 sm:pb-48 flex flex-col items-start text-left">
          <div className="w-full max-w-xl xl:max-w-[38%]">
            <motion.p
              initial={skipHeadlineAnim ? false : { opacity: 0.6, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: skipHeadlineAnim ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="text-xs sm:text-[13px] font-medium text-[#C6ECEB] tracking-[0.06em] mb-6"
              style={{ textShadow: '0 2px 10px rgba(10, 58, 66, 0.45)' }}
            >
              Packaged Water Manufacturing · BIS IS:14543 · HSN 2201
            </motion.p>

            <h1
              className="font-headline font-semibold text-white text-[clamp(2.35rem,4.6vw,4.1rem)] leading-[1.06] tracking-[-0.025em] text-balance"
              style={{ textShadow: '0 2px 14px rgba(10, 58, 66, 0.5)' }}
            >
              {HEADLINE_LINES.map((line, lineIdx) => (
                <span key={lineIdx} className="block">
                  {line.map((word) => {
                    const idx = wordCounter++;
                    return (
                      <motion.span
                        key={`${lineIdx}-${word}`}
                        initial={skipHeadlineAnim ? false : { opacity: 0.6, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: skipHeadlineAnim ? 0 : 0.25,
                          delay: skipHeadlineAnim ? 0 : idx * 0.04,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className={`inline-block mr-[0.26em] last:mr-0 ${
                          lineIdx === 1 ? 'text-[#C6ECEB]' : 'text-white'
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
              initial={skipHeadlineAnim ? false : { opacity: 0.6, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: skipHeadlineAnim ? 0 : 0.25,
                delay: skipHeadlineAnim ? 0 : 0.14,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="mt-7 text-[15px] sm:text-[17px] leading-[1.68] text-white/95 max-w-[42ch]"
              style={{ textShadow: '0 2px 12px rgba(10, 58, 66, 0.45)' }}
            >
              Track multi-brand bottling runs, verify batch TDS and pH lab sign-offs, and reconcile every GST invoice and sub-brand payment in one calm ledger.
            </motion.p>

            <motion.div
              initial={skipHeadlineAnim ? false : { opacity: 0.6, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: skipHeadlineAnim ? 0 : 0.25,
                delay: skipHeadlineAnim ? 0 : 0.22,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="mt-9 flex flex-wrap items-center gap-4"
            >
              <Link
                to={isAuthenticated ? '/workspace' : '/register'}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#C6ECEB] text-[#005453] px-7 py-3.5 text-sm font-semibold whitespace-nowrap shadow-[0_8px_20px_rgba(0,84,83,0.28)] hover:bg-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6ECEB]"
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
                  className="inline-flex items-center justify-center rounded-full border border-white/50 bg-[#005453]/45 text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-[#005453]/65 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6ECEB]"
                >
                  Preview sample plant
                </button>
              ) : (
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center rounded-full border border-white/50 bg-[#005453]/45 text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-[#005453]/65 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6ECEB]"
                >
                  See how it works
                </a>
              )}
            </motion.div>
          </div>
        </div>

        {/* Scroll hint with small falling droplet and ripple */}
        <motion.a
          href="#features"
          initial={skipHeadlineAnim ? false : { opacity: 0.6 }}
          animate={{ opacity: 1 }}
          transition={{ duration: skipHeadlineAnim ? 0 : 0.25, delay: skipHeadlineAnim ? 0 : 0.2 }}
          className="hidden sm:flex absolute bottom-[122px] lg:bottom-[138px] right-8 lg:right-12 z-20 flex-col items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#C6ECEB]/90 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C6ECEB] rounded-md"
        >
          <span>Scroll</span>
          <span className="relative flex items-end justify-center w-9 h-9 overflow-visible" aria-hidden="true">
            <span className="scroll-hint-droplet w-[4px] h-[10px] mb-2" />
            <span className="scroll-hint-ripple absolute bottom-1 left-1/2 w-7 h-2.5" />
          </span>
        </motion.a>

        {/* Soft layered static SVG wave divider flowing into #E6EFEF */}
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
              fillOpacity="0.34"
            />
            <path
              d="M0,66 C260,18 520,108 820,64 C1090,24 1275,78 1440,58 L1440,120 L0,120 Z"
              fill="#E6EFEF"
              fillOpacity="0.6"
            />
            <path
              d="M0,82 C280,116 540,42 840,76 C1120,108 1290,62 1440,80 L1440,120 L0,120 Z"
              fill="#E6EFEF"
            />
          </svg>
        </div>
      </div>

      {/* Overlapping Stats Strip */}
      <div
        ref={statsRef}
        className="relative z-20 max-w-[1200px] mx-auto px-6 -mt-20 sm:-mt-24 pb-10"
      >
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0.6, y: 16 }}
          animate={statsInView || prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-panel bg-white/96 border border-white shadow-[0_4px_16px_rgba(0,84,83,0.08)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#C6ECEB]/75 overflow-hidden"
        >
          {HERO_STATS.map((stat, idx) => (
            <div
              key={stat.label}
              className={`px-6 py-6 sm:px-7 sm:py-7 flex flex-col gap-1.5 ${
                idx % 2 === 1 ? 'border-l border-[#C6ECEB]/75 lg:border-l-0' : ''
              }`}
            >
              <CountUpValue
                target={stat.target}
                suffix={stat.suffix}
                formatComma={stat.formatComma}
                active={statsInView}
              />
              <p className="text-sm font-semibold text-[#005453] mt-1">{stat.label}</p>
              <p className="text-xs text-[#005453]/70">{stat.detail}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
};
