import mongoose from 'mongoose';
import {
  Company,
  InventoryItem,
  Payment,
  ProductionRecord,
  Purchase,
  StockMovement,
  SubBrand,
} from '../models/index.ts';
import {
  formatKolkataDateOnly,
  formatKolkataDateTime,
  resolveKolkataDateRange,
  type ReportPeriod,
} from './kolkataTime.ts';

export type ReportType = 'production' | 'payments' | 'purchases' | 'inventory' | 'statement';

export class ReportHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ReportColumn {
  key: string;
  label: string;
  format?: 'text' | 'currency' | 'number';
  align?: 'left' | 'right';
}

export interface ReportSummaryMetric {
  label: string;
  value: string;
  numericValue?: number;
}

export interface ReportPayload {
  type: ReportType;
  title: string;
  companyName: string;
  companyGstin: string;
  timezone: 'Asia/Kolkata';
  period: ReportPeriod;
  startDateStr: string;
  endDateStr: string;
  subBrandId: string | null;
  subBrandName: string | null;
  filtersApplied: {
    status?: string;
    category?: string;
    search?: string;
    lowStockOnly?: boolean;
  };
  summary: ReportSummaryMetric[];
  quantitiesByUnit: Array<{ unit: string; quantity: number }>;
  statementMeta?: {
    subBrandId: string;
    subBrandName: string;
    openingBalance: number;
    periodProductionValue: number;
    periodPaymentsReceived: number;
    closingBalance: number;
  };
  columns: ReportColumn[];
  rows: Array<Record<string, string | number>>;
}

