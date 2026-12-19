import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { GstInvoice, Payment, ProductionRecord, SubBrand } from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';
import { createPaymentReceivedNotification } from '../utils/notifications.ts';

const router = Router();

class PaymentHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function roundCurrency(val: number): number {
  return Math.round(val * 100) / 100;
}

const VALID_MODES = new Set(['upi', 'neft', 'rtgs', 'cheque', 'cash', 'razorpay', 'card']);
const VALID_STATUSES = new Set(['pending', 'cleared', 'failed', 'refunded']);

async function syncTargetBalances(
  session: mongoose.ClientSession,
  companyId: string,
  targets: {
    productionRecordId?: mongoose.Types.ObjectId | string | null;
    invoiceId?: mongoose.Types.ObjectId | string | null;
  }
) {
  let updatedProduction: ReturnType<InstanceType<typeof ProductionRecord>['toJSON']> | null = null;
  let updatedInvoice: ReturnType<InstanceType<typeof GstInvoice>['toJSON']> | null = null;
  let oldProductionSnapshot: { paidAmount: number; balanceAmount: number; subBrandName: string } | null = null;

  if (targets.productionRecordId) {
    const prod = await ProductionRecord.findOne({
      _id: targets.productionRecordId,
      companyId,
    }).session(session);
    if (!prod) {
      throw new PaymentHttpError(404, 'Referenced production record does not exist in your company.');
    }

    oldProductionSnapshot = {
      paidAmount: Number(prod.paidAmount || 0),
      balanceAmount: Number(prod.balanceAmount ?? Math.max(0, prod.totalAmount - prod.paidAmount)),
      subBrandName: prod.subBrandName || '',
    };

    const clearedPayments = await Payment.find({
      companyId,
      productionRecordId: prod._id,
      status: 'cleared',
    }).session(session);

    const sumPaid = roundCurrency(clearedPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0));
    if (sumPaid > prod.totalAmount) {
      throw new PaymentHttpError(
        400,
        `Overpayment rejected: total paid (₹${sumPaid}) exceeds production total (₹${prod.totalAmount}). Remaining balance is ₹${roundCurrency(prod.totalAmount - prod.paidAmount)}.`
      );
    }

    prod.paidAmount = sumPaid;
    prod.balanceAmount = roundCurrency(prod.totalAmount - sumPaid);
    await prod.save({ session });
    updatedProduction = prod.toJSON();
  }

  if (targets.invoiceId) {
    const inv = await GstInvoice.findOne({
      _id: targets.invoiceId,
      companyId,
    }).session(session);
    if (!inv) {
      throw new PaymentHttpError(404, 'Referenced GST invoice does not exist in your company.');
    }

    const clearedInvPayments = await Payment.find({
      companyId,
      invoiceId: inv._id,
      status: 'cleared',
    }).session(session);

    const sumInvPaid = roundCurrency(clearedInvPayments.reduce((acc, p) => acc + Number(p.amount || 0), 0));
    if (sumInvPaid > inv.totalAmount) {
      throw new PaymentHttpError(
        400,
        `Overpayment rejected: total paid (₹${sumInvPaid}) exceeds invoice total (₹${inv.totalAmount}).`
      );
    }

    if (inv.status !== 'cancelled') {
      if (sumInvPaid >= inv.totalAmount && inv.totalAmount > 0) {
        inv.status = 'paid';
      } else if (inv.status === 'paid' && sumInvPaid < inv.totalAmount) {
        inv.status = 'issued';
      }
      await inv.save({ session });
    }
    updatedInvoice = inv.toJSON();
  }

  return { updatedProduction, updatedInvoice, oldProductionSnapshot };
}

// GET /api/payments — Admin sees company payments; sub_brand_owner sees own sub-brand payments only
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

    const items = await Payment.find(filter).sort({ paidAt: -1, createdAt: -1 });
    return res.status(200).json({ ok: true, items: items.map((doc) => doc.toJSON()) });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load payments.',
    });
  }
});

