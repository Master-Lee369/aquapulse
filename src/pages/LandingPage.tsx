import React, { Suspense, lazy, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { HeroSection } from '../components/landing/HeroSection';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { WaveDivider } from '../components/landing/WaveDivider';

const loadFeatures = () => import('../components/landing/FeaturesBentoSection');
const loadHowItWorks = () => import('../components/landing/HowItWorksSection');
const loadProducts = () => import('../components/landing/ProductSliderSection');
const loadTestimonials = () => import('../components/landing/TestimonialSliderSection');
const loadCta = () => import('../components/landing/CtaRippleBand');
const loadFooter = () => import('../components/landing/LandingFooter');

const FeaturesBentoSection = lazy(() =>
  loadFeatures().then((m) => ({ default: m.FeaturesBentoSection }))
);
const HowItWorksSection = lazy(() =>
  loadHowItWorks().then((m) => ({ default: m.HowItWorksSection }))
);
const ProductSliderSection = lazy(() =>
  loadProducts().then((m) => ({ default: m.ProductSliderSection }))
);
const TestimonialSliderSection = lazy(() =>
  loadTestimonials().then((m) => ({ default: m.TestimonialSliderSection }))
);
const CtaRippleBand = lazy(() =>
  loadCta().then((m) => ({ default: m.CtaRippleBand }))
);
const LandingFooter = lazy(() =>
  loadFooter().then((m) => ({ default: m.LandingFooter }))
);

interface LandingPageProps {
  isAuthenticated: boolean;
  onEnterDemo?: () => void;
}

const SectionFallback: React.FC<{ heightClass: string; bgClass?: string }> = ({
  heightClass,
  bgClass = 'bg-[#E6EFEF]',
}) => <div className={`w-full ${heightClass} ${bgClass}`} aria-hidden="true" />;

export const LandingPage: React.FC<LandingPageProps> = ({ isAuthenticated, onEnterDemo }) => {
  // Prefetch lazy below-the-fold sections during idle time right after the hero paints
  useEffect(() => {
    const prefetchAll = () => {
      void loadFeatures();
      void loadHowItWorks();
      void loadProducts();
      void loadTestimonials();
      void loadCta();
      void loadFooter();
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prefetchAll, { timeout: 1200 });
      return () => win.cancelIdleCallback?.(id);
    }

    const timer = window.setTimeout(prefetchAll, 150);
    return () => window.clearTimeout(timer);
  }, []);

  // Add "scrolling" class to <html> while scrolling, remove 150ms after scroll stops (zero setState)
  useEffect(() => {
    const root = document.documentElement;
    let stopTimer: number | null = null;

    const onScroll = () => {
      if (!root.classList.contains('scrolling')) {
        root.classList.add('scrolling');
      }
      if (stopTimer !== null) {
        window.clearTimeout(stopTimer);
      }
      stopTimer = window.setTimeout(() => {
        root.classList.remove('scrolling');
        stopTimer = null;
      }, 150);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (stopTimer !== null) window.clearTimeout(stopTimer);
      root.classList.remove('scrolling');
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#E6EFEF] text-[#005453] flex flex-col overflow-x-clip">
        <LandingNavbar isAuthenticated={isAuthenticated} />

        <main className="flex-1">
          <HeroSection isAuthenticated={isAuthenticated} onEnterDemo={onEnterDemo} />

          <div className="below-fold-section below-fold-features">
            <Suspense fallback={<SectionFallback heightClass="min-h-[820px]" bgClass="bg-[#E6EFEF]" />}>
              <FeaturesBentoSection />
            </Suspense>
          </div>

          <WaveDivider topColor="#E6EFEF" bottomColor="#FFFFFF" crestColor="#C6ECEB" size="sm" />

          <div className="below-fold-section below-fold-how">
            <Suspense fallback={<SectionFallback heightClass="min-h-[640px]" bgClass="bg-white" />}>
              <HowItWorksSection />
            </Suspense>
          </div>

          <WaveDivider topColor="#FFFFFF" bottomColor="#E6EFEF" crestColor="#C6ECEB" flip size="sm" />

          <div className="below-fold-section below-fold-products">
            <Suspense fallback={<SectionFallback heightClass="min-h-[620px]" bgClass="bg-[#E6EFEF]" />}>
              <ProductSliderSection />
            </Suspense>
          </div>

          <WaveDivider topColor="#E6EFEF" bottomColor="#FFFFFF" crestColor="#C6ECEB" size="sm" />

          <div className="below-fold-section below-fold-testimonials">
            <Suspense fallback={<SectionFallback heightClass="min-h-[500px]" bgClass="bg-white" />}>
              <TestimonialSliderSection />
            </Suspense>
          </div>

          <WaveDivider topColor="#FFFFFF" bottomColor="#E6EFEF" crestColor="#C6ECEB" flip size="sm" />

          <div className="below-fold-section below-fold-cta">
            <Suspense fallback={<SectionFallback heightClass="min-h-[420px]" bgClass="bg-[#E6EFEF]" />}>
              <CtaRippleBand isAuthenticated={isAuthenticated} />
            </Suspense>
          </div>
        </main>

        <div className="below-fold-section below-fold-footer">
          <Suspense fallback={<SectionFallback heightClass="min-h-[460px]" bgClass="bg-[#005453]" />}>
            <LandingFooter />
          </Suspense>
        </div>
      </div>
    </MotionConfig>
  );
};
