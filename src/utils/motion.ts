import { useEffect, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

export const AQUAPULSE_EASE: [number, number, number, number] = [0.625, 0.05, 0, 1];
export const AQUAPULSE_DURATION = 0.6;

/**
 * Exact cubic-bezier(x1, y1, x2, y2) solver for GSAP ease functions.
 */
export function createCubicBezierEase(x1: number, y1: number, x2: number, y2: number) {
  const sampleCurveX = (t: number) => ((1 - 3 * x2 + 3 * x1) * t * t * t + (3 * x2 - 6 * x1) * t * t + 3 * x1 * t);
  const sampleCurveY = (t: number) => ((1 - 3 * y2 + 3 * y1) * t * t * t + (3 * y2 - 6 * y1) * t * t + 3 * y1 * t);
  const sampleCurveDerivativeX = (t: number) =>
    3 * (1 - 3 * x2 + 3 * x1) * t * t + 2 * (3 * x2 - 6 * x1) * t + 3 * x1;

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const xErr = sampleCurveX(t) - x;
      if (Math.abs(xErr) < 1e-5) break;
      const d = sampleCurveDerivativeX(t);
      if (Math.abs(d) < 1e-5) break;
      t -= xErr / d;
    }
    return sampleCurveY(Math.max(0, Math.min(1, t)));
  };
}

export const gsapAquaPulseEase = createCubicBezierEase(0.625, 0.05, 0, 1);

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useLenisScroll(enabled: boolean) {
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!enabled || reducedMotion) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [enabled, reducedMotion]);
}
