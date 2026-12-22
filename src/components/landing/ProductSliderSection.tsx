import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ProductFormat {
  id: string;
  size: string;
  title: string;
  subtitle: string;
  packSpec: string;
  hsn: string;
  description: string;
  qcNote: string;
}

const PRODUCTS: ProductFormat[] = [
  {
    id: '300ml',
    size: '300 ml',
    title: 'Compact Hospitality Bottle',
    subtitle: 'Events, conferencing & airline catering',
    packSpec: 'Case of 24 or 30 bottles',
    hsn: 'HSN 22011010',
    description:
      'High-velocity short-run format suited for banquets, corporate meetings, and travel packs. Track shrink-wrap usage and batch caps tightly per sub-brand order.',
    qcNote: 'TDS 50–120 ppm · pH 6.8–7.6',
  },
  {
    id: '500ml',
    size: '500 ml',
    title: 'Everyday Retail Bottle',
    subtitle: 'General trade, transit & QSR supply',
    packSpec: 'Case of 24 bottles',
    hsn: 'HSN 22011010',
    description:
      'Core daily SKU for co-packing lines serving distributors and retail chains. Assign per-case billing rates and monitor reorder levels for 500 ml preforms and caps.',
    qcNote: 'TDS 50–120 ppm · pH 6.8–7.6',
  },
  {
    id: '1l',
    size: '1 L',
    title: 'Standard Mineral Bottle',
    subtitle: 'Table service, modern trade & OEM labels',
    packSpec: 'Case of 12 bottles',
    hsn: 'HSN 22011010',
    description:
      'Flagship revenue driver across private-label brands. Keep separate quotas, GST invoices, and ledger balances for every partner sharing the 1 L filling line.',
    qcNote: 'TDS 50–120 ppm · pH 6.8–7.6',
  },
  {
    id: '20l',
    size: '20 L',
    title: 'Returnable Dispenser Jar',
    subtitle: 'Offices, apartments & commercial delivery',
    packSpec: 'Unit jar · Refill & seal tracked',
    hsn: 'HSN 22011010',
    description:
      'Bulk commercial format tracked independently from bottles and cases so unit quantities never collide on dashboards, reports, or partner statements.',
    qcNote: 'Sealed neck · BIS IS:14543',
  },
];

