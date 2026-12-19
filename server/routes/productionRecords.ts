import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { Payment, ProductionRecord, SubBrand } from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';

const router = Router();

class RouteHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

// GET /api/production-records — Admin sees company records; sub_brand_owner sees own sub-brand only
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

    const items = await ProductionRecord.find(filter).sort({ createdAt: -1 });
    return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load production records.',
    });
  }
});

// GET /api/production-records/:id — Enforce companyId and subBrandId ownership
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid production record ID.' });
    }

    await connectToMongo();
    const record = await ProductionRecord.findById(id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'Production record not found.' });
    }

    if (String(record.companyId) !== req.auth!.companyId) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: production record belongs to another company.',
      });
    }

    if (req.auth!.role === 'sub_brand_owner' && String(record.subBrandId) !== req.auth!.subBrandId) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: sub-brand owner cannot read another sub-brand record.',
      });
    }

    return res.status(200).json({ ok: true, item: record.toJSON() });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch production record.',
    });
  }
});

// POST /api/production-records — Admin only; server calculates totalAmount and balanceAmount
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

    const batchCode =
      typeof body.batchCode === 'string'
        ? body.batchCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
        : '';
    const productType = typeof body.productType === 'string' ? body.productType : '1L';
    const unit = typeof body.unit === 'string' ? body.unit : 'cases';
    const quantity = Number(body.quantity ?? body.casesProduced);
    const unitPrice = Number(body.unitPrice ?? 0);
    const paidAmount = Number(body.paidAmount ?? 0);
    const tdsPpm = Number(body.tdsPpm ?? 65);
    const phLevel = Number(body.phLevel ?? 7.2);
    const sku =
      typeof body.sku === 'string' && body.sku.trim().length >= 2
        ? body.sku.trim()
        : subBrand.primarySku;
    const productionTime = typeof body.productionTime === 'string' ? body.productionTime.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const productionDate = body.productionDate ? new Date(String(body.productionDate)) : new Date();

    if (batchCode.length < 3) {
      return res.status(400).json({ ok: false, error: 'Batch code must be at least 3 characters.' });
    }
    if (!Number.isFinite(quantity) || quantity < 0) {
      return res.status(400).json({ ok: false, error: 'quantity must be a non-negative number.' });
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return res.status(400).json({ ok: false, error: 'unitPrice must be a non-negative number.' });
    }
    if (!Number.isFinite(paidAmount) || paidAmount < 0) {
      return res.status(400).json({ ok: false, error: 'paidAmount must be a non-negative number.' });
    }
    if (Number.isNaN(productionDate.getTime())) {
      return res.status(400).json({ ok: false, error: 'Invalid productionDate.' });
    }

    const totalAmount = roundCurrency(quantity * unitPrice);
    if (paidAmount > totalAmount) {
      return res.status(400).json({
        ok: false,
        error: `paidAmount (₹${paidAmount}) cannot exceed totalAmount (₹${totalAmount}).`,
      });
    }

    let createdRecord: InstanceType<typeof ProductionRecord> | null = null;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [record] = await ProductionRecord.create(
          [
            {
              companyId,
              ownerId,
              subBrandId: subBrand._id,
              subBrandName: subBrand.brandName,
              batchCode,
              productType,
              sku,
              quantity,
              unit,
              unitPrice,
              paidAmount,
              productionDate,
              productionTime,
              notes,
              tdsPpm,
              phLevel,
              status: 'qc_pending',
            },
          ],
          { session }
        );

        // Keep Payment ledger 100% synchronized when initial paidAmount > 0
        if (paidAmount > 0) {
          const mode = typeof body.paymentMode === 'string' ? body.paymentMode : 'cash';
          await Payment.create(
            [
              {
                companyId,
                subBrandId: subBrand._id,
                productionRecordId: record._id,
                recordedBy: ownerId,
                amount: paidAmount,
                mode,
                referenceNumber: `INIT-${batchCode}`,
                status: 'cleared',
                paidAt: new Date(),
              },
            ],
            { session }
          );
        }

        await recordAuditLog(
          {
            companyId,
            subBrandId: record.subBrandId,
            actorId: ownerId,
            actorRole: req.auth!.role,
            action: 'production.created',
            resourceType: 'ProductionRecord',
            resourceId: String(record._id),
            summary: `Logged batch ${record.batchCode} (${record.quantity} ${record.unit}, total ₹${record.totalAmount})`,
            oldValues: null,
            newValues: {
              batchCode: record.batchCode,
              quantity: record.quantity,
              unit: record.unit,
              unitPrice: record.unitPrice,
              totalAmount: record.totalAmount,
              paidAmount: record.paidAmount,
              balanceAmount: record.balanceAmount,
              status: record.status,
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        createdRecord = record;
      });
    } finally {
      await session.endSession();
    }

    return res.status(201).json({ ok: true, item: createdRecord!.toJSON() });
  } catch (err) {
    if (err instanceof RouteHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create production record.',
    });
  }
});