// GET /api/payments/:id — Enforce companyId and subBrandId ownership
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid payment ID.' });
    }

    await connectToMongo();
    const payment = await Payment.findById(id);
    if (!payment) {
      return res.status(404).json({ ok: false, error: 'Payment not found.' });
    }
    if (String(payment.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: payment belongs to another company.' });
    }
    if (req.auth!.role === 'sub_brand_owner' && String(payment.subBrandId || '') !== req.auth!.subBrandId) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: sub-brand owner cannot read another sub-brand payment.',
      });
    }

    return res.status(200).json({ ok: true, item: payment.toJSON() });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch payment.',
    });
  }
});

// POST /api/payments — Admin only; transactional update of paidAmount & balanceAmount
router.post('/', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const body = (req.body || {}) as Record<string, unknown>;
    const companyId = req.auth!.companyId;
    const recordedBy = req.auth!.userId;

    const amount = roundCurrency(Number(body.amount));
    const mode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
    const referenceNumber = typeof body.referenceNumber === 'string' ? body.referenceNumber.trim() : '';
    const status = typeof body.status === 'string' ? body.status.trim() : 'cleared';
    const rawSubBrandId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';
    const rawProdId = typeof body.productionRecordId === 'string' ? body.productionRecordId.trim() : '';
    const rawInvoiceId = typeof body.invoiceId === 'string' ? body.invoiceId.trim() : '';
    const razorpayOrderId =
      typeof body.razorpayOrderId === 'string' && body.razorpayOrderId.trim()
        ? body.razorpayOrderId.trim()
        : undefined;
    const razorpayPaymentId =
      typeof body.razorpayPaymentId === 'string' && body.razorpayPaymentId.trim()
        ? body.razorpayPaymentId.trim()
        : undefined;
    const paidAt = body.paidAt ? new Date(String(body.paidAt)) : new Date();

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ ok: false, error: 'Payment amount must be greater than zero.' });
    }
    if (!VALID_MODES.has(mode)) {
      return res.status(400).json({ ok: false, error: 'Invalid payment mode.' });
    }
    if (referenceNumber.length < 2) {
      return res.status(400).json({ ok: false, error: 'Reference number must be at least 2 characters.' });
    }
    if (!VALID_STATUSES.has(status)) {
      return res.status(400).json({ ok: false, error: 'Invalid payment status.' });
    }
    if (!rawProdId && !rawInvoiceId) {
      return res.status(400).json({
        ok: false,
        error: 'A productionRecordId or invoiceId is required to record a payment.',
      });
    }
    if (rawSubBrandId && !mongoose.Types.ObjectId.isValid(rawSubBrandId)) {
      return res.status(400).json({ ok: false, error: 'Invalid subBrandId.' });
    }
    if (rawProdId && !mongoose.Types.ObjectId.isValid(rawProdId)) {
      return res.status(400).json({ ok: false, error: 'Invalid productionRecordId.' });
    }
    if (rawInvoiceId && !mongoose.Types.ObjectId.isValid(rawInvoiceId)) {
      return res.status(400).json({ ok: false, error: 'Invalid invoiceId.' });
    }
    if (Number.isNaN(paidAt.getTime())) {
      return res.status(400).json({ ok: false, error: 'Invalid paidAt date.' });
    }

    let createdPayment: ReturnType<InstanceType<typeof Payment>['toJSON']> | null = null;
    let synced: Awaited<ReturnType<typeof syncTargetBalances>> | null = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        let resolvedSubBrandId: mongoose.Types.ObjectId | null = null;

        if (rawSubBrandId) {
          const sb = await SubBrand.findOne({ _id: rawSubBrandId, companyId }).session(session);
          if (!sb) {
            throw new PaymentHttpError(404, 'Referenced sub-brand does not exist in your company.');
          }
          resolvedSubBrandId = sb._id;
        }

        if (rawProdId) {
          const prod = await ProductionRecord.findOne({ _id: rawProdId, companyId }).session(session);
          if (!prod) {
            throw new PaymentHttpError(404, 'Referenced production record does not exist in your company.');
          }
          if (resolvedSubBrandId && String(prod.subBrandId) !== String(resolvedSubBrandId)) {
            throw new PaymentHttpError(400, 'Production record does not belong to the selected sub-brand.');
          }
          resolvedSubBrandId = prod.subBrandId;
        }

        if (rawInvoiceId) {
          const inv = await GstInvoice.findOne({ _id: rawInvoiceId, companyId }).session(session);
          if (!inv) {
            throw new PaymentHttpError(404, 'Referenced invoice does not exist in your company.');
          }
          if (resolvedSubBrandId && String(inv.subBrandId) !== String(resolvedSubBrandId)) {
            throw new PaymentHttpError(400, 'Invoice does not belong to the selected sub-brand.');
          }
          resolvedSubBrandId = inv.subBrandId;
        }

        if (razorpayPaymentId) {
          const duplicate = await Payment.findOne({ razorpayPaymentId }).session(session);
          if (duplicate) {
            throw new PaymentHttpError(409, 'Duplicate Razorpay payment ID rejected.');
          }
        }
        if (razorpayOrderId) {
          const duplicateOrder = await Payment.findOne({ razorpayOrderId }).session(session);
          if (duplicateOrder) {
            throw new PaymentHttpError(409, 'Duplicate Razorpay order ID rejected.');
          }
        }

        const [paymentDoc] = await Payment.create(
          [
            {
              companyId,
              subBrandId: resolvedSubBrandId,
              productionRecordId: rawProdId || null,
              invoiceId: rawInvoiceId || null,
              recordedBy,
              amount,
              mode,
              referenceNumber,
              razorpayOrderId,
              razorpayPaymentId,
              status,
              paidAt,
            },
          ],
          { session }
        );

        synced = await syncTargetBalances(session, companyId, {
          productionRecordId: rawProdId || null,
          invoiceId: rawInvoiceId || null,
        });

        await recordAuditLog(
          {
            companyId,
            subBrandId: resolvedSubBrandId,
            actorId: recordedBy,
            actorRole: req.auth!.role,
            action: 'payment.recorded',
            resourceType: 'Payment',
            resourceId: String(paymentDoc._id),
            summary: `Recorded ${status} payment of ₹${amount} via ${mode.toUpperCase()} (${referenceNumber})${
              synced.oldProductionSnapshot && synced.updatedProduction
                ? ` · balance ₹${synced.oldProductionSnapshot.balanceAmount} → ₹${synced.updatedProduction.balanceAmount}`
                : ''
            }`,
            oldValues: synced.oldProductionSnapshot
              ? {
                  paidAmount: synced.oldProductionSnapshot.paidAmount,
                  balanceAmount: synced.oldProductionSnapshot.balanceAmount,
                }
              : null,
            newValues: {
              amount,
              mode,
              referenceNumber,
              status,
              ...(synced.updatedProduction
                ? {
                    paidAmount: synced.updatedProduction.paidAmount,
                    balanceAmount: synced.updatedProduction.balanceAmount,
                  }
                : {}),
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        if (status === 'cleared') {
          await createPaymentReceivedNotification(
            {
              companyId,
              subBrandId: resolvedSubBrandId,
              paymentId: paymentDoc._id,
              amount,
              mode,
              referenceNumber,
              subBrandName: synced.oldProductionSnapshot?.subBrandName,
              balanceAmount:
                synced.updatedProduction && typeof synced.updatedProduction.balanceAmount === 'number'
                  ? synced.updatedProduction.balanceAmount
                  : undefined,
            },
            session
          );
        }

        createdPayment = paymentDoc.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(201).json({
      ok: true,
      item: createdPayment,
      productionRecord: synced!.updatedProduction,
      invoice: synced!.updatedInvoice,
    });
  } catch (err) {
    if (err instanceof PaymentHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to record payment.',
    });
  }
});

