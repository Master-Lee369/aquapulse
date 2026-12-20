import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface HeroSectionProps {
  isAuthenticated: boolean;
  onEnterDemo?: () => void;
}

const HERO_BUBBLE_SRC = '/assets/aistudio/hero-bubble_b598b77a.mp4';
const HERO_CALM_SRC = '/assets/aistudio/hero-calm_fb6afba6.mp4';
const HERO_POSTER_SRC = '/assets/aistudio/hero-poster_4bf421d2.jpg';

const HEADLINE_LINES = [
  ['Every', 'drop', 'counted.'],
  ['Every', 'rupee', 'tracked.'],
] as const;

const FALLBACK_BUBBLES = [
  'bubble-pos-1',
  'bubble-pos-2',
  'bubble-pos-3',
  'bubble-pos-4',
  'bubble-pos-5',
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

interface RipplePoint {
  x: number;
  y: number;
  start: number;
  duration: number;
  maxRadius: number;
}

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
    <span className="font-mono tabular-nums text-[28px] sm:text-[32px] font-semibold leading-none tracking-tight text-[#005453]">
      {formatted}
      <span className="text-[#16ABA9]">{suffix}</span>
    </span>
  );
};

export const HeroSection: React.FC<HeroSectionProps> = ({ isAuthenticated, onEnterDemo }) => {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bubbleVideoRef = useRef<HTMLVideoElement | null>(null);
  const calmVideoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statsRef = useRef<HTMLDivElement | null>(null);
  const statsInView = useInView(statsRef, { once: true, margin: '-40px' });

  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isDesktopPointer, setIsDesktopPointer] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: fine) and (min-width: 1024px)').matches
      : false
  );
  const [videoFailed, setVideoFailed] = useState(false);
  const [bubbleReady, setBubbleReady] = useState(false);
  const [calmActive, setCalmActive] = useState(false);

  const calmActiveRef = useRef(false);
  const crossfadeTriggeredRef = useRef(false);

  useEffect(() => {
    calmActiveRef.current = calmActive;
  }, [calmActive]);

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 767px)');
    const pointerQuery = window.matchMedia('(pointer: fine) and (min-width: 1024px)');

    const syncViewport = () => {
      setIsMobileViewport(mobileQuery.matches);
      setIsDesktopPointer(pointerQuery.matches);
    };
    syncViewport();

    mobileQuery.addEventListener('change', syncViewport);
    pointerQuery.addEventListener('change', syncViewport);
    return () => {
      mobileQuery.removeEventListener('change', syncViewport);
      pointerQuery.removeEventListener('change', syncViewport);
    };
  }, []);

  const showStaticFallback = Boolean(prefersReducedMotion || isMobileViewport || videoFailed);

  const startCalmCrossfade = useCallback(() => {
    if (crossfadeTriggeredRef.current) return;
    crossfadeTriggeredRef.current = true;

    const calmEl = calmVideoRef.current;
    if (calmEl) {
      calmEl.currentTime = 0;
      const playPromise = calmEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Poster layer remains visible if playback is blocked.
        });
      }
    }
    setCalmActive(true);
  }, []);

  // Ensure intro video plays when eligible.
  useEffect(() => {
    if (showStaticFallback) return;
    const bubbleEl = bubbleVideoRef.current;
    const calmEl = calmVideoRef.current;
    if (!bubbleEl || !calmEl) return;

    crossfadeTriggeredRef.current = false;
    setCalmActive(false);

    // Preload calm loop quietly so there is zero flash on crossfade.
    calmEl.preload = 'auto';
    calmEl.load();

    const playPromise = bubbleEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Browser may block autoplay; poster fallback stays visible without black flash.
      });
    }
  }, [showStaticFallback]);

  // Pause both videos when browser tab is hidden; resume active video when visible.
  useEffect(() => {
    if (showStaticFallback) return;

    const handleVisibilityChange = () => {
      const bubbleEl = bubbleVideoRef.current;
      const calmEl = calmVideoRef.current;

      if (document.hidden) {
        bubbleEl?.pause();
        calmEl?.pause();
        return;
      }

      if (calmActiveRef.current) {
        calmEl?.play().catch(() => {});
      } else {
        bubbleEl?.play().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [showStaticFallback]);

  // Lightweight desktop-only cursor water ripple canvas.
  useEffect(() => {
    if (!isDesktopPointer || prefersReducedMotion) return;
    const stageEl = stageRef.current;
    const canvasEl = canvasRef.current;
    if (!stageEl || !canvasEl) return;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    const ripples: RipplePoint[] = [];
    let rafId = 0;
    let lastSpawnTime = 0;
    let lastX = -1;
    let lastY = -1;

    const resize = () => {
      const rect = stageEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasEl.width = Math.max(1, Math.floor(rect.width * dpr));
      canvasEl.height = Math.max(1, Math.floor(rect.height * dpr));
      canvasEl.style.width = `${rect.width}px`;
      canvasEl.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawFrame = (now: number) => {
      const rect = stageEl.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const r = ripples[i];
        const t = (now - r.start) / r.duration;
        if (t >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - t, 3);
        const radius = 8 + eased * r.maxRadius;
        const alpha = (1 - t) * 0.42;

        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(198, 236, 235, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        if (t > 0.14) {
          const innerT = (t - 0.14) / 0.86;
          const innerEased = 1 - Math.pow(1 - innerT, 3);
          ctx.beginPath();
          ctx.arc(r.x, r.y, 4 + innerEased * (r.maxRadius * 0.62), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${((1 - innerT) * 0.24).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }

      if (ripples.length > 0) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = 0;
      }
    };

    const spawnRipple = (clientX: number, clientY: number, strong = false) => {
      const rect = stageEl.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;

      ripples.push({
        x,
        y,
        start: performance.now(),
        duration: strong ? 980 : 820,
        maxRadius: strong ? 72 : 44,
      });
      if (ripples.length > 10) ripples.shift();

      if (!rafId) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const handleMouseMove = (event: MouseEvent) => {
      const now = performance.now();
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (now - lastSpawnTime < 95 || dx * dx + dy * dy < 320) return;
      lastSpawnTime = now;
      lastX = event.clientX;
      lastY = event.clientY;
      spawnRipple(event.clientX, event.clientY, false);
    };

    const handleClick = (event: MouseEvent) => {
      spawnRipple(event.clientX, event.clientY, true);
    };

    stageEl.addEventListener('mousemove', handleMouseMove, { passive: true });
    stageEl.addEventListener('click', handleClick, { passive: true });

    return () => {
      window.removeEventListener('resize', resize);
      stageEl.removeEventListener('mousemove', handleMouseMove);
      stageEl.removeEventListener('click', handleClick);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isDesktopPointer, prefersReducedMotion]);

  let wordCounter = 0;

  return (
    <section className="relative bg-[#E6EFEF]">
      {/* Full-screen Hero Stage */}
      <div
        ref={stageRef}
        className="relative min-h-[100svh] flex flex-col justify-center overflow-hidden bg-[#005453] text-white"
      >
        {/* Always-present poster background so there is never a black flash */}
        <img
          src={HERO_POSTER_SRC}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Slowly rising CSS bubbles shown on mobile, prefers-reduced-motion, or video error */}
        {showStaticFallback && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {FALLBACK_BUBBLES.map((cls) => (
              <span key={cls} className={`glass-bubble absolute ${cls}`} />
            ))}
          </div>
        )}

        {/* Layered dual videos: calm loop underneath, intro bubble on top fading out over 0.8s */}
        {!showStaticFallback && (
          <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
            <video
              ref={calmVideoRef}
              src={HERO_CALM_SRC}
              muted
              loop
              playsInline
              preload="auto"
              poster={HERO_POSTER_SRC}
              onError={() => setVideoFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <video
              ref={bubbleVideoRef}
              src={HERO_BUBBLE_SRC}
              muted
              playsInline
              autoPlay
              preload="auto"
              poster={HERO_POSTER_SRC}
              onCanPlay={(e) => {
                if (e.currentTarget.readyState >= 2) {
                  setBubbleReady(true);
                }
              }}
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                if (
                  !crossfadeTriggeredRef.current &&
                  Number.isFinite(el.duration) &&
                  el.duration > 1 &&
                  el.duration - el.currentTime <= 0.82
                ) {
                  startCalmCrossfade();
                }
              }}
              onEnded={startCalmCrossfade}
              onError={() => setVideoFailed(true)}
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-[800ms] ease-in-out ${
                bubbleReady && !calmActive ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        )}

        {/* #005453 dark teal overlay (55% base + stronger left gradient for text legibility) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[#005453]/55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(100deg, rgba(0, 84, 83, 0.88) 0%, rgba(0, 84, 83, 0.64) 44%, rgba(0, 84, 83, 0.22) 76%, rgba(0, 84, 83, 0.08) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#005453]/75 via-[#005453]/30 to-transparent"
        />

        {/* Desktop-only lightweight cursor water ripple canvas */}
        {isDesktopPointer && !prefersReducedMotion && (
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[5]"
          />
        )}

        {/* Left-aligned Hero Typography & Actions with generous white space */}
        <div className="relative z-10 max-w-[1200px] w-full mx-auto px-6 sm:px-8 pt-28 pb-44 sm:pb-48 flex flex-col items-start text-left">
          <motion.p
            initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: prefersReducedMotion ? 0 : 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="text-xs sm:text-[13px] font-medium text-[#C6ECEB] tracking-[0.06em] mb-6"
          >
            Packaged Water Manufacturing · BIS IS:14543 · HSN 2201
          </motion.p>

          <h1 className="font-headline font-semibold text-white text-[clamp(2.5rem,5.4vw,4.6rem)] leading-[1.06] tracking-[-0.025em] max-w-2xl text-balance">
            {HEADLINE_LINES.map((line, lineIdx) => (
              <span key={lineIdx} className="block">
                {line.map((word) => {
                  const idx = wordCounter++;
                  return (
                    <motion.span
                      key={`${lineIdx}-${word}`}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.62,
                        delay: prefersReducedMotion ? 0 : 0.16 + idx * 0.24,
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
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.55,
              delay: prefersReducedMotion ? 0 : 1.55,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="mt-7 text-[15px] sm:text-[17px] leading-[1.68] text-white/90 max-w-[46ch]"
          >
            Track multi-brand bottling runs, verify batch TDS and pH lab sign-offs, and reconcile every GST invoice and sub-brand payment in one calm ledger.
          </motion.p>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.55,
              delay: prefersReducedMotion ? 0 : 1.82,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <Link
              to={isAuthenticated ? '/workspace' : '/register'}
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#C6ECEB] text-[#005453] px-7 py-3.5 text-sm font-semibold whitespace-nowrap shadow-[0_12px_32px_rgba(0,84,83,0.34)] hover:bg-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6ECEB]"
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
                className="inline-flex items-center justify-center rounded-full border border-white/50 bg-white/12 backdrop-blur-md text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-white/22 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6ECEB]"
              >
                Preview sample plant
              </button>
            ) : (
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-full border border-white/50 bg-white/12 backdrop-blur-md text-white px-7 py-3.5 text-sm font-semibold whitespace-nowrap hover:bg-white/22 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C6ECEB]"
              >
                See how it works
              </a>
            )}
          </motion.div>
        </div>

        {/* Scroll hint with small falling droplet and ripple */}
        <motion.a
          href="#features"
          initial={prefersReducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: prefersReducedMotion ? 0 : 2.1 }}
          className="hidden sm:flex absolute bottom-[122px] lg:bottom-[138px] right-8 lg:right-12 z-20 flex-col items-center gap-2 text-[11px] font-medium uppercase tracking-[0.22em] text-[#C6ECEB]/90 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C6ECEB] rounded-md"
        >
          <span>Scroll</span>
          <span className="relative flex items-end justify-center w-9 h-9 overflow-visible" aria-hidden="true">
            <span className="scroll-hint-droplet w-[4px] h-[10px] mb-2" />
            <span className="scroll-hint-ripple absolute bottom-1 left-1/2 w-7 h-2.5" />
          </span>
        </motion.a>

        {/* Soft layered SVG wave divider flowing into #E6EFEF */}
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

      {/* Overlapping Glass Stats Strip with Count-Up Numbers */}
      <div
        ref={statsRef}
        className="relative z-20 max-w-[1200px] mx-auto px-6 -mt-20 sm:-mt-24 pb-10"
      >
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          animate={statsInView || prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-panel bg-white/82 backdrop-blur-xl border border-white/85 shadow-[0_20px_54px_rgba(0,84,83,0.12)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#C6ECEB]/75 overflow-hidden"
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
