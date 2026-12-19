import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { GSTIN_PATTERN, SubBrand } from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';

const router = Router();

// GET /api/sub-brands — Admin gets all company sub-brands; sub_brand_owner gets only their own
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const { companyId, role, subBrandId } = req.auth!;

    if (role === 'sub_brand_owner') {
      if (!subBrandId || !mongoose.Types.ObjectId.isValid(subBrandId)) {
        return res.status(200).json({ ok: true, items: [] });
      }
      const items = await SubBrand.find({ _id: subBrandId, companyId }).sort({ createdAt: -1 });
      return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
    }

    const items = await SubBrand.find({ companyId }).sort({ createdAt: -1 });
    return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load sub-brands.',
    });
  }
});

// GET /api/sub-brands/:id — Enforce companyId and subBrandId ownership
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid sub-brand ID.' });
    }

    await connectToMongo();
    const subBrand = await SubBrand.findById(id);
    if (!subBrand) {
      return res.status(404).json({ ok: false, error: 'Sub-brand not found.' });
    }

    if (String(subBrand.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: sub-brand belongs to another company.' });
    }

    if (req.auth!.role === 'sub_brand_owner' && String(subBrand._id) !== req.auth!.subBrandId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: cannot access another sub-brand.' });
    }

    return res.status(200).json({ ok: true, item: subBrand.toJSON() });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch sub-brand.',
    });
  }
});

// POST /api/sub-brands — Admin only within own company
router.post('/', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const body = (req.body || {}) as Record<string, unknown>;

    const brandName = typeof body.brandName === 'string' ? body.brandName.trim() : '';
    const partnerContact = typeof body.partnerContact === 'string' ? body.partnerContact.trim() : '';
    const gstin = typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase() : '';
    const primarySku = typeof body.primarySku === 'string' ? body.primarySku.trim() : '';
    const monthlyQuotaCases = Number(body.monthlyQuotaCases);
    const ratePerCase = Number(body.ratePerCase);

    if (brandName.length < 2 || partnerContact.length < 2 || primarySku.length < 2) {
      return res.status(400).json({
        ok: false,
        error: 'Sub-brand name, partner contact, and primary SKU are required.',
      });
    }
    if (!GSTIN_PATTERN.test(gstin)) {
      return res.status(400).json({ ok: false, error: 'Enter a valid 15-character GSTIN.' });
    }
    if (!Number.isFinite(monthlyQuotaCases) || monthlyQuotaCases < 0 || !Number.isFinite(ratePerCase) || ratePerCase < 0) {
      return res.status(400).json({ ok: false, error: 'Quota and rate must be non-negative numbers.' });
    }

    const subBrand = await SubBrand.create({
      companyId: req.auth!.companyId,
      ownerId: req.auth!.userId,
      brandName,
      partnerContact,
      gstin,
      primarySku,
      monthlyQuotaCases,
      ratePerCase,
      status: 'active',
    });

    await recordAuditLog({
      companyId: req.auth!.companyId,
      subBrandId: subBrand._id,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'sub_brand.created',
      resourceType: 'SubBrand',
      resourceId: String(subBrand._id),
      summary: `Created sub-brand "${subBrand.brandName}" (${subBrand.primarySku})`,
      oldValues: null,
      newValues: {
        brandName: subBrand.brandName,
        partnerContact: subBrand.partnerContact,
        gstin: subBrand.gstin,
        primarySku: subBrand.primarySku,
        monthlyQuotaCases: subBrand.monthlyQuotaCases,
        ratePerCase: subBrand.ratePerCase,
        status: subBrand.status,
      },
      ipAddress: extractClientIp(req),
    });

    return res.status(201).json({ ok: true, item: subBrand.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create sub-brand.',
    });
  }
});

// PATCH /api/sub-brands/:id — Admin only within own company
router.patch('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid sub-brand ID.' });
    }

    await connectToMongo();
    const subBrand = await SubBrand.findById(id);
    if (!subBrand) {
      return res.status(404).json({ ok: false, error: 'Sub-brand not found.' });
    }
    if (String(subBrand.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: sub-brand belongs to another company.' });
    }

    const oldSnapshot = {
      brandName: subBrand.brandName,
      partnerContact: subBrand.partnerContact,
      gstin: subBrand.gstin,
      primarySku: subBrand.primarySku,
      monthlyQuotaCases: subBrand.monthlyQuotaCases,
      ratePerCase: subBrand.ratePerCase,
      status: subBrand.status,
    };

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.status === 'string') {
      if (body.status !== 'active' && body.status !== 'paused') {
        return res.status(400).json({ ok: false, error: 'Invalid status.' });
      }
      subBrand.status = body.status;
    }
    if (typeof body.brandName === 'string') subBrand.brandName = body.brandName.trim();
    if (typeof body.partnerContact === 'string') subBrand.partnerContact = body.partnerContact.trim();
    if (typeof body.gstin === 'string') subBrand.gstin = body.gstin.trim().toUpperCase();
    if (typeof body.primarySku === 'string') subBrand.primarySku = body.primarySku.trim();
    if (body.monthlyQuotaCases !== undefined) subBrand.monthlyQuotaCases = Number(body.monthlyQuotaCases);
    if (body.ratePerCase !== undefined) subBrand.ratePerCase = Number(body.ratePerCase);

    await subBrand.save();

    await recordAuditLog({
      companyId: req.auth!.companyId,
      subBrandId: subBrand._id,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'sub_brand.updated',
      resourceType: 'SubBrand',
      resourceId: String(subBrand._id),
      summary: `Updated sub-brand "${subBrand.brandName}"`,
      oldValues: oldSnapshot,
      newValues: {
        brandName: subBrand.brandName,
        partnerContact: subBrand.partnerContact,
        gstin: subBrand.gstin,
        primarySku: subBrand.primarySku,
        monthlyQuotaCases: subBrand.monthlyQuotaCases,
        ratePerCase: subBrand.ratePerCase,
        status: subBrand.status,
      },
      ipAddress: extractClientIp(req),
    });

    return res.status(200).json({ ok: true, item: subBrand.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update sub-brand.',
    });
  }
});

export default router;