const BottleSilhouette: React.FC<{ id: string }> = ({ id }) => {
  if (id === '20l') {
    return (
      <svg viewBox="0 0 220 260" className="w-[168px] h-[200px] sm:w-[196px] sm:h-[232px] drop-shadow-[0_18px_30px_rgba(0,55,54,0.28)]" aria-hidden="true">
        <defs>
          <linearGradient id="jarBody" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#005453" stopOpacity="0.88" />
            <stop offset="28%" stopColor="#16ABA9" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#C6ECEB" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#005453" stopOpacity="0.82" />
          </linearGradient>
        </defs>
        {/* Neck & Cap */}
        <rect x="86" y="16" width="48" height="22" rx="6" fill="#003736" />
        <rect x="82" y="34" width="56" height="10" rx="4" fill="#16ABA9" />
        <path d="M88 44 L132 44 L142 68 L78 68 Z" fill="url(#jarBody)" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" />
        {/* Shoulders & Body */}
        <path
          d="M78 68 Q40 76 38 112 L38 220 Q38 242 60 242 L160 242 Q182 242 182 220 L182 112 Q180 76 142 68 Z"
          fill="url(#jarBody)"
          stroke="rgba(255,255,255,0.72)"
          strokeWidth="2"
        />
        {/* Molded Ribbing */}
        <line x1="42" y1="126" x2="178" y2="126" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
        <line x1="42" y1="196" x2="178" y2="196" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
        {/* Handle recess */}
        <rect x="148" y="138" width="16" height="46" rx="8" fill="#003736" fillOpacity="0.32" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" />
        {/* Clean unbranded label panel */}
        <rect x="58" y="138" width="76" height="46" rx="8" fill="rgba(255,255,255,0.88)" />
        <text x="96" y="160" textAnchor="middle" fill="#005453" fontSize="16" fontWeight="700" fontFamily="Manrope, sans-serif">20 L</text>
        <text x="96" y="174" textAnchor="middle" fill="#5E7A7A" fontSize="8" fontWeight="600" letterSpacing="1.2" fontFamily="Plus Jakarta Sans, sans-serif">JAR</text>
        {/* Specular highlight */}
        <path d="M56 106 L56 218" stroke="rgba(255,255,255,0.55)" strokeWidth="5" strokeLinecap="round" />
      </svg>
    );
  }

  const dimensions =
    id === '300ml'
      ? { topY: 96, width: 76, height: 146, labelY: 162, text: '300 ml', sub: 'COMPACT' }
      : id === '500ml'
        ? { topY: 66, width: 82, height: 176, labelY: 146, text: '500 ml', sub: 'RETAIL' }
        : { topY: 32, width: 92, height: 210, labelY: 126, text: '1 L', sub: 'MINERAL' };

  const x = 110 - dimensions.width / 2;
  const r = 18;
  const neckTop = dimensions.topY - 24;

  return (
    <svg viewBox="0 0 220 260" className="w-[168px] h-[200px] sm:w-[196px] sm:h-[232px] drop-shadow-[0_18px_30px_rgba(0,55,54,0.28)]" aria-hidden="true">
      <defs>
        <linearGradient id={`bottleBody-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#005453" stopOpacity="0.82" />
          <stop offset="30%" stopColor="#16ABA9" stopOpacity="0.68" />
          <stop offset="68%" stopColor="#C6ECEB" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#005453" stopOpacity="0.78" />
        </linearGradient>
      </defs>
      {/* Cap */}
      <rect x="93" y={neckTop - 16} width="34" height="18" rx="4" fill="#003736" />
      <rect x="91" y={neckTop} width="38" height="6" rx="2" fill="#16ABA9" />
      {/* Neck */}
      <rect x="95" y={neckTop + 6} width="30" height="18" fill={`url(#bottleBody-${id})`} stroke="rgba(255,255,255,0.65)" strokeWidth="1.2" />
      {/* Shoulder + Body */}
      <path
        d={`M95 ${dimensions.topY} Q${x} ${dimensions.topY + 12} ${x} ${dimensions.topY + 38} L${x} ${242 - r} Q${x} 242 ${x + r} 242 L${x + dimensions.width - r} 242 Q${x + dimensions.width} 242 ${x + dimensions.width} ${242 - r} L${x + dimensions.width} ${dimensions.topY + 38} Q${x + dimensions.width} ${dimensions.topY + 12} 125 ${dimensions.topY} Z`}
        fill={`url(#bottleBody-${id})`}
        stroke="rgba(255,255,255,0.78)"
        strokeWidth="1.8"
      />
      {/* Waterline shimmer */}
      <ellipse cx="110" cy={dimensions.topY + 26} rx={dimensions.width / 2 - 8} ry="4" fill="rgba(255,255,255,0.45)" />
      {/* Label panel */}
      <rect x={x + 6} y={dimensions.labelY} width={dimensions.width - 12} height="48" rx="6" fill="rgba(255,255,255,0.9)" />
      <text x="110" y={dimensions.labelY + 24} textAnchor="middle" fill="#005453" fontSize={id === '1l' ? '18' : '15'} fontWeight="700" fontFamily="Manrope, sans-serif">
        {dimensions.text}
      </text>
      <text x="110" y={dimensions.labelY + 38} textAnchor="middle" fill="#5E7A7A" fontSize="8" fontWeight="600" letterSpacing="1.2" fontFamily="Plus Jakarta Sans, sans-serif">
        {dimensions.sub}
      </text>
      {/* Glass specular streak */}
      <line x1={x + 14} y1={dimensions.topY + 42} x2={x + 14} y2={224} stroke="rgba(255,255,255,0.58)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
};

export const ProductSliderSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setInView(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.1 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const goTo = (index: number, dir?: number) => {
    const next = (index + PRODUCTS.length) % PRODUCTS.length;
    setDirection(dir ?? (next >= activeIndex ? 1 : -1));
    setActiveIndex(next);
  };

  useEffect(() => {
    if (prefersReducedMotion || paused || !inView) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % PRODUCTS.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, paused, inView]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -50 || info.velocity.x < -300) {
      goTo(activeIndex + 1, 1);
    } else if (info.offset.x > 50 || info.velocity.x > 300) {
      goTo(activeIndex - 1, -1);
    }
  };

  const active = PRODUCTS[activeIndex];

  return (
    <section
      ref={sectionRef}
      id="products"
      className="bg-mist py-16 lg:py-24 scroll-mt-20 overflow-x-clip"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
          <div className="space-y-3 max-w-xl">
            <p className="text-xs font-semibold text-vibrant-aqua tracking-[0.04em]">
              Supported pack formats
            </p>
            <h2 className="font-headline text-[30px] sm:text-[36px] lg:text-[42px] leading-[1.12] tracking-[-0.02em] font-semibold text-deep-teal text-balance">
              Every bottle and jar format, tracked cleanly.
            </h2>
          </div>

          {/* Prev / Next Arrows */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1, -1)}
              aria-label="Previous product format"
              className="w-11 h-11 rounded-full border border-border-strong bg-surface text-deep-teal hover:bg-light-aqua/55 hover:border-vibrant-aqua inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => goTo(activeIndex + 1, 1)}
              aria-label="Next product format"
              className="w-11 h-11 rounded-full border border-border-strong bg-surface text-deep-teal hover:bg-light-aqua/55 hover:border-vibrant-aqua inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Quick Format Selector Strip */}
        <div
          role="tablist"
          aria-label="Water packaging formats"
          className="flex flex-wrap items-center gap-2 mb-6"
        >
          {PRODUCTS.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => goTo(idx)}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold font-mono tabular-nums transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua ${
                  isSelected
                    ? 'bg-deep-teal text-white shadow-[0_8px_20px_rgba(0,84,83,0.22)]'
                    : 'bg-surface/80 text-deep-teal hover:bg-surface border border-border-subtle'
                }`}
              >
                {item.size}
              </button>
            );
          })}
        </div>

        {/* Swipeable Product Spotlight Card */}
        <div className="relative overflow-hidden rounded-panel bg-surface/96 border border-white shadow-[0_2px_10px_rgba(0,84,83,0.07)]">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={active.id}
              custom={direction}
              initial={prefersReducedMotion ? false : { x: direction > 0 ? 36 : -36 }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: direction > 0 ? -36 : 36 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.2}
              onDragEnd={handleDragEnd}
              className="grid grid-cols-1 lg:grid-cols-12 items-stretch cursor-grab active:cursor-grabbing select-none"
            >
              {/* Visual Showcase Panel */}
              <div className="lg:col-span-5 relative bg-gradient-to-br from-[#E6EFEF] via-[#C6ECEB]/75 to-[#16ABA9]/28 flex flex-col items-center justify-center p-10 min-h-[280px] sm:min-h-[320px] overflow-hidden">
                <div
                  aria-hidden="true"
                  className="w-56 h-56 rounded-full absolute"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0) 70%)',
                  }}
                />
                <div className="relative z-10">
                  <BottleSilhouette id={active.id} />
                </div>
              </div>

              {/* Specification Copy */}
              <div className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-deep-teal/80">
                    <span>{active.size}</span>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span>{active.hsn}</span>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span>{active.packSpec}</span>
                  </div>

                  <div>
                    <h3 className="font-headline text-2xl sm:text-3xl font-semibold text-deep-teal">
                      {active.title}
                    </h3>
                    <p className="text-sm font-medium text-vibrant-aqua mt-1">
                      {active.subtitle}
                    </p>
                  </div>

                  <p className="text-[15px] leading-[1.65] text-muted max-w-xl">
                    {active.description}
                  </p>
                </div>

                <div className="pt-5 border-t border-border-subtle flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
                  <span className="font-mono text-deep-teal">{active.qcNote}</span>
                  <span>Swipe or use arrows to browse formats</span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Pagination Dots */}
        <div className="mt-6 flex items-center justify-center gap-2.5" aria-label="Product slide pagination">
          {PRODUCTS.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={`Show ${item.size} format`}
                aria-current={isSelected ? 'true' : undefined}
                className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua ${
                  isSelected
                    ? 'w-8 bg-deep-teal'
                    : 'w-2.5 bg-deep-teal/25 hover:bg-deep-teal/50'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};