// PATCH /api/payments/:id — Admin only; edits amount/status/mode inside transaction
router.patch('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid payment ID.' });
    }

    await connectToMongo();
    const body = (req.body || {}) as Record<string, unknown>;
    const companyId = req.auth!.companyId;

    let updatedPayment: ReturnType<InstanceType<typeof Payment>['toJSON']> | null = null;
    let synced: Awaited<ReturnType<typeof syncTargetBalances>> | null = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const payment = await Payment.findById(id).session(session);
        if (!payment) {
          throw new PaymentHttpError(404, 'Payment not found.');
        }
        if (String(payment.companyId) !== companyId) {
          throw new PaymentHttpError(403, 'Forbidden: payment belongs to another company.');
        }

        if (body.status === 'refunded' && payment.status === 'refunded') {
          throw new PaymentHttpError(409, 'Payment is already reversed/refunded.');
        }

        const oldPaySnapshot = {
          amount: payment.amount,
          mode: payment.mode,
          referenceNumber: payment.referenceNumber,
          status: payment.status,
        };

        if (body.amount !== undefined) {
          const nextAmount = roundCurrency(Number(body.amount));
          if (!Number.isFinite(nextAmount) || nextAmount <= 0) {
            throw new PaymentHttpError(400, 'Payment amount must be greater than zero.');
          }
          payment.amount = nextAmount;
        }
        if (typeof body.mode === 'string') {
          const m = body.mode.trim().toLowerCase();
          if (!VALID_MODES.has(m)) {
            throw new PaymentHttpError(400, 'Invalid payment mode.');
          }
          payment.mode = m as typeof payment.mode;
        }
        if (typeof body.referenceNumber === 'string') {
          const ref = body.referenceNumber.trim();
          if (ref.length < 2) {
            throw new PaymentHttpError(400, 'Reference number must be at least 2 characters.');
          }
          payment.referenceNumber = ref;
        }
        if (typeof body.status === 'string') {
          const st = body.status.trim();
          if (!VALID_STATUSES.has(st)) {
            throw new PaymentHttpError(400, 'Invalid payment status.');
          }
          payment.status = st as typeof payment.status;
        }

        await payment.save({ session });

        synced = await syncTargetBalances(session, companyId, {
          productionRecordId: payment.productionRecordId,
          invoiceId: payment.invoiceId,
        });

        await recordAuditLog(
          {
            companyId,
            subBrandId: payment.subBrandId || null,
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: 'payment.updated',
            resourceType: 'Payment',
            resourceId: String(payment._id),
            summary: `Updated payment ${payment.referenceNumber} (₹${oldPaySnapshot.amount} → ₹${payment.amount}, ${oldPaySnapshot.status} → ${payment.status})`,
            oldValues: {
              ...oldPaySnapshot,
              ...(synced.oldProductionSnapshot
                ? {
                    paidAmount: synced.oldProductionSnapshot.paidAmount,
                    balanceAmount: synced.oldProductionSnapshot.balanceAmount,
                  }
                : {}),
            },
            newValues: {
              amount: payment.amount,
              mode: payment.mode,
              referenceNumber: payment.referenceNumber,
              status: payment.status,
              ...(synced.updatedProduction
                ? {
                    paidAmount: synced.updatedProduction.paidAmount,
                    balanceAmount: synced.updatedProduction.balanceAmount,
                  }
                : {}),
            },
            ipAddress: extractClientIp(req),
          },
          session
        );

        if (oldPaySnapshot.status !== 'cleared' && payment.status === 'cleared') {
          await createPaymentReceivedNotification(
            {
              companyId,
              subBrandId: payment.subBrandId || null,
              paymentId: payment._id,
              amount: payment.amount,
              mode: payment.mode,
              referenceNumber: payment.referenceNumber,
              subBrandName: synced.oldProductionSnapshot?.subBrandName,
              balanceAmount:
                synced.updatedProduction && typeof synced.updatedProduction.balanceAmount === 'number'
                  ? synced.updatedProduction.balanceAmount
                  : undefined,
            },
            session
          );
        }

        updatedPayment = payment.toJSON();
      });
    } finally {
      await session.endSession();
    }

    return res.status(200).json({
      ok: true,
      item: updatedPayment,
      productionRecord: synced!.updatedProduction,
      invoice: synced!.updatedInvoice,
    });
  } catch (err) {
    if (err instanceof PaymentHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update payment.',
    });
  }
});

