import React from 'react';
import { MotionConfig } from 'framer-motion';
import { CtaRippleBand } from '../components/landing/CtaRippleBand';
import { FeaturesBentoSection } from '../components/landing/FeaturesBentoSection';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { LandingFooter } from '../components/landing/LandingFooter';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { ProductSliderSection } from '../components/landing/ProductSliderSection';
import { TestimonialSliderSection } from '../components/landing/TestimonialSliderSection';
import { WaveDivider } from '../components/landing/WaveDivider';

interface LandingPageProps {
  isAuthenticated: boolean;
  onEnterDemo?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ isAuthenticated, onEnterDemo }) => {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-mist text-on-surface flex flex-col overflow-x-clip">
        <LandingNavbar isAuthenticated={isAuthenticated} />

        <main className="flex-1">
          <HeroSection isAuthenticated={isAuthenticated} onEnterDemo={onEnterDemo} />

          <FeaturesBentoSection />

          <WaveDivider topColor="#E6EFEF" bottomColor="#FFFFFF" crestColor="#C6ECEB" size="sm" />

          <HowItWorksSection />

          <WaveDivider topColor="#FFFFFF" bottomColor="#E6EFEF" crestColor="#C6ECEB" flip size="sm" />

          <ProductSliderSection />

          <WaveDivider topColor="#E6EFEF" bottomColor="#FFFFFF" crestColor="#C6ECEB" size="sm" />

          <TestimonialSliderSection />

          <WaveDivider topColor="#FFFFFF" bottomColor="#E6EFEF" crestColor="#C6ECEB" flip size="sm" />

          <CtaRippleBand isAuthenticated={isAuthenticated} />
        </main>

        <LandingFooter />
      </div>
    </MotionConfig>
  );
};
