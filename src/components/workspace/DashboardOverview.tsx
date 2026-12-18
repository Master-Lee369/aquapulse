import React from 'react';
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
}) => {
  if (isDemoMode) {
    return (
      <div className="space-y-6">
        <div className="rounded-panel bg-surface border border-border-subtle p-6 text-sm text-muted">
          Live MongoDB aggregation cards and multi-series charts are active when signed in to your plant workspace.
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="rounded-panel bg-error/10 border border-error/30 p-6 flex items-center justify-between gap-4 text-sm text-error"
        role="alert"
      >
        <span>{error}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full bg-surface border border-error/40 px-4 py-1.5 text-xs font-semibold text-error cursor-pointer"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (loading && !dashboard) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: showAdminOpsCards ? 6 : 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-card bg-surface border border-border-subtle p-5 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return null;
  }

  const { cards, charts } = dashboard;
  const todayUnits = cards.todayProduction.byUnit;
  const allProdUnits = cards.productionValue.byUnit;

  return (
    <div className="space-y-6">
      {/* KPI Cards Grid (MongoDB Aggregations only) */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          showAdminOpsCards && cards.purchaseSpend !== null ? 'xl:grid-cols-3' : 'xl:grid-cols-4'
        } gap-4`}
      >
        {/* 1. Today's Production (Grouped strictly by unit) */}
        <div className="rounded-card bg-surface border border-border-subtle p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">Today&apos;s Production</p>
            <span className="text-[11px] font-mono text-muted">{cards.todayProduction.date} IST</span>
          </div>
          {todayUnits.length > 0 ? (
            <div className="space-y-0.5">
              {todayUnits.map((u) => (
                <p key={u.unit} className="font-mono tabular-nums text-lg font-semibold text-deep-teal">
                  {formatNumber(u.quantity)} {u.unit}
                </p>
              ))}
            </div>
          ) : (
            <p className="font-mono tabular-nums text-xl font-semibold text-deep-teal">0 batches</p>
          )}
          <p className="text-xs text-muted">
            {cards.todayProduction.batchCount} runs · {formatInr(cards.todayProduction.totalValue)}
          </p>
        </div>

        {/* 2. Production Value */}
        <div className="rounded-card bg-surface border border-border-subtle p-5 space-y-1.5">
          <p className="text-xs font-medium text-muted">Production Value</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">
            {formatInr(cards.productionValue.totalValue)}
          </p>
          <p className="text-xs text-muted truncate">
            {cards.productionValue.batches} runs
            {allProdUnits.length > 0
              ? ` · ${allProdUnits.map((u) => `${formatNumber(u.quantity)} ${u.unit}`).join(', ')}`
              : ''}
          </p>
        </div>

        {/* 3. Payments Received (Cleared only) */}
        <div className="rounded-card bg-surface border border-border-subtle p-5 space-y-1.5">
          <p className="text-xs font-medium text-muted">Payments Received</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-success">
            {formatInr(cards.paymentsReceived.totalAmount)}
          </p>
          <p className="text-xs text-muted">
            {cards.paymentsReceived.count} cleared payment{cards.paymentsReceived.count === 1 ? '' : 's'}
          </p>
        </div>

        {/* 4. Outstanding Balance */}
        <div className="rounded-card bg-surface border border-border-subtle p-5 space-y-1.5">
          <p className="text-xs font-medium text-muted">Outstanding Balance</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">
            {formatInr(cards.outstandingBalance.totalAmount)}
          </p>
          <p className="text-xs text-muted">Unpaid production balance</p>
        </div>

        {/* 5. Purchase Spend (Admin Only — never rendered or returned for sub_brand_owner) */}
        {showAdminOpsCards && cards.purchaseSpend !== null && (
          <div className="rounded-card bg-surface border border-border-subtle p-5 space-y-1.5">
            <p className="text-xs font-medium text-muted">Purchase Spend</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-deep-teal">
              {formatInr(cards.purchaseSpend.totalSpend)}
            </p>
            <p className="text-xs text-muted">
              {cards.purchaseSpend.count} active bills · Payable {formatInr(cards.purchaseSpend.balancePayable)}
            </p>
          </div>
        )}

        {/* 6. Low-Stock Count (Admin Only — never rendered or returned for sub_brand_owner) */}
        {showAdminOpsCards && cards.lowStockCount !== null && (
          <div className="rounded-card bg-surface border border-border-subtle p-5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted">Low-Stock Alerts</p>
              {onViewInventory && (
                <button
                  type="button"
                  onClick={onViewInventory}
                  className="text-xs font-semibold text-deep-teal hover:underline cursor-pointer"
                >
                  Open Inventory
                </button>
              )}
            </div>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold ${
                cards.lowStockCount > 0 ? 'text-error' : 'text-success'
              }`}
            >
              {formatNumber(cards.lowStockCount)}
            </p>
            <p className="text-xs text-muted">
              {cards.lowStockCount > 0
                ? 'Items at or below reorder level'
                : 'All inventory items above minimum'}
            </p>
          </div>
        )}
      </div>

      {/* Charts Grid (2x2 Recharts backed by MongoDB Aggregations) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Production Trend */}
        <div className="rounded-panel bg-surface border border-border-subtle p-6 space-y-4">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">Production Trend</h2>
            <p className="text-xs text-muted">Daily production value (INR) in Asia/Kolkata time</p>
          </div>
          {charts.productionTrend.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.productionTrend} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DBE4E3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      name === 'totalValue' ? formatInr(Number(val)) : formatNumber(Number(val)),
                      name === 'totalValue' ? 'Production Value' : String(name),
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="totalValue"
                    name="totalValue"
                    stroke="#005453"
                    fill="#16ABA9"
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-muted border border-dashed border-border-subtle rounded-card">
              Log production batches to populate daily trend.
            </div>
          )}
        </div>

        {/* Chart 2: Product-Wise Totals (grouped by productType + unit) */}
        <div className="rounded-panel bg-surface border border-border-subtle p-6 space-y-4">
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
                <BarChart data={charts.productWiseTotals} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DBE4E3" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      name === 'totalAmount' || name === 'paidAmount'
                        ? formatInr(Number(val))
                        : formatNumber(Number(val)),
                      name === 'totalAmount'
                        ? 'Total Value'
                        : name === 'paidAmount'
                        ? 'Paid'
                        : String(name),
                    ]}
                  />
                  <Bar dataKey="totalAmount" name="totalAmount" fill="#005453" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="paidAmount" name="paidAmount" fill="#16ABA9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-muted border border-dashed border-border-subtle rounded-card">
              No product breakdown data yet.
            </div>
          )}
        </div>

        {/* Chart 3: Sub-Brand Comparison */}
        <div className="rounded-panel bg-surface border border-border-subtle p-6 space-y-4">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">
              Sub-Brand Comparison
            </h2>
            <p className="text-xs text-muted">Total value vs. cleared paid &amp; outstanding balance (INR)</p>
          </div>
          {charts.subBrandComparison.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.subBrandComparison} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DBE4E3" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatInr(Number(val)),
                      name === 'totalAmount'
                        ? 'Production Value'
                        : name === 'paidAmount'
                        ? 'Paid'
                        : 'Outstanding Balance',
                    ]}
                  />
                  <Bar dataKey="totalAmount" name="totalAmount" fill="#005453" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="paidAmount" name="paidAmount" fill="#16ABA9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="balanceAmount" name="balanceAmount" fill="#D97706" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-muted border border-dashed border-border-subtle rounded-card">
              Add sub-brands and batches to compare performance.
            </div>
          )}
        </div>

        {/* Chart 4: Payment Trend (Cleared Only) */}
        <div className="rounded-panel bg-surface border border-border-subtle p-6 space-y-4">
          <div>
            <h2 className="font-headline text-base font-semibold text-deep-teal">Payment Trend</h2>
            <p className="text-xs text-muted">Daily cleared collections (INR) in Asia/Kolkata time</p>
          </div>
          {charts.paymentTrend.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.paymentTrend} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DBE4E3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#5E7A7A' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatInr(Number(val)), 'Cleared Payments']}
                  />
                  <Bar dataKey="amount" name="Cleared Payments" fill="#16ABA9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-sm text-muted border border-dashed border-border-subtle rounded-card">
              Record cleared payments to visualize collection trends.
            </div>
          )}
        </div>
      </div>

      {/* Recent Batches & Lab Readings */}
      <div className="rounded-panel bg-surface border border-border-subtle p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-base font-semibold text-deep-teal">
            Recent Batches &amp; Lab Readings
          </h2>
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
              <div key={b.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-deep-teal">{b.batchCode}</p>
                  <p className="text-xs text-muted truncate">
                    {b.subBrandName} · {b.sku}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono tabular-nums text-xs font-medium text-on-surface">
                    {formatNumber(b.quantity ?? b.casesProduced)} {b.unit || 'cases'} ·{' '}
                    {formatInr(b.totalAmount ?? 0)}
                  </p>
                  <p className="font-mono text-[11px] text-muted">
                    TDS {b.tdsPpm} ppm · pH {b.phLevel}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted py-8 text-center">No batches logged yet.</p>
        )}
      </div>
    </div>
  );
};