// POST /api/payments/:id/reverse — Admin only; atomically marks payment refunded & restores balance
router.post(
  '/:id/reverse',
  requireCsrf,
  requireAuth,
  requireRole(['admin']),
  async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ ok: false, error: 'Invalid payment ID.' });
      }

      await connectToMongo();
      const companyId = req.auth!.companyId;

      let updatedPayment: ReturnType<InstanceType<typeof Payment>['toJSON']> | null = null;
      let synced: Awaited<ReturnType<typeof syncTargetBalances>> | null = null;

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const payment = await Payment.findById(id).session(session);
          if (!payment) {
            throw new PaymentHttpError(404, 'Payment not found.');
          }
          if (String(payment.companyId) !== companyId) {
            throw new PaymentHttpError(403, 'Forbidden: payment belongs to another company.');
          }
          if (payment.status === 'refunded') {
            throw new PaymentHttpError(409, 'Payment is already reversed.');
          }

          const prevStatus = payment.status;
          payment.status = 'refunded';
          await payment.save({ session });

          synced = await syncTargetBalances(session, companyId, {
            productionRecordId: payment.productionRecordId,
            invoiceId: payment.invoiceId,
          });

          await recordAuditLog(
            {
              companyId,
              subBrandId: payment.subBrandId || null,
              actorId: req.auth!.userId,
              actorRole: req.auth!.role,
              action: 'payment.reversed',
              resourceType: 'Payment',
              resourceId: String(payment._id),
              summary: `Reversed payment ${payment.referenceNumber} (₹${payment.amount})${
                synced.oldProductionSnapshot && synced.updatedProduction
                  ? ` · balance ₹${synced.oldProductionSnapshot.balanceAmount} → ₹${synced.updatedProduction.balanceAmount}`
                  : ''
              }`,
              oldValues: {
                status: prevStatus,
                amount: payment.amount,
                ...(synced.oldProductionSnapshot
                  ? {
                      paidAmount: synced.oldProductionSnapshot.paidAmount,
                      balanceAmount: synced.oldProductionSnapshot.balanceAmount,
                    }
                  : {}),
              },
              newValues: {
                status: 'refunded',
                ...(synced.updatedProduction
                  ? {
                      paidAmount: synced.updatedProduction.paidAmount,
                      balanceAmount: synced.updatedProduction.balanceAmount,
                    }
                  : {}),
              },
              ipAddress: extractClientIp(req),
            },
            session
          );

          updatedPayment = payment.toJSON();
        });
      } finally {
        await session.endSession();
      }

      return res.status(200).json({
        ok: true,
        item: updatedPayment,
        productionRecord: synced!.updatedProduction,
        invoice: synced!.updatedInvoice,
      });
    } catch (err) {
      if (err instanceof PaymentHttpError) {
        return res.status(err.status).json({ ok: false, error: err.message });
      }
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reverse payment.',
      });
    }
  }
);

