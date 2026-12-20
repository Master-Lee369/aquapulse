import React, { useCallback, useEffect, useState } from 'react';
import {
  downloadReportExportApi,
  fetchReportApi,
  type ReportQueryParams,
} from '../../services/workspaceApi';
import type {
  ReportExportFormat,
  ReportPayload,
  ReportPeriod,
  ReportType,
  SubBrand,
} from '../../types/aquapulse';
import { formatInr, formatNumber } from '../../utils/gst';
import { WaterDropEmptyState } from './WaterDropEmptyState';

interface ReportsViewProps {
  isAccountAdmin: boolean;
  isSubBrandView: boolean;
  ownerSubBrandId?: string | null;
  subBrands: SubBrand[];
  isDemoMode: boolean;
}

function getTodayKolkataYmd(): string {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  isAccountAdmin,
  isSubBrandView,
  ownerSubBrandId,
  subBrands,
  isDemoMode,
}) => {
  const canViewAdminReports = isAccountAdmin && !isSubBrandView;
  const todayYmd = getTodayKolkataYmd();

  const availableTypes: Array<{ id: ReportType; label: string }> = canViewAdminReports
    ? [
        { id: 'production', label: 'Production' },
        { id: 'payments', label: 'Payments' },
        { id: 'purchases', label: 'Purchases' },
        { id: 'inventory', label: 'Inventory' },
        { id: 'statement', label: 'Sub-Brand Statement' },
      ]
    : [
        { id: 'statement', label: 'Sub-Brand Statement' },
        { id: 'production', label: 'Production' },
        { id: 'payments', label: 'Payments' },
      ];

  const [reportType, setReportType] = useState<ReportType>(
    canViewAdminReports ? 'production' : 'statement'
  );
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [startDate, setStartDate] = useState(todayYmd);
  const [endDate, setEndDate] = useState(todayYmd);
  const [subBrandId, setSubBrandId] = useState(
    !canViewAdminReports && ownerSubBrandId ? ownerSubBrandId : ''
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ReportExportFormat | null>(null);

  useEffect(() => {
    if (!canViewAdminReports && (reportType === 'purchases' || reportType === 'inventory')) {
      setReportType('statement');
    }
  }, [canViewAdminReports, reportType]);

  useEffect(() => {
    if (reportType === 'statement' && !subBrandId && subBrands.length > 0) {
      setSubBrandId(ownerSubBrandId || subBrands[0].id);
    }
  }, [reportType, subBrandId, subBrands, ownerSubBrandId]);

  const buildParams = useCallback((): ReportQueryParams => {
    return {
      type: reportType,
      period,
      startDate: period === 'custom' ? startDate : undefined,
      endDate: period === 'custom' ? endDate : undefined,
      subBrandId: !canViewAdminReports
        ? ownerSubBrandId || undefined
        : subBrandId || undefined,
      status: statusFilter,
      category: categoryFilter,
      search: searchFilter,
      lowStockOnly: reportType === 'inventory' ? lowStockOnly : undefined,
    };
  }, [
    reportType,
    period,
    startDate,
    endDate,
    canViewAdminReports,
    ownerSubBrandId,
    subBrandId,
    statusFilter,
    categoryFilter,
    searchFilter,
    lowStockOnly,
  ]);

  const loadReport = useCallback(async () => {
    if (isDemoMode) return;
    if (period === 'custom' && (!startDate || !endDate || startDate > endDate)) {
      setError('Select a valid start and end date where start is on or before end.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchReportApi(buildParams());
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, period, startDate, endDate, buildParams]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExport = async (format: ReportExportFormat) => {
    setError(null);
    setExporting(format);
    try {
      await downloadReportExportApi(buildParams(), format);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  };

  if (isDemoMode) {
    return (
      <div className="rounded-panel bg-surface border border-border-subtle p-8 text-center text-sm text-muted">
        Sign in to generate live Asia/Kolkata date-range reports, sub-brand statements, and CSV, Excel, or PDF exports.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Controls & Export Toolbar */}
      <div className="rounded-panel bg-surface border border-border-subtle p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Report Type Tabs */}
          <div className="flex items-center gap-1 p-1 bg-mist rounded-lg overflow-x-auto">
            {availableTypes.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setReportType(t.id);
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                  reportType === t.id
                    ? 'bg-surface text-deep-teal shadow-sm font-semibold'
                    : 'text-muted hover:text-deep-teal'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Export Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleExport('csv')}
              disabled={exporting !== null || loading}
              className="rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-deep-teal hover:bg-mist disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {exporting === 'csv' ? 'Exporting...' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={() => void handleExport('xlsx')}
              disabled={exporting !== null || loading}
              className="rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-semibold text-deep-teal hover:bg-mist disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {exporting === 'xlsx' ? 'Exporting...' : 'Export Excel (.xlsx)'}
            </button>
            <button
              type="button"
              onClick={() => void handleExport('pdf')}
              disabled={exporting !== null || loading}
              className="rounded-full bg-deep-teal text-on-deep-teal px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {exporting === 'pdf' ? 'Exporting...' : 'Export PDF'}
            </button>
          </div>
        </div>

        {/* Date Range (IST) & Screen Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2 border-t border-border-subtle items-end">
          <div className="lg:col-span-4">
            <label className="block text-xs font-semibold text-deep-teal mb-1">
              Period (Asia/Kolkata IST)
            </label>
            <div className="grid grid-cols-4 gap-1 p-1 bg-mist rounded-lg">
              {(['daily', 'weekly', 'monthly', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                    period === p
                      ? 'bg-surface text-deep-teal shadow-sm font-semibold'
                      : 'text-muted hover:text-deep-teal'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {period === 'custom' && (
            <>
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-deep-teal mb-1">From (IST)</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-deep-teal mb-1">To (IST)</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
                />
              </div>
            </>
          )}

          {canViewAdminReports && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-deep-teal mb-1">Sub-Brand</label>
              <select
                value={subBrandId}
                onChange={(e) => setSubBrandId(e.target.value)}
                className="w-full rounded-md border border-border-strong px-3 py-2 text-xs bg-surface focus:border-deep-teal focus:outline-none"
              >
                {reportType !== 'statement' && <option value="">All Sub-Brands</option>}
                {subBrands.map((sb) => (
                  <option key={sb.id} value={sb.id}>
                    {sb.brandName}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(reportType === 'production' || reportType === 'payments' || reportType === 'purchases') && (
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-deep-teal mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-md border border-border-strong px-3 py-2 text-xs bg-surface focus:border-deep-teal focus:outline-none"
              >
                <option value="all">All Statuses</option>
                {reportType === 'production' && (
                  <>
                    <option value="qc_pending">QC Pending</option>
                    <option value="approved">Approved</option>
                    <option value="dispatched">Dispatched</option>
                  </>
                )}
                {reportType === 'payments' && (
                  <>
                    <option value="cleared">Cleared</option>
                    <option value="pending">Pending</option>
                    <option value="failed">Failed</option>
                    <option value="refunded">Refunded</option>
                  </>
                )}
                {reportType === 'purchases' && (
                  <>
                    <option value="ordered">Ordered</option>
                    <option value="received">Received</option>
                    <option value="paid">Paid</option>
                    <option value="cancelled">Cancelled</option>
                  </>
                )}
              </select>
            </div>
          )}

          {reportType === 'inventory' && (
            <div className="lg:col-span-2 flex items-center pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-deep-teal cursor-pointer">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => setLowStockOnly(e.target.checked)}
                  className="rounded border-border-strong"
                />
                <span>Low Stock Only</span>
              </label>
            </div>
          )}

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Search</label>
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter rows..."
              className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          className="rounded-card bg-error/10 border border-error/30 px-5 py-3 flex items-center justify-between gap-4 text-xs text-error"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadReport()}
            className="font-semibold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Report Summary & Ledger Table */}
      {loading && !report ? (
        <div className="rounded-panel bg-surface border border-border-subtle p-10 text-center text-sm text-muted">
          Aggregating {reportType} report from MongoDB Atlas...
        </div>
      ) : report ? (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {report.summary.map((item) => (
              <div
                key={item.label}
                className="rounded-card bg-surface border border-border-subtle p-4 space-y-1"
              >
                <p className="text-xs font-medium text-muted">{item.label}</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-deep-teal">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {report.quantitiesByUnit.length > 0 && (
            <div className="rounded-card bg-surface border border-border-subtle px-5 py-3 flex flex-wrap items-center gap-4 text-xs">
              <span className="font-semibold text-deep-teal">Quantities by Unit:</span>
              {report.quantitiesByUnit.map((q) => (
                <span key={q.unit} className="font-mono tabular-nums text-on-surface">
                  {formatNumber(q.quantity)} {q.unit}
                </span>
              ))}
            </div>
          )}

          {/* Table */}
          <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border-subtle bg-mist/40 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-sm font-semibold text-deep-teal">{report.title}</h2>
                <p className="text-xs text-muted">
                  {report.startDateStr} to {report.endDateStr} ({report.timezone})
                  {report.subBrandName ? ` · ${report.subBrandName}` : ''}
                </p>
              </div>
              <span className="text-xs font-mono text-muted">{report.rows.length} rows</span>
            </div>

            {report.rows.length > 0 ? (
              <div className="overflow-auto max-h-[540px]">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-mist/95 backdrop-blur-sm">
                    <tr className="border-b border-border-subtle text-xs text-muted">
                      {report.columns.map((col) => (
                        <th
                          key={col.key}
                          className={`py-3 px-4 font-medium whitespace-nowrap ${
                            col.align === 'right' ? 'text-right' : 'text-left'
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-sm">
                    {report.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-light-aqua/20 transition-colors">
                        {report.columns.map((col) => {
                          const raw = row[col.key];
                          const formatted =
                            col.format === 'currency'
                              ? formatInr(Number(raw || 0))
                              : col.format === 'number'
                              ? formatNumber(Number(raw || 0))
                              : String(raw ?? '-');
                          return (
                            <td
                              key={col.key}
                              className={`py-3 px-4 whitespace-nowrap ${
                                col.align === 'right'
                                  ? 'text-right font-mono tabular-nums'
                                  : col.format === 'number'
                                  ? 'font-mono tabular-nums'
                                  : ''
                              }`}
                            >
                              {formatted}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <WaterDropEmptyState
                compact
                title="No report entries"
                description="No records match this report filter and IST date range."
              />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
};
