import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from 'framer-motion';
import { ChevronLeft, ChevronRight, Quote } from 'lucide-react';

interface TestimonialItem {
  id: string;
  quote: string;
  name: string;
  role: string;
  company: string;
  metric: string;
}

const TESTIMONIALS: TestimonialItem[] = [
  {
    id: 'sahyadri',
    quote:
      'Before moving off spreadsheets, reconciling 1 L and 20 L balances across four co-packing brands took two full days every month. Now every batch, TDS sign-off, and cleared payment matches on the spot.',
    name: 'Rajesh Kulkarni',
    role: 'Managing Director',
    company: 'Sahyadri Waters Pvt. Ltd. · Pune',
    metric: '12,000+ cases reconciled weekly',
  },
  {
    id: 'deccan',
    quote:
      'Giving our private-label partners their own read-only portal stopped the daily WhatsApp screenshots. They check their statement anytime and settle pending balances online without calling our accounts desk.',
    name: 'Ananya Deshmukh',
    role: 'Operations Head',
    company: 'Deccan Springs Co-Packers · Hyderabad',
    metric: '4 OEM sub-brands on one plant ledger',
  },
  {
    id: 'malabar',
    quote:
      'Linking vendor cap and preform purchases directly to stock prevented two costly mid-shift stoppages last quarter. The single low-stock alert tells our storekeeper exactly when to reorder.',
    name: 'Praveen Menon',
    role: 'Plant Supervisor',
    company: 'Malabar Aqua Industries · Kochi',
    metric: 'Zero negative stock discrepancies',
  },
];

export const TestimonialSliderSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [index, setIndex] = useState(0);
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

  const goTo = (nextIdx: number, dir?: number) => {
    const wrapped = (nextIdx + TESTIMONIALS.length) % TESTIMONIALS.length;
    setDirection(dir ?? (wrapped >= index ? 1 : -1));
    setIndex(wrapped);
  };

  useEffect(() => {
    if (prefersReducedMotion || paused || !inView) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setIndex((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 6400);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, paused, inView]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x < -50 || info.velocity.x < -300) {
      goTo(index + 1, 1);
    } else if (info.offset.x > 50 || info.velocity.x > 300) {
      goTo(index - 1, -1);
    }
  };

  const current = TESTIMONIALS[index];

  return (
    <section
      ref={sectionRef}
      aria-label="Customer stories"
      className="bg-surface py-16 lg:py-24 overflow-x-clip"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="max-w-[1000px] mx-auto px-6">
        <div className="text-center max-w-xl mx-auto mb-10 space-y-3">
          <p className="text-xs font-semibold text-vibrant-aqua tracking-[0.04em]">
            From bottling teams
          </p>
          <h2 className="font-headline text-[30px] sm:text-[36px] leading-[1.14] tracking-[-0.02em] font-semibold text-deep-teal text-balance">
            Built with operators who run shifts daily.
          </h2>
        </div>

        <div className="relative rounded-panel bg-mist/65 border border-border-subtle p-8 sm:p-12 overflow-hidden">
          <Quote
            className="w-10 h-10 text-vibrant-aqua/35 mb-6"
            aria-hidden="true"
          />

          <AnimatePresence mode="wait" custom={direction}>
            <motion.blockquote
              key={current.id}
              custom={direction}
              initial={prefersReducedMotion ? false : { x: direction > 0 ? 28 : -28 }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? undefined : { x: direction > 0 ? -28 : 28 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleDragEnd}
              className="space-y-8 cursor-grab active:cursor-grabbing select-none"
            >
              <p className="font-headline text-lg sm:text-[22px] leading-[1.55] font-medium text-deep-teal text-balance">
                “{current.quote}”
              </p>

              <footer className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-6 border-t border-border-subtle">
                <div>
                  <p className="text-sm font-semibold text-deep-teal">{current.name}</p>
                  <p className="text-xs text-muted mt-0.5">
                    {current.role} · {current.company}
                  </p>
                </div>
                <p className="font-mono text-xs text-deep-teal/85">
                  {current.metric}
                </p>
              </footer>
            </motion.blockquote>
          </AnimatePresence>
        </div>

        {/* Controls */}
        <div className="mt-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5" aria-label="Testimonial pagination">
            {TESTIMONIALS.map((item, idx) => {
              const active = idx === index;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`Read quote from ${item.name}`}
                  aria-current={active ? 'true' : undefined}
                  className={`h-2.5 rounded-full transition-[width,background-color] duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua ${
                    active ? 'w-8 bg-deep-teal' : 'w-2.5 bg-deep-teal/25 hover:bg-deep-teal/50'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => goTo(index - 1, -1)}
              aria-label="Previous testimonial"
              className="w-10 h-10 rounded-full border border-border-strong bg-surface text-deep-teal hover:bg-mist inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1, 1)}
              aria-label="Next testimonial"
              className="w-10 h-10 rounded-full border border-border-strong bg-surface text-deep-teal hover:bg-mist inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vibrant-aqua"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
