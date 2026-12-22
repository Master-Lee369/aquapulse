import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Droplets,
  IndianRupee,
  PackageCheck,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardData, ProductionBatch } from '../../types/aquapulse';
import { formatInr, formatNumber } from '../../utils/gst';
import { WaterDropEmptyState } from './WaterDropEmptyState';

interface DashboardOverviewProps {
  dashboard: DashboardData | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  scopedBatches: ProductionBatch[];
  onViewProduction: () => void;
  onViewInventory?: () => void;
  showAdminOpsCards: boolean;
  isDemoMode: boolean;
  userName?: string;
  companyName?: string;
  isSubBrandView?: boolean;
}

const TEAL_DARK = '#005453';
const TEAL_AQUA = '#16ABA9';
const TEAL_MID = '#0E7E7C';
const TEAL_MUTED = '#7AA8A7';

// Remembers which KPI metrics already played their initial count-up so switching tabs does not replay it.
const animatedKpiKeys = new Set<string>();

const CountUpNumber: React.FC<{
  metricKey: string;
  value: number;
  formatter: (v: number) => string;
}> = ({ metricKey, value, formatter }) => {
  const prefersReducedMotion = useReducedMotion();
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const alreadyAnimated = animatedKpiKeys.has(metricKey);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (prefersReducedMotion || !Number.isFinite(value) || animatedKpiKeys.has(metricKey)) {
      el.textContent = formatter(value);
      return;
    }

    animatedKpiKeys.add(metricKey);
    let raf = 0;
    const duration = 640;
    const start = performance.now();

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      if (spanRef.current) {
        spanRef.current.textContent = formatter(value * eased);
      }
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else if (spanRef.current) {
        spanRef.current.textContent = formatter(value);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [metricKey, value, formatter, prefersReducedMotion]);

  return (
    <span ref={spanRef}>
      {prefersReducedMotion || alreadyAnimated ? formatter(value) : formatter(0)}
    </span>
  );
};

interface TrendChipProps {
  direction: 'up' | 'down' | 'neutral';
  label: string;
}

const TrendChip: React.FC<TrendChipProps> = ({ direction, label }) => {
  const tone =
    direction === 'up'
      ? 'bg-success/10 text-success'
      : direction === 'down'
      ? 'bg-error/10 text-error'
      : 'bg-mist text-muted';

  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${tone}`}>
      {direction === 'up' && <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />}
      {direction === 'down' && <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
};

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipEntry[];
  formatValue: (value: number, name: string) => [string, string];
}

const ChartTooltipCard: React.FC<CustomTooltipProps> = ({
  active,
  label,
  payload,
  formatValue,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-xl bg-surface/98 border border-border-subtle shadow-[0_4px_14px_rgba(0,55,54,0.12)] px-3.5 py-2.5 text-xs space-y-1.5">
      {label && <p className="font-semibold text-deep-teal pb-1 border-b border-border-subtle/70">{label}</p>}
      {payload.map((entry, idx) => {
        const rawName = String(entry.name || '');
        const [formattedVal, niceLabel] = formatValue(Number(entry.value || 0), rawName);
        return (
          <div key={`${rawName}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || TEAL_DARK }}
                aria-hidden="true"
              />
              <span>{niceLabel}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-deep-teal">
              {formattedVal}
            </span>
          </div>
        );
      })}
    </div>
  );
};

function computeLastDelta(values: number[]): { direction: 'up' | 'down' | 'neutral'; label: string } | null {
  if (values.length < 2) return null;
  const prev = values[values.length - 2];
  const curr = values[values.length - 1];
  if (prev === 0 && curr === 0) return { direction: 'neutral', label: '0%' };
  if (prev === 0) return { direction: 'up', label: 'New' };
  const pct = Math.round(((curr - prev) / prev) * 100);
  if (pct > 0) return { direction: 'up', label: `+${pct}%` };
  if (pct < 0) return { direction: 'down', label: `${pct}%` };
  return { direction: 'neutral', label: '0%' };
}