// PATCH /api/production-records/:id — Admin only; server recomputes totalAmount & balanceAmount
router.patch('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid production record ID.' });
    }

    await connectToMongo();
    const record = await ProductionRecord.findById(id);
    if (!record) {
      return res.status(404).json({ ok: false, error: 'Production record not found.' });
    }
    if (String(record.companyId) !== req.auth!.companyId) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: production record belongs to another company.',
      });
    }

    const oldSnapshot = {
      status: record.status,
      quantity: record.quantity,
      unit: record.unit,
      unitPrice: record.unitPrice,
      totalAmount: record.totalAmount,
      paidAmount: record.paidAmount,
      balanceAmount: record.balanceAmount,
      tdsPpm: record.tdsPpm,
      phLevel: record.phLevel,
    };

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.status === 'string') {
      if (body.status !== 'qc_pending' && body.status !== 'approved' && body.status !== 'dispatched') {
        return res.status(400).json({ ok: false, error: 'Invalid batch status.' });
      }
      record.status = body.status;
    }

    if (body.quantity !== undefined || body.casesProduced !== undefined) {
      record.quantity = Number(body.quantity ?? body.casesProduced);
    }
    if (body.unitPrice !== undefined) {
      record.unitPrice = Number(body.unitPrice);
    }
    if (typeof body.productType === 'string') {
      record.productType = body.productType as typeof record.productType;
    }
    if (typeof body.unit === 'string') {
      record.unit = body.unit as typeof record.unit;
    }
    if (typeof body.sku === 'string') record.sku = body.sku.trim();
    if (typeof body.notes === 'string') record.notes = body.notes.trim();
    if (typeof body.productionTime === 'string') record.productionTime = body.productionTime.trim();
    if (body.productionDate !== undefined) {
      const dt = new Date(String(body.productionDate));
      if (Number.isNaN(dt.getTime())) {
        return res.status(400).json({ ok: false, error: 'Invalid productionDate.' });
      }
      record.productionDate = dt;
    }
    if (body.tdsPpm !== undefined) record.tdsPpm = Number(body.tdsPpm);
    if (body.phLevel !== undefined) record.phLevel = Number(body.phLevel);

    // Ensure direct PATCH cannot desync paidAmount from the cleared Payment ledger
    const clearedPayments = await Payment.find({
      companyId: req.auth!.companyId,
      productionRecordId: record._id,
      status: 'cleared',
    }).lean();
    const sumPaid = roundCurrency(clearedPayments.reduce((acc, p) => acc + p.amount, 0));
    record.paidAmount = sumPaid;

    await record.save();

    await recordAuditLog({
      companyId: req.auth!.companyId,
      subBrandId: record.subBrandId,
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'production.updated',
      resourceType: 'ProductionRecord',
      resourceId: String(record._id),
      summary: `Updated batch ${record.batchCode} (${oldSnapshot.status} → ${record.status})`,
      oldValues: oldSnapshot,
      newValues: {
        status: record.status,
        quantity: record.quantity,
        unit: record.unit,
        unitPrice: record.unitPrice,
        totalAmount: record.totalAmount,
        paidAmount: record.paidAmount,
        balanceAmount: record.balanceAmount,
        tdsPpm: record.tdsPpm,
        phLevel: record.phLevel,
      },
      ipAddress: extractClientIp(req),
    });

    return res.status(200).json({ ok: true, item: record.toJSON() });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update production record.',
    });
  }
});

// DELETE /api/production-records/:id — Admin only within own company
router.delete('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid production record ID.' });
    }

    await connectToMongo();
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const record = await ProductionRecord.findById(id).session(session);
        if (!record) {
          throw new RouteHttpError(404, 'Production record not found.');
        }
        if (String(record.companyId) !== req.auth!.companyId) {
          throw new RouteHttpError(403, 'Forbidden: production record belongs to another company.');
        }

        const clearedPayment = await Payment.findOne({
          companyId: req.auth!.companyId,
          productionRecordId: record._id,
          status: 'cleared',
        }).session(session);
        if (clearedPayment) {
          throw new RouteHttpError(
            409,
            'Cannot delete a production record with cleared payments. Reverse or delete its payments first.'
          );
        }

        await Payment.deleteMany({
          companyId: req.auth!.companyId,
          productionRecordId: record._id,
        }).session(session);
        await ProductionRecord.deleteOne({ _id: record._id }).session(session);

        await recordAuditLog(
          {
            companyId: req.auth!.companyId,
            subBrandId: record.subBrandId,
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: 'production.deleted',
            resourceType: 'ProductionRecord',
            resourceId: String(record._id),
            summary: `Deleted production batch ${record.batchCode}`,
            oldValues: {
              batchCode: record.batchCode,
              quantity: record.quantity,
              totalAmount: record.totalAmount,
              balanceAmount: record.balanceAmount,
              status: record.status,
            },
            newValues: null,
            ipAddress: extractClientIp(req),
          },
          session
        );
      });
    } finally {
      await session.endSession();
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    if (err instanceof RouteHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete production record.',
    });
  }
});

export default router;