// DELETE /api/payments/:id — Admin only; removes payment & recomputes balance in transaction
router.delete('/:id', requireCsrf, requireAuth, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid payment ID.' });
    }

    await connectToMongo();
    const companyId = req.auth!.companyId;
    let synced: Awaited<ReturnType<typeof syncTargetBalances>> | null = null;

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const payment = await Payment.findById(id).session(session);
        if (!payment) {
          throw new PaymentHttpError(404, 'Payment not found.');
        }
        if (String(payment.companyId) !== companyId) {
          throw new PaymentHttpError(403, 'Forbidden: payment belongs to another company.');
        }

        const targets = {
          productionRecordId: payment.productionRecordId,
          invoiceId: payment.invoiceId,
        };

        await Payment.deleteOne({ _id: payment._id }).session(session);
        synced = await syncTargetBalances(session, companyId, targets);

        await recordAuditLog(
          {
            companyId,
            subBrandId: payment.subBrandId || null,
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: 'payment.deleted',
            resourceType: 'Payment',
            resourceId: String(payment._id),
            summary: `Deleted payment ${payment.referenceNumber} (₹${payment.amount})`,
            oldValues: {
              amount: payment.amount,
              status: payment.status,
              mode: payment.mode,
              ...(synced.oldProductionSnapshot
                ? {
                    paidAmount: synced.oldProductionSnapshot.paidAmount,
                    balanceAmount: synced.oldProductionSnapshot.balanceAmount,
                  }
                : {}),
            },
            newValues: synced.updatedProduction
              ? {
                  paidAmount: synced.updatedProduction.paidAmount,
                  balanceAmount: synced.updatedProduction.balanceAmount,
                }
              : null,
            ipAddress: extractClientIp(req),
          },
          session
        );
      });
    } finally {
      await session.endSession();
    }

    return res.status(200).json({
      ok: true,
      productionRecord: synced!.updatedProduction,
      invoice: synced!.updatedInvoice,
    });
  } catch (err) {
    if (err instanceof PaymentHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete payment.',
    });
  }
});

export default router;