function getTodayFormatted(): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  dashboard,
  loading = false,
  error = null,
  onRetry,
  scopedBatches,
  onViewProduction,
  onViewInventory,
  showAdminOpsCards,
  isDemoMode,
  userName,
  companyName,
  isSubBrandView = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const todayText = getTodayFormatted();
  const firstName = userName ? userName.trim().split(' ')[0] : 'Team';

  const welcomeBanner = (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-panel bg-gradient-to-br from-[#005453] via-[#096F6D] to-[#16ABA9] px-6 py-6 sm:px-8 sm:py-7 text-white shadow-[0_16px_42px_rgba(0,84,83,0.16)]"
    >
      {/* Subtle concentric water ripples */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="cta-ripple-ring cta-ripple-delay-1 absolute right-10 top-1/2 w-[220px] h-[220px]" />
        <span className="cta-ripple-ring cta-ripple-delay-2 absolute right-10 top-1/2 w-[220px] h-[220px]" />
        <span className="cta-ripple-ring cta-ripple-delay-3 absolute right-10 top-1/2 w-[220px] h-[220px]" />
        <div
          className="absolute -bottom-16 -left-12 w-64 h-64 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(198,236,235,0.2) 0%, rgba(198,236,235,0) 70%)',
          }}
        />
      </div>

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-light-aqua/90">
            {todayText} · IST
          </p>
          <h2 className="font-headline text-2xl sm:text-[26px] font-semibold tracking-[-0.02em] text-white">
            Welcome back, {firstName}
          </h2>
          <p className="text-xs sm:text-sm text-white/80 max-w-xl">
            {companyName ? `${companyName} — ` : ''}
            {isSubBrandView
              ? 'View your sub-brand batches, cleared payments, and remaining balances.'
              : 'Live production value, cleared collections, purchase spend, and stock health at a glance.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onViewProduction}
          className="inline-flex items-center justify-center rounded-full bg-white/16 hover:bg-white/24 border border-white/30 px-5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-aqua"
        >
          View Production &amp; QC
        </button>
      </div>
    </motion.div>
  );

  if (isDemoMode) {
    return (
      <div className="space-y-6">
        {welcomeBanner}
        <div className="rounded-panel bg-surface border border-border-subtle shadow-[0_8px_24px_rgba(0,84,83,0.05)]">
          <WaterDropEmptyState
            title="Live analytics active when signed in"
            description="MongoDB aggregation KPI cards and animated multi-series charts populate automatically inside your authenticated plant workspace."
          />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        {welcomeBanner}
        <div
          className="rounded-panel bg-error/10 border border-error/30 p-6 flex items-center justify-between gap-4 text-sm text-error"
          role="alert"
        >
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full bg-surface border border-error/40 px-4 py-1.5 text-xs font-semibold text-error cursor-pointer hover:bg-error/5"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  // Never flash ₹0.00 or "0 batches" while initial dashboard data is absent or loading.
  if (!dashboard) {
    return (
      <div className="space-y-6" aria-label={loading ? 'Loading dashboard metrics' : 'Preparing dashboard metrics'}>
        {welcomeBanner}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            showAdminOpsCards ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
          } gap-4`}
        >
          {Array.from({ length: showAdminOpsCards ? 6 : 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-card bg-surface border border-border-subtle shadow-[0_2px_8px_rgba(0,84,83,0.05)] p-5 space-y-3 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-3 w-28 rounded bg-mist" />
                <div className="h-9 w-9 rounded-xl bg-mist" />
              </div>
              <div className="h-7 w-32 rounded bg-mist" />
              <div className="h-3 w-40 rounded bg-mist/70" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-panel bg-surface border border-border-subtle shadow-[0_2px_8px_rgba(0,84,83,0.05)] p-6 space-y-4 animate-pulse"
            >
              <div className="space-y-2">
                <div className="h-4 w-36 rounded bg-mist" />
                <div className="h-3 w-56 rounded bg-mist/70" />
              </div>
              <div className="h-60 w-full rounded-card bg-mist/55" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const { cards, charts } = dashboard;
  const todayUnits = cards.todayProduction.byUnit;
  const allProdUnits = cards.productionValue.byUnit;

  // Real data-driven trend indicators (zero fabricated metrics)
  const prodDelta = computeLastDelta(charts.productionTrend.map((d) => Number(d.totalValue || 0)));
  const payDelta = computeLastDelta(charts.paymentTrend.map((d) => Number(d.amount || 0)));
  const totalProdValue = Number(cards.productionValue.totalValue || 0);
  const collectionPct =
    totalProdValue > 0
      ? Math.round((Number(cards.paymentsReceived.totalAmount || 0) / totalProdValue) * 100)
      : 0;
  const unpaidPct =
    totalProdValue > 0
      ? Math.round((Number(cards.outstandingBalance.totalAmount || 0) / totalProdValue) * 100)
      : 0;
  const payablePct =
    cards.purchaseSpend && cards.purchaseSpend.totalSpend > 0
      ? Math.round((cards.purchaseSpend.balancePayable / cards.purchaseSpend.totalSpend) * 100)
      : 0;

  const kpiCardClass =
    'group rounded-card bg-surface border border-border-subtle/80 shadow-[0_2px_8px_rgba(0,84,83,0.06)] hover:-translate-y-0.5 transition-transform duration-200 p-5 flex flex-col justify-between gap-3';

  return (
    <div className="space-y-6">
      {welcomeBanner}

      {/* KPI Cards Grid (MongoDB Aggregations only) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          showAdminOpsCards && cards.purchaseSpend !== null ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
        } gap-4`}
      >
        {/* 1. Today's Production (Grouped strictly by unit) */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.36, delay: 0.04 }}
          className={kpiCardClass}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Today&apos;s Production</p>
              <p className="text-[11px] font-mono text-muted/80 mt-0.5">
                {cards.todayProduction.date} IST
              </p>
            </div>
            <span className="w-9 h-9 rounded-xl bg-light-aqua/55 text-deep-teal flex items-center justify-center shrink-0 group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors">
              <Droplets className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          {todayUnits.length > 0 ? (
            <div className="space-y-0.5">
              {todayUnits.map((u) => (
                <p key={u.unit} className="font-mono tabular-nums text-lg font-semibold text-deep-teal leading-snug">
                  <CountUpNumber
                    metricKey={`${dashboard.scope}:today:${u.unit}`}
                    value={u.quantity}
                    formatter={(v) => formatNumber(Math.round(v))}
                  />{' '}
                  {u.unit}
                </p>
              ))}
            </div>
          ) : (
            <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">0 batches</p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted truncate">
              {cards.todayProduction.batchCount} runs · {formatInr(cards.todayProduction.totalValue)}
            </p>
            <TrendChip
              direction={cards.todayProduction.batchCount > 0 ? 'up' : 'neutral'}
              label={cards.todayProduction.batchCount > 0 ? `${cards.todayProduction.batchCount} active` : 'Idle'}
            />
          </div>
        </motion.div>

        {/* 2. Production Value */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.36, delay: 0.08 }}
          className={kpiCardClass}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-muted">Production Value</p>
            <span className="w-9 h-9 rounded-xl bg-light-aqua/55 text-deep-teal flex items-center justify-center shrink-0 group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">
            <CountUpNumber
              metricKey={`${dashboard.scope}:productionValue`}
              value={cards.productionValue.totalValue}
              formatter={(v) => formatInr(Math.round(v))}
            />
          </p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted truncate">
              {cards.productionValue.batches} runs
              {allProdUnits.length > 0
                ? ` · ${allProdUnits.map((u) => `${formatNumber(u.quantity)} ${u.unit}`).join(', ')}`
                : ''}
            </p>
            {prodDelta ? (
              <TrendChip direction={prodDelta.direction} label={prodDelta.label} />
            ) : (
              <TrendChip
                direction={cards.productionValue.batches > 0 ? 'up' : 'neutral'}
                label={cards.productionValue.batches > 0 ? 'Recorded' : '0%'}
              />
            )}
          </div>
        </motion.div>

        {/* 3. Payments Received (Cleared only) */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.36, delay: 0.12 }}
          className={kpiCardClass}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-muted">Payments Received</p>
            <span className="w-9 h-9 rounded-xl bg-success/12 text-success flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <p className="font-mono tabular-nums text-2xl font-semibold text-success">
            <CountUpNumber
              metricKey={`${dashboard.scope}:paymentsReceived`}
              value={cards.paymentsReceived.totalAmount}
              formatter={(v) => formatInr(Math.round(v))}
            />
          </p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted truncate">
              {cards.paymentsReceived.count} cleared payment{cards.paymentsReceived.count === 1 ? '' : 's'}
            </p>
            {payDelta ? (
              <TrendChip direction={payDelta.direction} label={payDelta.label} />
            ) : (
              <TrendChip
                direction={collectionPct > 0 ? 'up' : 'neutral'}
                label={`${collectionPct}% collected`}
              />
            )}
          </div>
        </motion.div>

        {/* 4. Outstanding Balance */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.36, delay: 0.16 }}
          className={kpiCardClass}
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-medium text-muted">Outstanding Balance</p>
            <span className="w-9 h-9 rounded-xl bg-light-aqua/55 text-deep-teal flex items-center justify-center shrink-0 group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors">
              <IndianRupee className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>

          <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">
            <CountUpNumber
              metricKey={`${dashboard.scope}:outstandingBalance`}
              value={cards.outstandingBalance.totalAmount}
              formatter={(v) => formatInr(Math.round(v))}
            />
          </p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs text-muted truncate">Unpaid production balance</p>
            <TrendChip
              direction={cards.outstandingBalance.totalAmount > 0 ? 'down' : 'up'}
              label={cards.outstandingBalance.totalAmount > 0 ? `${unpaidPct}% due` : 'Settled'}
            />
          </div>
        </motion.div>

        {/* 5. Purchase Spend (Admin Only — never rendered or returned for sub_brand_owner) */}
        {showAdminOpsCards && cards.purchaseSpend !== null && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.36, delay: 0.2 }}
            className={kpiCardClass}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-medium text-muted">Purchase Spend</p>
              <span className="w-9 h-9 rounded-xl bg-light-aqua/55 text-deep-teal flex items-center justify-center shrink-0 group-hover:bg-vibrant-aqua group-hover:text-on-vibrant-aqua transition-colors">
                <ShoppingCart className="w-4 h-4" aria-hidden="true" />
              </span>
            </div>

            <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">
              <CountUpNumber
                metricKey={`${dashboard.scope}:purchaseSpend`}
                value={cards.purchaseSpend.totalSpend}
                formatter={(v) => formatInr(Math.round(v))}
              />
            </p>

            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-xs text-muted truncate">
                {cards.purchaseSpend.count} bills · Payable {formatInr(cards.purchaseSpend.balancePayable)}
              </p>
              <TrendChip
                direction={cards.purchaseSpend.balancePayable > 0 ? 'down' : 'up'}
                label={cards.purchaseSpend.balancePayable > 0 ? `${payablePct}% unpaid` : 'Paid'}
              />
            </div>
          </motion.div>
        )}

        {/* 6. Low-Stock Alerts (Admin Only — never rendered or returned for sub_brand_owner) */}
        {showAdminOpsCards && cards.lowStockCount !== null && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.36, delay: 0.24 }}
            className={kpiCardClass}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted">Low-Stock Alerts</p>
                {onViewInventory && (
                  <button
                    type="button"
                    onClick={onViewInventory}
                    className="text-[11px] font-semibold text-deep-teal hover:underline mt-0.5 cursor-pointer"
                  >
                    Open Inventory
                  </button>
                )}
              </div>
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  cards.lowStockCount > 0 ? 'bg-error/12 text-error' : 'bg-success/12 text-success'
                }`}
              >
                {cards.lowStockCount > 0 ? (
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <PackageCheck className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
            </div>

            <p
              className={`font-mono tabular-nums text-2xl font-semibold ${
                cards.lowStockCount > 0 ? 'text-error' : 'text-success'
              }`}
            >
              <CountUpNumber
                metricKey={`${dashboard.scope}:lowStockCount`}
                value={cards.lowStockCount}
                formatter={(v) => formatNumber(Math.round(v))}
              />
            </p>

            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-xs text-muted truncate">
                {cards.lowStockCount > 0
                  ? 'At or below reorder level'
                  : 'All stock above minimum'}
              </p>
              <TrendChip
                direction={cards.lowStockCount > 0 ? 'down' : 'up'}
                label={cards.lowStockCount > 0 ? 'Reorder' : 'Healthy'}
              />
            </div>
          </motion.div>
        )}
      </div>

      {/* Charts Grid (2x2 Recharts backed by MongoDB Aggregations) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Production Trend */}
        <div className="rounded-panel bg-surface border border-border-subtle/85 shadow-[0_10px_28px_rgba(0,84,83,0.05)] p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-headline text-base font-semibold text-deep-teal">Production Trend</h2>
              <p className="text-xs text-muted">Daily production value (INR) in Asia/Kolkata time</p>
            </div>
            <Clock className="w-4 h-4 text-muted shrink-0 mt-0.5" aria-hidden="true" />
          </div>
          {charts.productionTrend.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.productionTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="prodAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={TEAL_AQUA} stopOpacity={0.34} />
                      <stop offset="100%" stopColor={TEAL_AQUA} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E5EDED" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ stroke: '#C6ECEB', strokeWidth: 2 }}
                    content={
                      <ChartTooltipCard
                        formatValue={(val, name) => [
                          name === 'totalValue' ? formatInr(val) : formatNumber(val),
                          name === 'totalValue' ? 'Production Value' : name,
                        ]}
                      />
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="totalValue"
                    name="totalValue"
                    stroke={TEAL_DARK}
                    fill="url(#prodAreaGrad)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: TEAL_DARK, strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: TEAL_AQUA, stroke: '#FFFFFF', strokeWidth: 2 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={850}
                    animationEasing="ease-out"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-card bg-mist/40 border border-dashed border-border-subtle">
              <WaterDropEmptyState
                compact
                title="No daily trend yet"
                description="Log production batches to populate the daily value curve."
              />
            </div>
          )}
        </div>

        {/* Chart 2: Product-Wise Totals */}
        <div className="rounded-panel bg-surface border border-border-subtle/85 shadow-[0_10px_28px_rgba(0,84,83,0.05)] p-6 space-y-4">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">
              Product-Wise Totals
            </h2>
            <p className="text-xs text-muted">
              Production value by bottle size &amp; unit (bottles, cans, cases kept separate)
            </p>
          </div>
          {charts.productWiseTotals.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.productWiseTotals} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} barGap={6}>
                  <CartesianGrid stroke="#E5EDED" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(198,236,235,0.22)' }}
                    content={
                      <ChartTooltipCard
                        formatValue={(val, name) => [
                          name === 'totalAmount' || name === 'paidAmount'
                            ? formatInr(val)
                            : formatNumber(val),
                          name === 'totalAmount'
                            ? 'Total Value'
                            : name === 'paidAmount'
                            ? 'Paid'
                            : name,
                        ]}
                      />
                    }
                  />
                  <Bar
                    dataKey="totalAmount"
                    name="totalAmount"
                    fill={TEAL_DARK}
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={800}
                  />
                  <Bar
                    dataKey="paidAmount"
                    name="paidAmount"
                    fill={TEAL_AQUA}
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={950}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-card bg-mist/40 border border-dashed border-border-subtle">
              <WaterDropEmptyState
                compact
                title="No product breakdown yet"
                description="Values grouped by size and unit will appear here once batches are added."
              />
            </div>
          )}
        </div>

        {/* Chart 3: Sub-Brand Comparison */}
        <div className="rounded-panel bg-surface border border-border-subtle/85 shadow-[0_10px_28px_rgba(0,84,83,0.05)] p-6 space-y-4">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">
              Sub-Brand Comparison
            </h2>
            <p className="text-xs text-muted">Total value vs. cleared paid &amp; outstanding balance (INR)</p>
          </div>
          {charts.subBrandComparison.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.subBrandComparison} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} barGap={5}>
                  <CartesianGrid stroke="#E5EDED" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(198,236,235,0.22)' }}
                    content={
                      <ChartTooltipCard
                        formatValue={(val, name) => [
                          formatInr(val),
                          name === 'totalAmount'
                            ? 'Production Value'
                            : name === 'paidAmount'
                            ? 'Paid'
                            : 'Outstanding Balance',
                        ]}
                      />
                    }
                  />
                  <Bar
                    dataKey="totalAmount"
                    name="totalAmount"
                    fill={TEAL_DARK}
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={800}
                  />
                  <Bar
                    dataKey="paidAmount"
                    name="paidAmount"
                    fill={TEAL_AQUA}
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={920}
                  />
                  <Bar
                    dataKey="balanceAmount"
                    name="balanceAmount"
                    fill={TEAL_MUTED}
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={1040}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-card bg-mist/40 border border-dashed border-border-subtle">
              <WaterDropEmptyState
                compact
                title="No sub-brand comparison yet"
                description="Add OEM sub-brands and log runs to compare revenue and balances."
              />
            </div>
          )}
        </div>

        {/* Chart 4: Payment Trend (Cleared Only) */}
        <div className="rounded-panel bg-surface border border-border-subtle/85 shadow-[0_10px_28px_rgba(0,84,83,0.05)] p-6 space-y-4">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">Payment Trend</h2>
            <p className="text-xs text-muted">Daily cleared collections (INR) in Asia/Kolkata time</p>
          </div>
          {charts.paymentTrend.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.paymentTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#E5EDED" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#5E7A7A' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(198,236,235,0.22)' }}
                    content={
                      <ChartTooltipCard
                        formatValue={(val) => [formatInr(val), 'Cleared Payments']}
                      />
                    }
                  />
                  <Bar
                    dataKey="amount"
                    name="Cleared Payments"
                    fill={TEAL_MID}
                    radius={[8, 8, 0, 0]}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={850}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-card bg-mist/40 border border-dashed border-border-subtle">
              <WaterDropEmptyState
                compact
                title="No cleared collections yet"
                description="Record payments or receive online settlements to track daily collections."
              />
            </div>
          )}
        </div>
      </div>

      {/* Recent Batches & Lab Readings */}
      <div className="rounded-panel bg-surface border border-border-subtle/85 shadow-[0_10px_28px_rgba(0,84,83,0.05)] overflow-hidden">
        <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">
              Recent Batches &amp; Lab Readings
            </h2>
            <p className="text-xs text-muted">Latest logged production runs across your scope</p>
          </div>
          <button
            type="button"
            onClick={onViewProduction}
            className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
          >
            View all
          </button>
        </div>

        {scopedBatches.length > 0 ? (
          <div className="divide-y divide-border-subtle">
            {scopedBatches.slice(0, 5).map((b) => (
              <div
                key={b.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-light-aqua/18 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-xs font-semibold text-deep-teal">{b.batchCode}</p>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                        b.status === 'dispatched'
                          ? 'bg-success/12 text-success'
                          : b.status === 'approved'
                          ? 'bg-light-aqua/65 text-deep-teal'
                          : 'bg-warning/12 text-warning'
                      }`}
                    >
                      {b.status === 'qc_pending'
                        ? 'QC Pending'
                        : b.status === 'approved'
                        ? 'Approved'
                        : 'Dispatched'}
                    </span>
                  </div>
                  <p className="text-xs text-muted truncate mt-0.5">
                    {b.subBrandName} · {b.sku}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono tabular-nums text-xs font-semibold text-deep-teal">
                    {formatNumber(b.quantity ?? b.casesProduced)} {b.unit || 'cases'} ·{' '}
                    {formatInr(b.totalAmount ?? 0)}
                  </p>
                  <p className="font-mono text-[11px] text-muted mt-0.5">
                    TDS {b.tdsPpm} ppm · pH {b.phLevel}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <WaterDropEmptyState
            title="No batches logged yet"
            description="Your latest production runs and TDS/pH lab checks will show up here."
          />
        )}
      </div>
    </div>
  );
};
