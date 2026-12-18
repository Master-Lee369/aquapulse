import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth } from '../middleware/auth.ts';
import {
  InventoryItem,
  Payment,
  ProductionRecord,
  Purchase,
} from '../models/index.ts';
import { IST_TIMEZONE, resolveKolkataDateRange } from '../utils/kolkataTime.ts';

const router = Router();

function roundCurrency(val: unknown): number {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

// GET /api/dashboard — All numbers & chart series from MongoDB aggregations
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const { companyId, role, subBrandId: userSubBrandId } = req.auth!;
    const companyObjectId = new mongoose.Types.ObjectId(companyId);
    const isOwner = role === 'sub_brand_owner';

    const requestedSubBrandId =
      typeof req.query.subBrandId === 'string' ? req.query.subBrandId.trim() : '';

    if (isOwner) {
      if (requestedSubBrandId && requestedSubBrandId !== userSubBrandId) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: sub-brand owners can only view their own sub-brand dashboard.',
        });
      }
      if (!userSubBrandId || !mongoose.Types.ObjectId.isValid(userSubBrandId)) {
        return res.status(200).json({
          ok: true,
          scope: 'sub_brand_owner',
          timezone: IST_TIMEZONE,
          cards: {
            todayProduction: { date: resolveKolkataDateRange('daily').startDateStr, byUnit: [], batchCount: 0, totalValue: 0 },
            productionValue: { totalValue: 0, batches: 0, byUnit: [] },
            paymentsReceived: { totalAmount: 0, count: 0 },
            outstandingBalance: { totalAmount: 0 },
            purchaseSpend: null,
            lowStockCount: null,
          },
          charts: {
            productionTrend: [],
            productWiseTotals: [],
            subBrandComparison: [],
            paymentTrend: [],
          },
        });
      }
    }

    const scopeMatch: Record<string, unknown> = { companyId: companyObjectId };
    if (isOwner && userSubBrandId) {
      scopeMatch.subBrandId = new mongoose.Types.ObjectId(userSubBrandId);
    } else if (requestedSubBrandId) {
      if (!mongoose.Types.ObjectId.isValid(requestedSubBrandId)) {
        return res.status(400).json({ ok: false, error: 'Invalid subBrandId.' });
      }
      scopeMatch.subBrandId = new mongoose.Types.ObjectId(requestedSubBrandId);
    }

    const todayRange = resolveKolkataDateRange('daily');

    const [
      todayByUnitRaw,
      prodSummaryRaw,
      prodByUnitRaw,
      clearedPaymentsRaw,
      productionTrendRaw,
      productWiseRaw,
      subBrandCompRaw,
      paymentTrendRaw,
      purchaseSpendRaw,
      lowStockRaw,
    ] = await Promise.all([
      // 1. Today's production (IST day) grouped by unit — never mixing bottles, cans, cases
      ProductionRecord.aggregate([
        {
          $match: {
            ...scopeMatch,
            productionDate: { $gte: todayRange.startUtc, $lte: todayRange.endUtc },
          },
        },
        {
          $group: {
            _id: '$unit',
            quantity: { $sum: '$quantity' },
            batches: { $sum: 1 },
            value: { $sum: '$totalAmount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // 2. Overall production value, outstanding balance
      ProductionRecord.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: null,
            totalValue: { $sum: '$totalAmount' },
            outstandingBalance: { $sum: '$balanceAmount' },
            batches: { $sum: 1 },
          },
        },
      ]),

      // 2b. Overall quantity grouped by unit
      ProductionRecord.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: '$unit',
            quantity: { $sum: '$quantity' },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      // 3. Payments received (CLEARED payments only)
      Payment.aggregate([
        {
          $match: {
            ...scopeMatch,
            status: 'cleared',
          },
        },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),

      // 4. Chart: Production trend by IST day with separate unit quantities
      ProductionRecord.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$productionDate',
                timezone: IST_TIMEZONE,
              },
            },
            totalValue: { $sum: '$totalAmount' },
            batches: { $sum: 1 },
            bottles: {
              $sum: { $cond: [{ $eq: ['$unit', 'bottles'] }, '$quantity', 0] },
            },
            cans: {
              $sum: { $cond: [{ $eq: ['$unit', 'cans'] }, '$quantity', 0] },
            },
            cases: {
              $sum: { $cond: [{ $eq: ['$unit', 'cases'] }, '$quantity', 0] },
            },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 30 },
        { $sort: { _id: 1 } },
      ]),

      // 5. Chart: Product-wise totals grouped by productType & unit (never mixes units)
      ProductionRecord.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: { productType: '$productType', unit: '$unit' },
            quantity: { $sum: '$quantity' },
            totalAmount: { $sum: '$totalAmount' },
            paidAmount: { $sum: '$paidAmount' },
            balanceAmount: { $sum: '$balanceAmount' },
            batches: { $sum: 1 },
          },
        },
        { $sort: { '_id.productType': 1, '_id.unit': 1 } },
      ]),

      // 6. Chart: Sub-brand comparison
      ProductionRecord.aggregate([
        { $match: scopeMatch },
        {
          $group: {
            _id: '$subBrandId',
            subBrandName: { $first: '$subBrandName' },
            totalAmount: { $sum: '$totalAmount' },
            paidAmount: { $sum: '$paidAmount' },
            balanceAmount: { $sum: '$balanceAmount' },
            batches: { $sum: 1 },
            bottles: {
              $sum: { $cond: [{ $eq: ['$unit', 'bottles'] }, '$quantity', 0] },
            },
            cans: {
              $sum: { $cond: [{ $eq: ['$unit', 'cans'] }, '$quantity', 0] },
            },
            cases: {
              $sum: { $cond: [{ $eq: ['$unit', 'cases'] }, '$quantity', 0] },
            },
          },
        },
        { $sort: { totalAmount: -1 } },
      ]),

      // 7. Chart: Payment trend (CLEARED payments only, grouped by IST day)
      Payment.aggregate([
        {
          $match: {
            ...scopeMatch,
            status: 'cleared',
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$paidAt',
                timezone: IST_TIMEZONE,
              },
            },
            amount: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 30 },
        { $sort: { _id: 1 } },
      ]),

      // 8. Admin-only: Purchase spend (excluding cancelled)
      isOwner
        ? Promise.resolve([])
        : Purchase.aggregate([
            {
              $match: {
                companyId: companyObjectId,
                status: { $ne: 'cancelled' },
              },
            },
            {
              $group: {
                _id: null,
                totalSpend: { $sum: '$totalAmount' },
                paidSpend: { $sum: '$paidAmount' },
                balancePayable: { $sum: '$balanceAmount' },
                count: { $sum: 1 },
              },
            },
          ]),

      // 9. Admin-only: Low-stock inventory count (quantityOnHand <= reorderLevel)
      isOwner
        ? Promise.resolve([])
        : InventoryItem.aggregate([
            {
              $match: {
                companyId: companyObjectId,
                $expr: { $lte: ['$quantityOnHand', '$reorderLevel'] },
              },
            },
            { $count: 'count' },
          ]),
    ]);

    const todayByUnit = todayByUnitRaw.map((row) => ({
      unit: String(row._id || 'cases'),
      quantity: Number(row.quantity || 0),
      batches: Number(row.batches || 0),
      value: roundCurrency(row.value),
    }));

    const prodSummary = prodSummaryRaw[0] || {
      totalValue: 0,
      outstandingBalance: 0,
      batches: 0,
    };
    const clearedSummary = clearedPaymentsRaw[0] || { totalAmount: 0, count: 0 };
    const purchaseSummary = isOwner
      ? null
      : purchaseSpendRaw[0] || {
          totalSpend: 0,
          paidSpend: 0,
          balancePayable: 0,
          count: 0,
        };
    const lowStockCount = isOwner ? null : Number(lowStockRaw[0]?.count || 0);

    return res.status(200).json({
      ok: true,
      scope: isOwner ? 'sub_brand_owner' : 'admin',
      timezone: IST_TIMEZONE,
      cards: {
        todayProduction: {
          date: todayRange.startDateStr,
          byUnit: todayByUnit,
          batchCount: todayByUnit.reduce((acc, u) => acc + u.batches, 0),
          totalValue: roundCurrency(todayByUnit.reduce((acc, u) => acc + u.value, 0)),
        },
        productionValue: {
          totalValue: roundCurrency(prodSummary.totalValue),
          batches: Number(prodSummary.batches || 0),
          byUnit: prodByUnitRaw.map((r) => ({
            unit: String(r._id || 'cases'),
            quantity: Number(r.quantity || 0),
          })),
        },
        paymentsReceived: {
          totalAmount: roundCurrency(clearedSummary.totalAmount),
          count: Number(clearedSummary.count || 0),
        },
        outstandingBalance: {
          totalAmount: roundCurrency(prodSummary.outstandingBalance),
        },
        purchaseSpend: purchaseSummary
          ? {
              totalSpend: roundCurrency(purchaseSummary.totalSpend),
              paidSpend: roundCurrency(purchaseSummary.paidSpend),
              balancePayable: roundCurrency(purchaseSummary.balancePayable),
              count: Number(purchaseSummary.count || 0),
            }
          : null,
        lowStockCount,
      },
      charts: {
        productionTrend: productionTrendRaw.map((r) => ({
          date: String(r._id),
          totalValue: roundCurrency(r.totalValue),
          batches: Number(r.batches || 0),
          bottles: Number(r.bottles || 0),
          cans: Number(r.cans || 0),
          cases: Number(r.cases || 0),
        })),
        productWiseTotals: productWiseRaw.map((r) => ({
          label: `${r._id.productType} (${r._id.unit})`,
          productType: String(r._id.productType),
          unit: String(r._id.unit),
          quantity: Number(r.quantity || 0),
          totalAmount: roundCurrency(r.totalAmount),
          paidAmount: roundCurrency(r.paidAmount),
          balanceAmount: roundCurrency(r.balanceAmount),
          batches: Number(r.batches || 0),
        })),
        subBrandComparison: subBrandCompRaw.map((r) => ({
          subBrandId: String(r._id),
          name: String(r.subBrandName),
          totalAmount: roundCurrency(r.totalAmount),
          paidAmount: roundCurrency(r.paidAmount),
          balanceAmount: roundCurrency(r.balanceAmount),
          batches: Number(r.batches || 0),
          bottles: Number(r.bottles || 0),
          cans: Number(r.cans || 0),
          cases: Number(r.cases || 0),
        })),
        paymentTrend: paymentTrendRaw.map((r) => ({
          date: String(r._id),
          amount: roundCurrency(r.amount),
          count: Number(r.count || 0),
        })),
      },
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load dashboard metrics.',
    });
  }
});

export default router;