function roundCurrency(val: unknown): number {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function formatInrText(amount: number): string {
  const rounded = roundCurrency(amount);
  const abs = Math.abs(rounded);
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function formatNumberText(val: number): string {
  return Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const VALID_REPORT_TYPES = new Set<ReportType>([
  'production',
  'payments',
  'purchases',
  'inventory',
  'statement',
]);

export async function generateReportData(
  auth: { userId: string; role: 'admin' | 'sub_brand_owner'; companyId: string; subBrandId?: string | null },
  query: Record<string, unknown>
): Promise<ReportPayload> {
  const rawType = typeof query.type === 'string' ? query.type.trim().toLowerCase() : 'production';
  if (!VALID_REPORT_TYPES.has(rawType as ReportType)) {
    throw new ReportHttpError(400, 'Invalid report type.');
  }
  const type = rawType as ReportType;
  const isOwner = auth.role === 'sub_brand_owner';

  if (isOwner && (type === 'purchases' || type === 'inventory')) {
    throw new ReportHttpError(
      403,
      'Forbidden: sub-brand owners cannot access purchases or inventory reports.'
    );
  }

  let range;
  try {
    range = resolveKolkataDateRange(query.period, query.startDate, query.endDate);
  } catch (err) {
    throw new ReportHttpError(400, err instanceof Error ? err.message : 'Invalid date range.');
  }

  const companyObjectId = new mongoose.Types.ObjectId(auth.companyId);
  const company = await Company.findById(companyObjectId).lean<{ name?: string; gstin?: string } | null>();
  const companyName = company?.name || 'Bottling Plant';
  const companyGstin = company?.gstin || '';

  const requestedSubBrandId =
    typeof query.subBrandId === 'string' ? query.subBrandId.trim() : '';

  if (isOwner && requestedSubBrandId && requestedSubBrandId !== (auth.subBrandId || '')) {
    throw new ReportHttpError(
      403,
      'Forbidden: sub-brand owners can only view reports for their own sub-brand.'
    );
  }

  let effectiveSubBrandId: string | null = null;
  let effectiveSubBrandName: string | null = null;

  if (isOwner) {
    if (!auth.subBrandId || !mongoose.Types.ObjectId.isValid(auth.subBrandId)) {
      throw new ReportHttpError(403, 'Sub-brand owner account has no assigned sub-brand.');
    }
    effectiveSubBrandId = auth.subBrandId;
  } else if (requestedSubBrandId) {
    if (!mongoose.Types.ObjectId.isValid(requestedSubBrandId)) {
      throw new ReportHttpError(400, 'Invalid subBrandId filter.');
    }
    effectiveSubBrandId = requestedSubBrandId;
  }

  const subBrandsList = await SubBrand.find({ companyId: companyObjectId })
    .sort({ createdAt: 1 })
    .lean<Array<{ _id: mongoose.Types.ObjectId; brandName: string }>>();
  const subBrandNameMap = new Map<string, string>(
    subBrandsList.map((sb) => [String(sb._id), sb.brandName])
  );

  if (effectiveSubBrandId) {
    const sbName = subBrandNameMap.get(effectiveSubBrandId);
    if (!sbName) {
      throw new ReportHttpError(404, 'Referenced sub-brand does not exist in your company.');
    }
    effectiveSubBrandName = sbName;
  }

  const statusFilter = typeof query.status === 'string' ? query.status.trim() : '';
  const categoryFilter = typeof query.category === 'string' ? query.category.trim() : '';
  const searchFilter = typeof query.search === 'string' ? query.search.trim().slice(0, 80) : '';
  const lowStockOnly = query.lowStockOnly === 'true' || query.lowStockOnly === true;

  const filtersApplied: ReportPayload['filtersApplied'] = {
    ...(statusFilter && statusFilter !== 'all' ? { status: statusFilter } : {}),
    ...(categoryFilter && categoryFilter !== 'all' ? { category: categoryFilter } : {}),
    ...(searchFilter ? { search: searchFilter } : {}),
    ...(lowStockOnly ? { lowStockOnly: true } : {}),
  };

  // 1. PRODUCTION REPORT
  if (type === 'production') {
    const match: Record<string, unknown> = {
      companyId: companyObjectId,
      productionDate: { $gte: range.startUtc, $lte: range.endUtc },
    };
    if (effectiveSubBrandId) {
      match.subBrandId = new mongoose.Types.ObjectId(effectiveSubBrandId);
    }
    if (statusFilter && statusFilter !== 'all') {
      match.status = statusFilter;
    }
    if (searchFilter) {
      const rx = new RegExp(escapeRegex(searchFilter), 'i');
      match.$or = [{ batchCode: rx }, { subBrandName: rx }, { sku: rx }, { productType: rx }];
    }

    const [records, aggTotals, unitAgg] = await Promise.all([
      ProductionRecord.find(match).sort({ productionDate: -1, createdAt: -1 }).lean(),
      ProductionRecord.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            totalValue: { $sum: '$totalAmount' },
            paidAmount: { $sum: '$paidAmount' },
            balanceAmount: { $sum: '$balanceAmount' },
            count: { $sum: 1 },
          },
        },
      ]),
      ProductionRecord.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$unit',
            quantity: { $sum: '$quantity' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const t = aggTotals[0] || { totalValue: 0, paidAmount: 0, balanceAmount: 0, count: 0 };
    const quantitiesByUnit = unitAgg.map((u) => ({
      unit: String(u._id || 'cases'),
      quantity: Number(u.quantity || 0),
    }));

    return {
      type,
      title: 'Production Report',
      companyName,
      companyGstin,
      timezone: range.timezone,
      period: range.period,
      startDateStr: range.startDateStr,
      endDateStr: range.endDateStr,
      subBrandId: effectiveSubBrandId,
      subBrandName: effectiveSubBrandName,
      filtersApplied,
      summary: [
        { label: 'Total Batches', value: formatNumberText(Number(t.count || 0)), numericValue: Number(t.count || 0) },
        { label: 'Production Value', value: formatInrText(t.totalValue), numericValue: roundCurrency(t.totalValue) },
        { label: 'Payments Received', value: formatInrText(t.paidAmount), numericValue: roundCurrency(t.paidAmount) },
        { label: 'Outstanding Balance', value: formatInrText(t.balanceAmount), numericValue: roundCurrency(t.balanceAmount) },
      ],
      quantitiesByUnit,
      columns: [
        { key: 'date', label: 'Date (IST)', format: 'text', align: 'left' },
        { key: 'batchCode', label: 'Batch Code', format: 'text', align: 'left' },
        { key: 'subBrandName', label: 'Sub-Brand', format: 'text', align: 'left' },
        { key: 'product', label: 'Product', format: 'text', align: 'left' },
        { key: 'quantity', label: 'Qty', format: 'number', align: 'right' },
        { key: 'unit', label: 'Unit', format: 'text', align: 'left' },
        { key: 'unitPrice', label: 'Unit Price', format: 'currency', align: 'right' },
        { key: 'totalAmount', label: 'Total Value', format: 'currency', align: 'right' },
        { key: 'paidAmount', label: 'Paid', format: 'currency', align: 'right' },
        { key: 'balanceAmount', label: 'Balance', format: 'currency', align: 'right' },
        { key: 'status', label: 'QC Status', format: 'text', align: 'left' },
      ],
      rows: records.map((r) => ({
        date: formatKolkataDateOnly(r.productionDate || r.createdAt),
        batchCode: String(r.batchCode),
        subBrandName: String(r.subBrandName),
        product: `${r.productType || '1L'} · ${r.sku}`,
        quantity: Number(r.quantity || 0),
        unit: String(r.unit || 'cases'),
        unitPrice: roundCurrency(r.unitPrice),
        totalAmount: roundCurrency(r.totalAmount),
        paidAmount: roundCurrency(r.paidAmount),
        balanceAmount: roundCurrency(r.balanceAmount),
        status: String(r.status),
      })),
    };
  }

  // 2. PAYMENTS REPORT
  if (type === 'payments') {
    const match: Record<string, unknown> = {
      companyId: companyObjectId,
      paidAt: { $gte: range.startUtc, $lte: range.endUtc },
    };
    if (effectiveSubBrandId) {
      match.subBrandId = new mongoose.Types.ObjectId(effectiveSubBrandId);
    }
    if (statusFilter && statusFilter !== 'all') {
      match.status = statusFilter;
    }
    if (searchFilter) {
      const rx = new RegExp(escapeRegex(searchFilter), 'i');
      match.$or = [{ referenceNumber: rx }, { mode: rx }, { razorpayPaymentId: rx }];
    }

    const [records, clearedAgg, allAgg] = await Promise.all([
      Payment.find(match).sort({ paidAt: -1, createdAt: -1 }).lean(),
      Payment.aggregate([
        { $match: { ...match, status: 'cleared' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: match },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    const c = clearedAgg[0] || { total: 0, count: 0 };
    const a = allAgg[0] || { total: 0, count: 0 };

    return {
      type,
      title: 'Payments Report',
      companyName,
      companyGstin,
      timezone: range.timezone,
      period: range.period,
      startDateStr: range.startDateStr,
      endDateStr: range.endDateStr,
      subBrandId: effectiveSubBrandId,
      subBrandName: effectiveSubBrandName,
      filtersApplied,
      summary: [
        { label: 'Payments Received (Cleared)', value: formatInrText(c.total), numericValue: roundCurrency(c.total) },
        { label: 'Cleared Count', value: formatNumberText(Number(c.count || 0)), numericValue: Number(c.count || 0) },
        { label: 'Total Entries (All Status)', value: formatNumberText(Number(a.count || 0)), numericValue: Number(a.count || 0) },
      ],
      quantitiesByUnit: [],
      columns: [
        { key: 'date', label: 'Paid Date (IST)', format: 'text', align: 'left' },
        { key: 'referenceNumber', label: 'Reference #', format: 'text', align: 'left' },
        { key: 'subBrandName', label: 'Sub-Brand', format: 'text', align: 'left' },
        { key: 'mode', label: 'Mode', format: 'text', align: 'left' },
        { key: 'status', label: 'Status', format: 'text', align: 'left' },
        { key: 'amount', label: 'Amount', format: 'currency', align: 'right' },
      ],
      rows: records.map((p) => ({
        date: formatKolkataDateTime(p.paidAt || p.createdAt),
        referenceNumber: String(p.referenceNumber),
        subBrandName: p.subBrandId ? subBrandNameMap.get(String(p.subBrandId)) || '-' : '-',
        mode: String(p.mode).toUpperCase(),
        status: String(p.status),
        amount: roundCurrency(p.amount),
      })),
    };
  }

  // 3. PURCHASES REPORT (ADMIN ONLY)
  if (type === 'purchases') {
    const match: Record<string, unknown> = {
      companyId: companyObjectId,
      purchaseDate: { $gte: range.startUtc, $lte: range.endUtc },
    };
    if (effectiveSubBrandId) {
      match.subBrandId = new mongoose.Types.ObjectId(effectiveSubBrandId);
    }
    if (statusFilter && statusFilter !== 'all') {
      match.status = statusFilter;
    }
    if (categoryFilter && categoryFilter !== 'all') {
      match.itemCategory = categoryFilter;
    }
    if (searchFilter) {
      const rx = new RegExp(escapeRegex(searchFilter), 'i');
      match.$or = [{ vendorName: rx }, { invoiceNumber: rx }, { vendorGstin: rx }];
    }

    const activeMatch = statusFilter === 'cancelled' ? match : { ...match, status: { $ne: 'cancelled' } };

    const [records, aggTotals] = await Promise.all([
      Purchase.find(match).sort({ purchaseDate: -1, createdAt: -1 }).lean(),
      Purchase.aggregate([
        { $match: activeMatch },
        {
          $group: {
            _id: null,
            totalSpend: { $sum: '$totalAmount' },
            paidTotal: { $sum: '$paidAmount' },
            balanceTotal: { $sum: '$balanceAmount' },
            gstTotal: { $sum: '$gstAmount' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const t = aggTotals[0] || {
      totalSpend: 0,
      paidTotal: 0,
      balanceTotal: 0,
      gstTotal: 0,
      count: 0,
    };

    return {
      type,
      title: 'Purchases Report',
      companyName,
      companyGstin,
      timezone: range.timezone,
      period: range.period,
      startDateStr: range.startDateStr,
      endDateStr: range.endDateStr,
      subBrandId: effectiveSubBrandId,
      subBrandName: effectiveSubBrandName,
      filtersApplied,
      summary: [
        { label: 'Active Purchases', value: formatNumberText(Number(t.count || 0)), numericValue: Number(t.count || 0) },
        { label: 'Purchase Spend', value: formatInrText(t.totalSpend), numericValue: roundCurrency(t.totalSpend) },
        { label: 'Paid to Vendors', value: formatInrText(t.paidTotal), numericValue: roundCurrency(t.paidTotal) },
        { label: 'Payable Balance', value: formatInrText(t.balanceTotal), numericValue: roundCurrency(t.balanceTotal) },
        { label: 'Input GST', value: formatInrText(t.gstTotal), numericValue: roundCurrency(t.gstTotal) },
      ],
      quantitiesByUnit: [],
      columns: [
        { key: 'date', label: 'Date (IST)', format: 'text', align: 'left' },
        { key: 'invoiceNumber', label: 'Bill #', format: 'text', align: 'left' },
        { key: 'vendorName', label: 'Supplier', format: 'text', align: 'left' },
        { key: 'itemCategory', label: 'Category', format: 'text', align: 'left' },
        { key: 'quantity', label: 'Qty', format: 'number', align: 'right' },
        { key: 'unitPrice', label: 'Unit Cost', format: 'currency', align: 'right' },
        { key: 'gstAmount', label: 'GST', format: 'currency', align: 'right' },
        { key: 'totalAmount', label: 'Total', format: 'currency', align: 'right' },
        { key: 'paidAmount', label: 'Paid', format: 'currency', align: 'right' },
        { key: 'balanceAmount', label: 'Balance', format: 'currency', align: 'right' },
        { key: 'paymentMode', label: 'Mode', format: 'text', align: 'left' },
        { key: 'status', label: 'Status', format: 'text', align: 'left' },
      ],
      rows: records.map((p) => ({
        date: formatKolkataDateOnly(p.purchaseDate || p.createdAt),
        invoiceNumber: String(p.invoiceNumber),
        vendorName: String(p.vendorName),
        itemCategory: String(p.itemCategory).replace('_', ' '),
        quantity: Number(p.quantity || 0),
        unitPrice: roundCurrency(p.unitPrice),
        gstAmount: roundCurrency(p.gstAmount),
        totalAmount: roundCurrency(p.totalAmount),
        paidAmount: roundCurrency(p.paidAmount),
        balanceAmount: roundCurrency(p.balanceAmount),
        paymentMode: String(p.paymentMode).toUpperCase(),
        status: String(p.status),
      })),
    };
  }

  // 4. INVENTORY REPORT (ADMIN ONLY)
  if (type === 'inventory') {
    const match: Record<string, unknown> = { companyId: companyObjectId };
    if (effectiveSubBrandId) {
      match.subBrandId = new mongoose.Types.ObjectId(effectiveSubBrandId);
    }
    if (categoryFilter && categoryFilter !== 'all') {
      match.category = categoryFilter;
    }
    if (lowStockOnly) {
      match.$expr = { $lte: ['$quantityOnHand', '$reorderLevel'] };
    }
    if (searchFilter) {
      const rx = new RegExp(escapeRegex(searchFilter), 'i');
      match.$or = [{ name: rx }, { skuCode: rx }, { category: rx }];
    }

    const [items, unitAgg, movementAgg] = await Promise.all([
      InventoryItem.find(match).sort({ name: 1 }).lean(),
      InventoryItem.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$unit',
            quantity: { $sum: '$quantityOnHand' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      StockMovement.aggregate([
        {
          $match: {
            companyId: companyObjectId,
            createdAt: { $gte: range.startUtc, $lte: range.endUtc },
          },
        },
        {
          $group: {
            _id: '$inventoryItemId',
            inQty: {
              $sum: {
                $cond: [{ $in: ['$movementType', ['in', 'adjustment']] }, '$quantity', 0],
              },
            },
            outQty: {
              $sum: {
                $cond: [{ $in: ['$movementType', ['out', 'dispatch']] }, '$quantity', 0],
              },
            },
          },
        },
      ]),
    ]);

    const movMap = new Map<string, { inQty: number; outQty: number }>();
    for (const m of movementAgg) {
      movMap.set(String(m._id), {
        inQty: Number(m.inQty || 0),
        outQty: Number(m.outQty || 0),
      });
    }

    let lowCount = 0;
    let totalStockValue = 0;
    const rows = items.map((item) => {
      const isLow = Number(item.quantityOnHand) <= Number(item.reorderLevel);
      if (isLow) lowCount += 1;
      const value = roundCurrency(Number(item.quantityOnHand) * Number(item.unitCost));
      totalStockValue = roundCurrency(totalStockValue + value);
      const mov = movMap.get(String(item._id)) || { inQty: 0, outQty: 0 };
      return {
        skuCode: String(item.skuCode),
        name: String(item.name),
        category: String(item.category).replace('_', ' '),
        unit: String(item.unit),
        quantityOnHand: Number(item.quantityOnHand || 0),
        reorderLevel: Number(item.reorderLevel || 0),
        inPeriod: mov.inQty,
        outPeriod: mov.outQty,
        status: isLow ? 'Low Stock' : 'In Stock',
        unitCost: roundCurrency(item.unitCost),
        stockValue: value,
      };
    });

    return {
      type,
      title: 'Inventory Report',
      companyName,
      companyGstin,
      timezone: range.timezone,
      period: range.period,
      startDateStr: range.startDateStr,
      endDateStr: range.endDateStr,
      subBrandId: effectiveSubBrandId,
      subBrandName: effectiveSubBrandName,
      filtersApplied,
      summary: [
        { label: 'Items Tracked', value: formatNumberText(items.length), numericValue: items.length },
        { label: 'Low Stock Items', value: formatNumberText(lowCount), numericValue: lowCount },
        { label: 'Stock Valuation', value: formatInrText(totalStockValue), numericValue: totalStockValue },
      ],
      quantitiesByUnit: unitAgg.map((u) => ({
        unit: String(u._id || 'units'),
        quantity: Number(u.quantity || 0),
      })),
      columns: [
        { key: 'skuCode', label: 'SKU', format: 'text', align: 'left' },
        { key: 'name', label: 'Item Name', format: 'text', align: 'left' },
        { key: 'category', label: 'Category', format: 'text', align: 'left' },
        { key: 'quantityOnHand', label: 'On Hand', format: 'number', align: 'right' },
        { key: 'unit', label: 'Unit', format: 'text', align: 'left' },
        { key: 'reorderLevel', label: 'Min Level', format: 'number', align: 'right' },
        { key: 'inPeriod', label: 'Period In', format: 'number', align: 'right' },
        { key: 'outPeriod', label: 'Period Out', format: 'number', align: 'right' },
        { key: 'status', label: 'Stock Status', format: 'text', align: 'left' },
        { key: 'unitCost', label: 'Unit Cost', format: 'currency', align: 'right' },
        { key: 'stockValue', label: 'Stock Value', format: 'currency', align: 'right' },
      ],
      rows,
    };
  }

  // 5. SUB-BRAND STATEMENT (OPENING BALANCE + ENTRIES + CLOSING BALANCE)
  let statementSubBrandId = effectiveSubBrandId;
  let statementSubBrandName = effectiveSubBrandName;

  if (!statementSubBrandId) {
    if (subBrandsList.length === 0) {
      return {
        type: 'statement',
        title: 'Sub-Brand Account Statement',
        companyName,
        companyGstin,
        timezone: range.timezone,
        period: range.period,
        startDateStr: range.startDateStr,
        endDateStr: range.endDateStr,
        subBrandId: null,
        subBrandName: null,
        filtersApplied,
        summary: [
          { label: 'Opening Balance', value: formatInrText(0), numericValue: 0 },
          { label: 'Production Value', value: formatInrText(0), numericValue: 0 },
          { label: 'Payments Received', value: formatInrText(0), numericValue: 0 },
          { label: 'Closing Balance', value: formatInrText(0), numericValue: 0 },
        ],
        quantitiesByUnit: [],
        statementMeta: {
          subBrandId: '',
          subBrandName: 'No sub-brand created yet',
          openingBalance: 0,
          periodProductionValue: 0,
          periodPaymentsReceived: 0,
          closingBalance: 0,
        },
        columns: [
          { key: 'date', label: 'Date (IST)', format: 'text', align: 'left' },
          { key: 'refCode', label: 'Reference', format: 'text', align: 'left' },
          { key: 'entryType', label: 'Type', format: 'text', align: 'left' },
          { key: 'particulars', label: 'Particulars', format: 'text', align: 'left' },
          { key: 'debit', label: 'Debit (Production)', format: 'currency', align: 'right' },
          { key: 'credit', label: 'Credit (Paid)', format: 'currency', align: 'right' },
          { key: 'balance', label: 'Running Balance', format: 'currency', align: 'right' },
        ],
        rows: [],
      };
    }
    statementSubBrandId = String(subBrandsList[0]._id);
    statementSubBrandName = subBrandsList[0].brandName;
  }

  const sbObjectId = new mongoose.Types.ObjectId(statementSubBrandId);

  const [
    openingProdAgg,
    openingPayAgg,
    periodProds,
    periodPays,
    periodUnitAgg,
  ] = await Promise.all([
    ProductionRecord.aggregate([
      {
        $match: {
          companyId: companyObjectId,
          subBrandId: sbObjectId,
          productionDate: { $lt: range.startUtc },
        },
      },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } },
    ]),
    Payment.aggregate([
      {
        $match: {
          companyId: companyObjectId,
          subBrandId: sbObjectId,
          status: 'cleared',
          paidAt: { $lt: range.startUtc },
        },
      },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    ProductionRecord.find({
      companyId: companyObjectId,
      subBrandId: sbObjectId,
      productionDate: { $gte: range.startUtc, $lte: range.endUtc },
    })
      .sort({ productionDate: 1, createdAt: 1 })
      .lean(),
    Payment.find({
      companyId: companyObjectId,
      subBrandId: sbObjectId,
      status: 'cleared',
      paidAt: { $gte: range.startUtc, $lte: range.endUtc },
    })
      .sort({ paidAt: 1, createdAt: 1 })
      .lean(),
    ProductionRecord.aggregate([
      {
        $match: {
          companyId: companyObjectId,
          subBrandId: sbObjectId,
          productionDate: { $gte: range.startUtc, $lte: range.endUtc },
        },
      },
      {
        $group: {
          _id: '$unit',
          quantity: { $sum: '$quantity' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const openingCharges = roundCurrency(openingProdAgg[0]?.total || 0);
  const openingCredits = roundCurrency(openingPayAgg[0]?.total || 0);
  const openingBalance = roundCurrency(openingCharges - openingCredits);

  interface RawLedgerEntry {
    sortAt: number;
    date: string;
    refCode: string;
    entryType: string;
    particulars: string;
    debit: number;
    credit: number;
  }

  const rawEntries: RawLedgerEntry[] = [];
  let periodProductionValue = 0;
  let periodPaymentsReceived = 0;

  for (const r of periodProds) {
    const dt = new Date(r.productionDate || r.createdAt);
    const total = roundCurrency(r.totalAmount);
    periodProductionValue = roundCurrency(periodProductionValue + total);
    rawEntries.push({
      sortAt: dt.getTime(),
      date: formatKolkataDateTime(dt),
      refCode: String(r.batchCode),
      entryType: 'Production',
      particulars: `${r.quantity} ${r.unit} · ${r.productType || '1L'} @ ${formatInrText(Number(r.unitPrice || 0))}`,
      debit: total,
      credit: 0,
    });
  }

  for (const p of periodPays) {
    const dt = new Date(p.paidAt || p.createdAt);
    const amt = roundCurrency(p.amount);
    periodPaymentsReceived = roundCurrency(periodPaymentsReceived + amt);
    rawEntries.push({
      sortAt: dt.getTime(),
      date: formatKolkataDateTime(dt),
      refCode: String(p.referenceNumber),
      entryType: 'Payment',
      particulars: `Cleared payment via ${String(p.mode).toUpperCase()}`,
      debit: 0,
      credit: amt,
    });
  }

  rawEntries.sort((a, b) => a.sortAt - b.sortAt);

  const filteredEntries = searchFilter
    ? rawEntries.filter(
        (e) =>
          e.refCode.toLowerCase().includes(searchFilter.toLowerCase()) ||
          e.particulars.toLowerCase().includes(searchFilter.toLowerCase()) ||
          e.entryType.toLowerCase().includes(searchFilter.toLowerCase())
      )
    : rawEntries;

  let runningBalance = openingBalance;
  const statementRows: Array<Record<string, string | number>> = [];
  for (const entry of filteredEntries) {
    runningBalance = roundCurrency(runningBalance + entry.debit - entry.credit);
    statementRows.push({
      date: entry.date,
      refCode: entry.refCode,
      entryType: entry.entryType,
      particulars: entry.particulars,
      debit: entry.debit,
      credit: entry.credit,
      balance: runningBalance,
    });
  }

  const closingBalance = roundCurrency(
    openingBalance + periodProductionValue - periodPaymentsReceived
  );

  return {
    type: 'statement',
    title: `Sub-Brand Statement · ${statementSubBrandName || ''}`,
    companyName,
    companyGstin,
    timezone: range.timezone,
    period: range.period,
    startDateStr: range.startDateStr,
    endDateStr: range.endDateStr,
    subBrandId: statementSubBrandId,
    subBrandName: statementSubBrandName,
    filtersApplied,
    summary: [
      { label: 'Opening Balance', value: formatInrText(openingBalance), numericValue: openingBalance },
      { label: 'Production Value', value: formatInrText(periodProductionValue), numericValue: periodProductionValue },
      { label: 'Payments Received (Cleared)', value: formatInrText(periodPaymentsReceived), numericValue: periodPaymentsReceived },
      { label: 'Closing Balance', value: formatInrText(closingBalance), numericValue: closingBalance },
    ],
    quantitiesByUnit: periodUnitAgg.map((u) => ({
      unit: String(u._id || 'cases'),
      quantity: Number(u.quantity || 0),
    })),
    statementMeta: {
      subBrandId: statementSubBrandId,
      subBrandName: statementSubBrandName || '',
      openingBalance,
      periodProductionValue,
      periodPaymentsReceived,
      closingBalance,
    },
    columns: [
      { key: 'date', label: 'Date & Time (IST)', format: 'text', align: 'left' },
      { key: 'refCode', label: 'Batch / Ref #', format: 'text', align: 'left' },
      { key: 'entryType', label: 'Entry', format: 'text', align: 'left' },
      { key: 'particulars', label: 'Particulars', format: 'text', align: 'left' },
      { key: 'debit', label: 'Debit', format: 'currency', align: 'right' },
      { key: 'credit', label: 'Credit', format: 'currency', align: 'right' },
      { key: 'balance', label: 'Balance', format: 'currency', align: 'right' },
    ],
    rows: statementRows,
  };
}
