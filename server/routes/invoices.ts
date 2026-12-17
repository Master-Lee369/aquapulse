import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { GSTIN_PATTERN, GstInvoice, Payment, SubBrand } from '../models/index.ts';

const router = Router();

const PACKAGED_WATER_HSN = '22011010';
const GST_RATE_PERCENT = 18;

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

function computeGst(cases: number, ratePerCase: number, supplyType: 'intra_state' | 'inter_state') {
  const taxableValue = roundCurrency(cases * ratePerCase);
  const totalTax = roundCurrency((taxableValue * GST_RATE_PERCENT) / 100);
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

// GET /api/invoices
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const { companyId, role, subBrandId } = req.auth!;
    const filter: Record<string, unknown> = { companyId };
    if (role === 'sub_brand_owner') {
      if (!subBrandId || !mongoose.Types.ObjectId.isValid(subBrandId)) {
        return res.status(200).json({ ok: true, items: [] });
      }
      filter.subBrandId = subBrandId;
    }

    const items = await GstInvoice.find(filter).sort({ createdAt: -1 });
    return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load GST invoices.',
    });
  }
});

// GET /api/invoices/:id
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid invoice ID.' });
    }

    await connectToMongo();
    const invoice = await GstInvoice.findById(id);
    if (!invoice) {
      return res.status(404).json({ ok: false, error: 'Invoice not found.' });
    }
    if (String(invoice.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: invoice belongs to another company.' });
    }
    if (req.auth!.role === 'sub_brand_owner' && String(invoice.subBrandId) !== req.auth!.subBrandId) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: sub-brand owner cannot read another sub-brand invoice.',
      });
    }

    return res.status(200).json({ ok: true, item: invoice.toJSON() });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch invoice.',
    });
  }
});

// POST /api/invoices — Admin only; verifies subBrandId belongs to company & calculates GST on server
router.post('/', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const body = (req.body || {}) as Record<string, unknown>;
    const companyId = req.auth!.companyId;
    const ownerId = req.auth!.userId;

    const subBrandId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';
    if (!mongoose.Types.ObjectId.isValid(subBrandId)) {
      return res.status(400).json({ ok: false, error: 'A valid subBrandId is required.' });
    }

    const subBrand = await SubBrand.findOne({ _id: subBrandId, companyId });
    if (!subBrand) {
      return res.status(404).json({
        ok: false,
        error: 'Referenced sub-brand does not exist within your company.',
      });
    }

    const invoiceNumber =
      typeof body.invoiceNumber === 'string'
        ? body.invoiceNumber.trim().toUpperCase().replace(/[^A-Z0-9-/]/g, '')
        : '';
    const buyerName = typeof body.buyerName === 'string' ? body.buyerName.trim() : '';
    const buyerGstin = typeof body.buyerGstin === 'string' ? body.buyerGstin.trim().toUpperCase() : '';
    const supplyType = body.supplyType === 'inter_state' ? 'inter_state' : 'intra_state';
    const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
    const cases = Number(body.cases);
    const ratePerCase = Number(body.ratePerCase);
    const status = typeof body.status === 'string' ? body.status : 'issued';

    if (invoiceNumber.length < 3 || buyerName.length < 2 || sku.length < 2) {
      return res.status(400).json({ ok: false, error: 'Invoice number, buyer name, and SKU are required.' });
    }
    if (!GSTIN_PATTERN.test(buyerGstin)) {
      return res.status(400).json({ ok: false, error: 'Enter a valid 15-character Buyer GSTIN.' });
    }
    if (!Number.isFinite(cases) || cases <= 0 || !Number.isFinite(ratePerCase) || ratePerCase <= 0) {
      return res.status(400).json({ ok: false, error: 'Cases and rate per case must be positive.' });
    }
    if (status !== 'draft' && status !== 'issued' && status !== 'paid' && status !== 'cancelled') {
      return res.status(400).json({ ok: false, error: 'Invalid invoice status.' });
    }

    const breakup = computeGst(cases, ratePerCase, supplyType);

    const invoice = await GstInvoice.create({
      companyId,
      ownerId,
      subBrandId: subBrand._id,
      invoiceNumber,
      buyerName,
      buyerGstin,
      supplyType,
      hsnCode: PACKAGED_WATER_HSN,
      sku,
      cases,
      ratePerCase,
      ...breakup,
      status,
    });

    return res.status(201).json({ ok: true, item: invoice.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create GST invoice.',
    });
  }
});

// PATCH /api/invoices/:id — Admin only within own company
router.patch('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid invoice ID.' });
    }

    await connectToMongo();
    const invoice = await GstInvoice.findById(id);
    if (!invoice) {
      return res.status(404).json({ ok: false, error: 'Invoice not found.' });
    }
    if (String(invoice.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: invoice belongs to another company.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.status === 'string') {
      if (
        body.status !== 'draft' &&
        body.status !== 'issued' &&
        body.status !== 'paid' &&
        body.status !== 'cancelled'
      ) {
        return res.status(400).json({ ok: false, error: 'Invalid invoice status.' });
      }
      invoice.status = body.status;
    }

    if (body.cases !== undefined) invoice.cases = Number(body.cases);
    if (body.ratePerCase !== undefined) invoice.ratePerCase = Number(body.ratePerCase);
    if (body.supplyType === 'intra_state' || body.supplyType === 'inter_state') {
      invoice.supplyType = body.supplyType;
    }

    const breakup = computeGst(invoice.cases, invoice.ratePerCase, invoice.supplyType);
    invoice.taxableValue = breakup.taxableValue;
    invoice.cgstAmount = breakup.cgstAmount;
    invoice.sgstAmount = breakup.sgstAmount;
    invoice.igstAmount = breakup.igstAmount;
    invoice.totalAmount = breakup.totalAmount;

    await invoice.save();
    return res.status(200).json({ ok: true, item: invoice.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update invoice.',
    });
  }
});

// DELETE /api/invoices/:id — Admin only within own company
router.delete('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid invoice ID.' });
    }

    await connectToMongo();
    const invoice = await GstInvoice.findById(id);
    if (!invoice) {
      return res.status(404).json({ ok: false, error: 'Invoice not found.' });
    }
    if (String(invoice.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: invoice belongs to another company.' });
    }
    if (invoice.status === 'paid') {
      return res.status(409).json({ ok: false, error: 'Cannot delete a paid invoice.' });
    }

    const clearedPayment = await Payment.findOne({
      companyId: req.auth!.companyId,
      invoiceId: invoice._id,
      status: 'cleared',
    });
    if (clearedPayment) {
      return res.status(409).json({
        ok: false,
        error: 'Cannot delete an invoice with cleared payments. Reverse or delete its payments first.',
      });
    }

    await GstInvoice.deleteOne({ _id: invoice._id });
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete invoice.',
    });
  }
});

export default router;
