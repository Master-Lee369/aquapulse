import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BarChart3,
  Boxes,
  Factory,
  ReceiptIndianRupee,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import packagingFlatlayImg from '../../assets/images/aquapulse_packaging_flatlay_1797496597733.jpg';

const cardTransition = (index: number, reduced: boolean | null) => ({
  duration: reduced ? 0 : 0.25,
  delay: reduced ? 0 : Math.min(index * 0.04, 0.16),
  ease: [0.16, 1, 0.3, 1] as const,
});

export const FeaturesBentoSection: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const [imgErr, setImgErr] = useState(false);

  const motionProps = (index: number) => ({
    initial: prefersReducedMotion ? false : { opacity: 0.6, y: 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '300px 0px', amount: 'some' as const },
    transition: cardTransition(index, prefersReducedMotion),
  });

  const glassCardBase =
    'group relative rounded-panel bg-surface/96 border border-white shadow-[0_2px_8px_rgba(0,84,83,0.07)] hover:-translate-y-1 transition-transform duration-200';

  return (
    <section id="features" className="bg-mist py-16 lg:py-24 scroll-mt-20">
      <div className="max-w-[1200px] mx-auto px-6">
        <motion.div
          {...motionProps(0)}
          className="max-w-2xl mb-12 lg:mb-14 space-y-3"
        >
          <p className="text-xs font-semibold text-vibrant-aqua tracking-[0.04em]">
            Platform modules
          </p>
          <h2 className="font-headline text-[30px] sm:text-[36px] lg:text-[42px] leading-[1.12] tracking-[-0.02em] font-semibold text-deep-teal text-balance">
            Every shift, invoice, and cap accounted for.
          </h2>
          <p className="text-[15px] sm:text-[16px] leading-[1.65] text-muted">
            Six focused modules built around daily bottling plant operations—from raw packaging receipts to cleared sub-brand payments.
          </p>
        </motion.div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
          {/* 1. Production (Wide featured glass card) */}
          <motion.article
            {...motionProps(1)}
            className={`${glassCardBase} md:col-span-6 lg:col-span-7 p-7 lg:p-8 flex flex-col sm:flex-row gap-6 overflow-hidden`}
          >
            <div className="flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-light-aqua/65 text-deep-teal group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors duration-300">
                  <Factory className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-headline text-xl lg:text-2xl font-semibold text-deep-teal">
                    Production &amp; QC
                  </h3>
                  <p className="mt-2 text-sm leading-[1.65] text-muted">
                    Log bottling runs by sub-brand, SKU, and unit without mixing bottles, cans, and cases. Record TDS ppm and pH checks before clearing each batch for dispatch.
                  </p>
                </div>
              </div>
              <p className="text-xs font-medium text-deep-teal/75">
                300 ml · 500 ml · 1 L · 20 L jars · BIS IS:14543
              </p>
            </div>

            <div className="sm:w-[205px] lg:w-[225px] shrink-0 rounded-card overflow-hidden bg-light-aqua/40 min-h-[168px]">
              {!imgErr ? (
                <img
                  src={packagingFlatlayImg}
                  alt="Organized bottling caps, labels, and cartons ready for production shifts"
                  loading="lazy"
                  decoding="async"
                  width={450}
                  height={336}
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-light-aqua to-mist text-deep-teal">
                  <Factory className="w-8 h-8" aria-hidden="true" />
                </div>
              )}
            </div>
          </motion.article>

          {/* 2. Accounting */}
          <motion.article
            {...motionProps(2)}
            className={`${glassCardBase} md:col-span-6 lg:col-span-5 p-7 lg:p-8 flex flex-col justify-between space-y-5`}
          >
            <div className="space-y-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-light-aqua/65 text-deep-teal group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors duration-300">
                <ReceiptIndianRupee className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-headline text-xl font-semibold text-deep-teal">
                  Accounting &amp; GST
                </h3>
                <p className="mt-2 text-sm leading-[1.65] text-muted">
                  Automatic CGST, SGST, and IGST splits under HSN 22011010, live paid and balance tracking, payment reminders, and verified online balance checkout for sub-brand owners.
                </p>
              </div>
            </div>
            <p className="text-xs font-medium text-deep-teal/75">
              HSN 22011010 · Cleared-only totals · UPI &amp; online pay
            </p>
          </motion.article>

          {/* 3. Purchases */}
          <motion.article
            {...motionProps(3)}
            className={`${glassCardBase} md:col-span-3 lg:col-span-4 p-7 flex flex-col justify-between space-y-5`}
          >
            <div className="space-y-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-light-aqua/65 text-deep-teal group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors duration-300">
                <ShoppingCart className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-headline text-lg font-semibold text-deep-teal">
                  Purchases
                </h3>
                <p className="mt-2 text-sm leading-[1.65] text-muted">
                  Track supplier bills, GST, paid amounts, and balances calculated on the server. Receiving a purchase links cleanly to stock exactly once and reverses safely if cancelled.
                </p>
              </div>
            </div>
            <p className="text-xs font-medium text-deep-teal/75">
              Vendor ledger · Transactional stock sync
            </p>
          </motion.article>

          {/* 4. Inventory */}
          <motion.article
            {...motionProps(4)}
            className={`${glassCardBase} md:col-span-3 lg:col-span-4 p-7 flex flex-col justify-between space-y-5`}
          >
            <div className="space-y-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-light-aqua/65 text-deep-teal group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors duration-300">
                <Boxes className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-headline text-lg font-semibold text-deep-teal">
                  Inventory
                </h3>
                <p className="mt-2 text-sm leading-[1.65] text-muted">
                  Monitor caps, preforms, labels, and shrink film with movement history and minimum reorder thresholds. Negative stock is blocked, with one alert per low-stock crossing.
                </p>
              </div>
            </div>
            <p className="text-xs font-medium text-deep-teal/75">
              Stock in / usage log · Low-stock alerts
            </p>
          </motion.article>

          {/* 5. Reports */}
          <motion.article
            {...motionProps(5)}
            className={`${glassCardBase} md:col-span-6 lg:col-span-4 p-7 flex flex-col justify-between space-y-5`}
          >
            <div className="space-y-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-light-aqua/65 text-deep-teal group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors duration-300">
                <BarChart3 className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-headline text-lg font-semibold text-deep-teal">
                  Reports
                </h3>
                <p className="mt-2 text-sm leading-[1.65] text-muted">
                  Daily, weekly, monthly, and custom Asia/Kolkata views for production, payments, purchases, inventory, and sub-brand statements with opening and closing balances.
                </p>
              </div>
            </div>
            <p className="text-xs font-medium text-deep-teal/75">
              PDF with ₹ · Excel (.xlsx) · Safe CSV
            </p>
          </motion.article>

          {/* 6. Secure Access (Wide closing glass bar) */}
          <motion.article
            {...motionProps(6)}
            className={`${glassCardBase} md:col-span-6 lg:col-span-12 p-7 lg:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start gap-5 max-w-3xl">
              <div className="inline-flex items-center justify-center w-12 h-12 shrink-0 rounded-2xl bg-deep-teal text-white group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors duration-300">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-headline text-xl font-semibold text-deep-teal">
                  Secure Access &amp; Audit Trail
                </h3>
                <p className="mt-2 text-sm leading-[1.65] text-muted">
                  Separate plant-admin controls from read-only sub-brand owner portals on the server. Every sign-in, batch edit, stock adjustment, and payment update writes an uneditable audit entry with old and new values and IP address.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-mono text-deep-teal shrink-0 lg:text-right">
              <span>Role-isolated</span>
              <span aria-hidden="true" className="text-muted">·</span>
              <span>CSRF guarded</span>
              <span aria-hidden="true" className="text-muted">·</span>
              <span>Append-only logs</span>
            </div>
          </motion.article>
        </div>
      </div>
    </section>
  );
};
