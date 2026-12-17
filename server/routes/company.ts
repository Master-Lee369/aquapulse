import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { Company, GSTIN_PATTERN, GstInvoice, ProductionRecord, SubBrand } from '../models/index.ts';

const router = Router();

const PACKAGED_WATER_HSN = '22011010';

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

function buildGstBreakup(cases: number, ratePerCase: number, supplyType: 'intra_state' | 'inter_state') {
  const taxableValue = roundCurrency(cases * ratePerCase);
  const totalTax = roundCurrency((taxableValue * 18) / 100);
  if (supplyType === 'intra_state') {
    const half = roundCurrency(totalTax / 2);
    return {
      taxableValue,
      cgstAmount: half,
      sgstAmount: roundCurrency(totalTax - half),
      igstAmount: 0,
      totalAmount: roundCurrency(taxableValue + totalTax),
    };
  }
  return {
    taxableValue,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: totalTax,
    totalAmount: roundCurrency(taxableValue + totalTax),
  };
}

// PATCH /api/company — Admin only updates own company details
router.patch('/', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const company = await Company.findById(req.auth!.companyId);
    if (!company) {
      return res.status(404).json({ ok: false, error: 'Company not found.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.name === 'string') company.name = body.name.trim();
    if (typeof body.gstin === 'string') {
      const cleanGstin = body.gstin.trim().toUpperCase();
      if (!GSTIN_PATTERN.test(cleanGstin)) {
        return res.status(400).json({ ok: false, error: 'Please enter a valid 15-character GSTIN.' });
      }
      company.gstin = cleanGstin;
    }
    if (typeof body.city === 'string') company.city = body.city.trim();
    if (typeof body.state === 'string') company.state = body.state.trim();
    if (typeof body.bisLicense === 'string') company.bisLicense = body.bisLicense.trim();
    if (typeof body.fssaiLicense === 'string') company.fssaiLicense = body.fssaiLicense.trim();
    if (typeof body.plantCode === 'string') {
      company.plantCode = body.plantCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    }

    await company.save();
    return res.status(200).json({ ok: true, company: company.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save plant details.',
    });
  }
});

// POST /api/company/seed — Admin only seeds starter plant records into their own company in MongoDB
router.post('/seed', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const companyId = req.auth!.companyId;
    const ownerId = req.auth!.userId;

    const existingCount = await SubBrand.countDocuments({ companyId });
    if (existingCount > 0) {
      return res.status(409).json({
        ok: false,
        error: 'Sample records cannot be seeded because sub-brands already exist for this plant.',
      });
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [sb1, sb2] = await SubBrand.create(
          [
            {
              companyId,
              ownerId,
              brandName: 'Sahyadri Pure',
              partnerContact: 'Rajesh Kulkarni',
              gstin: '27AABCS1429B1Z5',
              primarySku: '1L Mineral Bottle (12-pack)',
              monthlyQuotaCases: 18000,
              ratePerCase: 165,
              status: 'active',
            },
            {
              companyId,
              ownerId,
              brandName: 'Deccan Mist OEM',
              partnerContact: 'Ananya Deshmukh',
              gstin: '29AABCD4418K1Z2',
              primarySku: '500ml Packaged Water (24-pack)',
              monthlyQuotaCases: 12000,
              ratePerCase: 142,
              status: 'active',
            },
          ],
          { session, ordered: true }
        );

        await ProductionRecord.create(
          [
            {
              companyId,
              ownerId,
              subBrandId: sb1._id,
              subBrandName: sb1.brandName,
              batchCode: 'SP-2612-A1',
              productType: '1L',
              sku: '1L Mineral Bottle (12-pack)',
              quantity: 1450,
              unit: 'cases',
              unitPrice: 165,
              paidAmount: 0,
              tdsPpm: 68,
              phLevel: 7.3,
              status: 'dispatched',
            },
            {
              companyId,
              ownerId,
              subBrandId: sb2._id,
              subBrandName: sb2.brandName,
              batchCode: 'DM-2612-B4',
              productType: '500ml',
              sku: '500ml Packaged Water (24-pack)',
              quantity: 980,
              unit: 'cases',
              unitPrice: 142,
              paidAmount: 0,
              tdsPpm: 74,
              phLevel: 7.2,
              status: 'approved',
            },
            {
              companyId,
              ownerId,
              subBrandId: sb1._id,
              subBrandName: sb1.brandName,
              batchCode: 'SP-2612-A2',
              productType: '20L',
              sku: '20L Dispenser Jar',
              quantity: 620,
              unit: 'cans',
              unitPrice: 88,
              paidAmount: 0,
              tdsPpm: 64,
              phLevel: 7.4,
              status: 'qc_pending',
            },
          ],
          { session, ordered: true }
        );

        const invSeeds: Array<{
          subBrandId: mongoose.Types.ObjectId;
          invoiceNumber: string;
          buyerName: string;
          buyerGstin: string;
          supplyType: 'intra_state' | 'inter_state';
          sku: string;
          cases: number;
          ratePerCase: number;
          status: 'draft' | 'issued' | 'paid';
        }> = [
          {
            subBrandId: sb1._id,
            invoiceNumber: 'AP/26-27/0412',
            buyerName: 'Western Ghats Distributors LLP',
            buyerGstin: '27AAACW3910M1Z9',
            supplyType: 'intra_state',
            sku: '1L Mineral Bottle (12-pack)',
            cases: 850,
            ratePerCase: 165,
            status: 'paid',
          },
          {
            subBrandId: sb2._id,
            invoiceNumber: 'AP/26-27/0413',
            buyerName: 'Kaveri Hospitality Supplies',
            buyerGstin: '29AAACK8821D1Z4',
            supplyType: 'inter_state',
            sku: '500ml Packaged Water (24-pack)',
            cases: 640,
            ratePerCase: 142,
            status: 'issued',
          },
          {
            subBrandId: sb1._id,
            invoiceNumber: 'AP/26-27/0414',
            buyerName: 'Konkan Metro Retail Pvt Ltd',
            buyerGstin: '27AAACK5521R1Z1',
            supplyType: 'intra_state',
            sku: '20L Dispenser Jar',
            cases: 400,
            ratePerCase: 88,
            status: 'draft',
          },
        ];

        await GstInvoice.create(
          invSeeds.map((inv) => ({
            companyId,
            ownerId,
            subBrandId: inv.subBrandId,
            invoiceNumber: inv.invoiceNumber,
            buyerName: inv.buyerName,
            buyerGstin: inv.buyerGstin,
            supplyType: inv.supplyType,
            hsnCode: PACKAGED_WATER_HSN,
            sku: inv.sku,
            cases: inv.cases,
            ratePerCase: inv.ratePerCase,
            ...buildGstBreakup(inv.cases, inv.ratePerCase, inv.supplyType),
            status: inv.status,
          })),
          { session, ordered: true }
        );
      });
    } finally {
      await session.endSession();
    }

    return res.status(201).json({ ok: true });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to seed sample plant records.',
    });
  }
});

export default router;
