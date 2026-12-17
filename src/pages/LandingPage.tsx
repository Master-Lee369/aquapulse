import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AquaPulseLogo } from '../components/AquaPulseLogo';

interface LandingPageProps {
  isAuthenticated: boolean;
  onEnterDemo?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ isAuthenticated, onEnterDemo }) => {
  const [heroImgErr, setHeroImgErr] = useState(false);
  const [bottlesImgErr, setBottlesImgErr] = useState(false);

  return (
    <div className="min-h-screen bg-mist text-on-surface flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-surface/90 backdrop-blur-md border-b border-border-subtle sticky top-0 z-30">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <Link to="/landing" className="whitespace-nowrap shrink-0">
            <AquaPulseLogo size="sm" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted">
            <a href="#operations" className="hover:text-deep-teal transition-colors whitespace-nowrap shrink-0">
              Operations
            </a>
            <a href="#sub-brands" className="hover:text-deep-teal transition-colors whitespace-nowrap shrink-0">
              Sub-Brands
            </a>
            <a href="#gst-ledger" className="hover:text-deep-teal transition-colors whitespace-nowrap shrink-0">
              GST Ledger
            </a>
            <a href="#compliance" className="hover:text-deep-teal transition-colors whitespace-nowrap shrink-0">
              Compliance
            </a>
          </nav>

          <div className="shrink-0">
            <Link
              to={isAuthenticated ? '/workspace' : '/'}
              className="inline-flex items-center justify-center rounded-full bg-vibrant-aqua text-on-vibrant-aqua px-5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              {isAuthenticated ? 'Open Workspace' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section id="operations" className="max-w-[1200px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between bg-surface rounded-panel border border-border-subtle p-8 lg:p-10 space-y-8">
              <div className="space-y-4">
                <p className="text-xs font-medium text-muted tracking-wide">
                  Packaged Water Manufacturing · BIS IS:14543 · HSN 2201
                </p>
                <h1 className="font-headline text-[36px] lg:text-[46px] leading-[1.12] tracking-[-0.8px] font-semibold text-deep-teal text-balance">
                  Bottling plant operations and GST billing in one workspace.
                </h1>
                <p className="text-[15px] leading-[1.6] text-muted max-w-xl">
                  Coordinate OEM sub-brand bottling quotas, log batch TDS and pH lab checks, and issue CGST, SGST, or IGST tax invoices from a unified ledger.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-full bg-deep-teal text-on-deep-teal px-7 py-3.5 text-sm font-semibold whitespace-nowrap shrink-0 hover:bg-deep-teal-dark transition-colors"
                >
                  Register Your Company
                </Link>
                {onEnterDemo ? (
                  <button
                    type="button"
                    onClick={onEnterDemo}
                    className="text-sm font-semibold text-deep-teal hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Preview Sample Plant
                  </button>
                ) : (
                  <Link
                    to="/"
                    className="text-sm font-semibold text-deep-teal hover:underline whitespace-nowrap shrink-0"
                  >
                    Sign in to existing plant
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-panel overflow-hidden border border-border-subtle bg-deep-teal-dark min-h-[320px]">
              {!heroImgErr ? (
                <img
                  src="/src/assets/images/bottling_plant_hero_1797496992171.jpg"
                  alt="Automated packaged drinking water bottling line with stainless steel filling tanks"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgErr(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-on-deep-teal bg-gradient-to-br from-deep-teal to-vibrant-aqua">
                  <span className="material-symbols-outlined text-5xl mb-3" aria-hidden="true">
                    water_drop
                  </span>
                  <p className="font-headline text-xl font-semibold">High-Speed Bottling Line</p>
                </div>
              )}
            </div>
          </div>

          {/* Full-width 4-Column Operational Metrics Strip */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-card bg-surface border border-border-subtle p-5">
              <p className="font-mono tabular-nums text-2xl font-medium text-deep-teal">12,400</p>
              <p className="text-xs text-muted mt-1">Cases dispatched per shift across lines</p>
            </div>
            <div className="rounded-card bg-surface border border-border-subtle p-5">
              <p className="font-mono tabular-nums text-2xl font-medium text-deep-teal">18%</p>
              <p className="text-xs text-muted mt-1">HSN 22011010 CGST/SGST &amp; IGST split</p>
            </div>
            <div className="rounded-card bg-surface border border-border-subtle p-5">
              <p className="font-mono tabular-nums text-2xl font-medium text-deep-teal">65 ppm</p>
              <p className="text-xs text-muted mt-1">Batch TDS &amp; pH lab traceability</p>
            </div>
            <div className="rounded-card bg-surface border border-border-subtle p-5">
              <p className="font-mono tabular-nums text-2xl font-medium text-deep-teal">2 Roles</p>
              <p className="text-xs text-muted mt-1">Unified login for plant &amp; sub-brands</p>
            </div>
          </div>
        </section>

        {/* Sub-Brands & GST Showcase */}
        <section id="sub-brands" className="max-w-[1200px] mx-auto px-6 py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 rounded-panel overflow-hidden border border-border-subtle bg-surface min-h-[280px]">
              {!bottlesImgErr ? (
                <img
                  src="/src/assets/images/aqua_bottles_lineup_1797496991446.jpg"
                  alt="1L and 500ml packaged mineral water bottles produced by AquaPulse plants"
                  referrerPolicy="no-referrer"
                  onError={() => setBottlesImgErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 bg-light-aqua text-deep-teal">
                  <span className="font-headline text-lg font-semibold">1L · 500ml · 200ml · 20L Jars</span>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-surface rounded-panel border border-border-subtle p-8 lg:p-10 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <h2 className="font-headline text-2xl lg:text-3xl font-semibold text-deep-teal text-balance">
                  Built for multi-brand co-packing plants
                </h2>
                <p className="text-[15px] leading-[1.6] text-muted">
                  Assign monthly case quotas and per-case bottling rates for each private-label partner, isolate their batch logs, and generate compliant tax invoices in seconds.
                </p>
              </div>

              <div id="gst-ledger" className="divide-y divide-border-subtle border-t border-border-subtle">
                <div className="py-4 flex items-start justify-between gap-6">
                  <div>
                    <h3 className="font-headline text-base font-semibold text-deep-teal">
                      01. Sub-Brand Quota &amp; Rate Engine
                    </h3>
                    <p className="text-sm text-muted mt-0.5">
                      Track 200ml, 500ml, 1L, and 20L jar allocations per OEM partner GSTIN.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-deep-teal shrink-0">OEM / B2B</span>
                </div>

                <div id="compliance" className="py-4 flex items-start justify-between gap-6">
                  <div>
                    <h3 className="font-headline text-base font-semibold text-deep-teal">
                      02. BIS &amp; FSSAI Batch QC Sign-Off
                    </h3>
                    <p className="text-sm text-muted mt-0.5">
                      Record TDS ppm and pH levels before releasing stock from QC Pending to Dispatched.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-deep-teal shrink-0">IS:14543</span>
                </div>

                <div className="pt-4 flex items-start justify-between gap-6">
                  <div>
                    <h3 className="font-headline text-base font-semibold text-deep-teal">
                      03. Automated CGST / SGST &amp; IGST Ledger
                    </h3>
                    <p className="text-sm text-muted mt-0.5">
                      Automatic intra-state vs inter-state tax breakup under HSN 22011010 with CSV export.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-deep-teal shrink-0">GSTR-1</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-subtle bg-surface py-6 px-6">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
          <span>AquaPulse Bottling Plant &amp; GST Workspace</span>
          <div className="flex items-center gap-6">
            <Link to="/" className="hover:text-deep-teal transition-colors">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-deep-teal transition-colors">
              Register Plant
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
