import React, { Suspense, lazy } from 'react';
import { MotionConfig } from 'framer-motion';
import { HeroSection } from '../components/landing/HeroSection';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { WaveDivider } from '../components/landing/WaveDivider';

const FeaturesBentoSection = lazy(() =>
  import('../components/landing/FeaturesBentoSection').then((m) => ({
    default: m.FeaturesBentoSection,
  }))
);
const HowItWorksSection = lazy(() =>
  import('../components/landing/HowItWorksSection').then((m) => ({
    default: m.HowItWorksSection,
  }))
);
const ProductSliderSection = lazy(() =>
  import('../components/landing/ProductSliderSection').then((m) => ({
    default: m.ProductSliderSection,
  }))
);
const TestimonialSliderSection = lazy(() =>
  import('../components/landing/TestimonialSliderSection').then((m) => ({
    default: m.TestimonialSliderSection,
  }))
);
const CtaRippleBand = lazy(() =>
  import('../components/landing/CtaRippleBand').then((m) => ({
    default: m.CtaRippleBand,
  }))
);
const LandingFooter = lazy(() =>
  import('../components/landing/LandingFooter').then((m) => ({
    default: m.LandingFooter,
  }))
);

interface LandingPageProps {
  isAuthenticated: boolean;
  onEnterDemo?: () => void;
}

const SectionFallback: React.FC<{ dark?: boolean }> = ({ dark = false }) => (
  <div
    className={`w-full min-h-[240px] ${dark ? 'bg-[#005453]' : 'bg-[#E6EFEF]'}`}
    aria-hidden="true"
  />
);

export const LandingPage: React.FC<LandingPageProps> = ({ isAuthenticated, onEnterDemo }) => {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#E6EFEF] text-[#005453] flex flex-col overflow-x-clip">
        <LandingNavbar isAuthenticated={isAuthenticated} />

        <main className="flex-1">
          <HeroSection isAuthenticated={isAuthenticated} onEnterDemo={onEnterDemo} />

          <Suspense fallback={<SectionFallback />}>
            <FeaturesBentoSection />

            <WaveDivider topColor="#E6EFEF" bottomColor="#FFFFFF" crestColor="#C6ECEB" size="sm" />

            <HowItWorksSection />

            <WaveDivider topColor="#FFFFFF" bottomColor="#E6EFEF" crestColor="#C6ECEB" flip size="sm" />

            <ProductSliderSection />

            <WaveDivider topColor="#E6EFEF" bottomColor="#FFFFFF" crestColor="#C6ECEB" size="sm" />

            <TestimonialSliderSection />

            <WaveDivider topColor="#FFFFFF" bottomColor="#E6EFEF" crestColor="#C6ECEB" flip size="sm" />

            <CtaRippleBand isAuthenticated={isAuthenticated} />
          </Suspense>
        </main>

        <Suspense fallback={<SectionFallback dark />}>
          <LandingFooter />
        </Suspense>
      </div>
    </MotionConfig>
  );
};
