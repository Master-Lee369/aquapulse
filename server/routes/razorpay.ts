import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { Company, Payment, ProductionRecord, User } from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';
import { createPaymentReceivedNotification } from '../utils/notifications.ts';
import {
  PaymentHttpError,
  roundCurrency,
  syncTargetBalances,
} from '../utils/paymentSync.ts';

const router = Router();

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

interface RazorpayEnvConfig {
  configured: boolean;
  keyId: string;
  keySecret: string;
  testMode: boolean;
}

function getRazorpayConfig(): RazorpayEnvConfig {
  const keyId = typeof process.env.RAZORPAY_KEY_ID === 'string' ? process.env.RAZORPAY_KEY_ID.trim() : '';
  const keySecret =
    typeof process.env.RAZORPAY_KEY_SECRET === 'string' ? process.env.RAZORPAY_KEY_SECRET.trim() : '';
  const configured = Boolean(keyId && keySecret);
  return {
    configured,
    keyId,
    keySecret,
    testMode: configured && keyId.startsWith('rzp_test_'),
  };
}

function getWebhookSecret(): string {
  return typeof process.env.RAZORPAY_WEBHOOK_SECRET === 'string'
    ? process.env.RAZORPAY_WEBHOOK_SECRET.trim()
    : '';
}

function verifyHmacSha256Hex(payload: string | Buffer, secret: string, providedHex: string): boolean {
  if (!secret || !providedHex) return false;
  const cleanProvided = providedHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(cleanProvided)) {
    return false;
  }
  const expectedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(cleanProvided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: number }).code === 11000
  );
}

// GET /api/payments/razorpay/config — Publicly reveals non-secret keyId & testMode only
router.get('/config', requireAuth, (_req: Request, res: Response) => {
  const cfg = getRazorpayConfig();
  if (!cfg.configured) {
    return res.status(200).json({
      ok: true,
      configured: false,
      testMode: false,
      message: 'Online payment is not configured',
    });
  }
  return res.status(200).json({
    ok: true,
    configured: true,
    keyId: cfg.keyId,
    testMode: cfg.testMode,
  });
});

// POST /api/payments/razorpay/order — Sub-brand owners only; creates pending Payment + Razorpay Order
router.post(
  '/order',
  requireCsrf,
  requireAuth,
  requireRole(['sub_brand_owner']),
  async (req: Request, res: Response) => {
    const cfg = getRazorpayConfig();
    if (!cfg.configured) {
      return res.status(503).json({
        ok: false,
        configured: false,
        error: 'Online payment is not configured',
      });
    }

    try {
      await connectToMongo();
      const companyId = req.auth!.companyId;
      const ownerSubBrandId = req.auth!.subBrandId;
      const ownerUserId = req.auth!.userId;

      if (!ownerSubBrandId || !mongoose.Types.ObjectId.isValid(ownerSubBrandId)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: sub-brand owner account has no assigned sub-brand.',
        });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rawRecordId =
        typeof body.productionRecordId === 'string' ? body.productionRecordId.trim() : '';

      if (!rawRecordId || !mongoose.Types.ObjectId.isValid(rawRecordId)) {
        return res.status(400).json({ ok: false, error: 'Valid productionRecordId is required.' });
      }

      const hasExplicitAmount =
        body.amount !== undefined && body.amount !== null && body.amount !== '';
      const requestedRaw = hasExplicitAmount ? roundCurrency(Number(body.amount)) : null;
      if (hasExplicitAmount && (!Number.isFinite(requestedRaw) || requestedRaw! < 1)) {
        return res.status(400).json({ ok: false, error: 'Payment amount must be at least ₹1.' });
      }

      let reservedPaymentId = '';
      let validatedAmount = 0;
      let batchCode = '';
      let subBrandName = '';

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const prod = await ProductionRecord.findById(rawRecordId).session(session);
          if (!prod) {
            throw new PaymentHttpError(404, 'Production record not found.');
          }
          if (String(prod.companyId) !== companyId) {
            throw new PaymentHttpError(403, 'Forbidden: record belongs to another company.');
          }
          if (String(prod.subBrandId) !== ownerSubBrandId) {
            throw new PaymentHttpError(
              403,
              'Forbidden: you can only pay for production records belonging to your own sub-brand.'
            );
          }

          // Serialize concurrent Pay Now order requests on the same production record inside transaction
          prod.updatedAt = new Date();
          await prod.save({ session });

          const activePayments = await Payment.find({
            companyId,
            productionRecordId: prod._id,
            status: { $in: ['cleared', 'pending'] },
          }).session(session);

          const clearedSum = roundCurrency(
            activePayments
              .filter((p) => p.status === 'cleared')
              .reduce((acc, p) => acc + Number(p.amount || 0), 0)
          );
          const pendingSum = roundCurrency(
            activePayments
              .filter((p) => p.status === 'pending')
              .reduce((acc, p) => acc + Number(p.amount || 0), 0)
          );

          const dbBalance = roundCurrency(Number(prod.totalAmount || 0) - clearedSum);
          if (dbBalance <= 0) {
            throw new PaymentHttpError(400, 'This production record already has zero remaining balance.');
          }

          const availableBalance = roundCurrency(dbBalance - pendingSum);
          if (availableBalance < 1) {
            throw new PaymentHttpError(
              400,
              `An open online payment of ₹${pendingSum} is already pending verification for this record.`
            );
          }

          const targetAmount = requestedRaw === null ? availableBalance : requestedRaw;
          if (targetAmount > dbBalance) {
            throw new PaymentHttpError(
              400,
              `Overpayment rejected: requested ₹${targetAmount} exceeds remaining balance ₹${dbBalance}.`
            );
          }
          if (targetAmount > availableBalance) {
            throw new PaymentHttpError(
              400,
              `Overpayment rejected: ₹${pendingSum} is already pending in an open checkout order. Remaining payable amount is ₹${availableBalance}.`
            );
          }

          const tempRef = `RZP-INIT-${new mongoose.Types.ObjectId().toString()}`;
          const [pendingDoc] = await Payment.create(
            [
              {
                companyId,
                subBrandId: prod.subBrandId,
                productionRecordId: prod._id,
                recordedBy: ownerUserId,
                amount: targetAmount,
                mode: 'razorpay',
                referenceNumber: tempRef,
                status: 'pending',
                paidAt: new Date(),
              },
            ],
            { session }
          );

          reservedPaymentId = String(pendingDoc._id);
          validatedAmount = targetAmount;
          batchCode = prod.batchCode;
          subBrandName = prod.subBrandName;
        });
      } finally {
        await session.endSession();
      }

      const amountPaise = Math.round(validatedAmount * 100);
      const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString('base64')}`;
      const receipt = `AP_${rawRecordId.slice(-8)}_${Date.now().toString(36)}`.slice(0, 40);

      let orderId = '';
      let currency = 'INR';
      try {
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt,
            notes: {
              companyId,
              subBrandId: ownerSubBrandId,
              productionRecordId: rawRecordId,
              batchCode,
            },
          }),
        });

        const rzpJson = (await rzpRes.json()) as {
          id?: string;
          amount?: number;
          currency?: string;
          error?: { description?: string };
        };

        if (!rzpRes.ok || !rzpJson.id) {
          throw new Error(rzpJson?.error?.description || `Razorpay order creation failed (${rzpRes.status}).`);
        }

        orderId = rzpJson.id;
        currency = rzpJson.currency || 'INR';
      } catch (err) {
        await Payment.updateOne(
          { _id: reservedPaymentId, status: 'pending' },
          { $set: { status: 'failed' } }
        );
        return res.status(502).json({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Unable to create Razorpay order right now.',
        });
      }

      const updatedPayment = await Payment.findOneAndUpdate(
        { _id: reservedPaymentId, companyId },
        { $set: { razorpayOrderId: orderId, referenceNumber: orderId } },
        { new: true }
      );

      await recordAuditLog({
        companyId,
        subBrandId: ownerSubBrandId,
        actorId: ownerUserId,
        actorRole: req.auth!.role,
        action: 'payment.razorpay_order_created',
        resourceType: 'Payment',
        resourceId: reservedPaymentId,
        summary: `Initiated Razorpay order ${orderId} for ₹${validatedAmount} on batch ${batchCode}`,
        oldValues: null,
        newValues: {
          amount: validatedAmount,
          status: 'pending',
          razorpayOrderId: orderId,
          batchCode,
        },
        ipAddress: extractClientIp(req),
      });

      const [company, ownerUser] = await Promise.all([
        Company.findById(companyId).select('name').lean<{ name?: string } | null>(),
        User.findById(ownerUserId)
          .select('displayName email')
          .lean<{ displayName?: string; email?: string } | null>(),
      ]);

      return res.status(201).json({
        ok: true,
        configured: true,
        testMode: cfg.testMode,
        keyId: cfg.keyId,
        orderId,
        amountPaise,
        amountInr: validatedAmount,
        currency,
        companyName: company?.name || 'AquaPulse Plant',
        batchCode,
        subBrandName,
        prefill: {
          name: ownerUser?.displayName || subBrandName,
          email: ownerUser?.email || '',
        },
        item: updatedPayment?.toJSON() || null,
      });
    } catch (err) {
      if (err instanceof PaymentHttpError) {
        return res.status(err.status).json({ ok: false, error: err.message });
      }
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to initiate Razorpay payment.',
      });
    }
  }
);

async function finalizeRazorpayPaymentSuccess(params: {
  orderId: string;
  paymentId: string;
  expectedAmountPaise?: number | null;
  actorId?: string | null;
  actorRole: 'sub_brand_owner' | 'admin';
  companyIdConstraint?: string;
  subBrandIdConstraint?: string;
  ipAddress: string;
  auditAction: string;
}) {
  let resultPayment: ReturnType<InstanceType<typeof Payment>['toJSON']> | null = null;
  let resultProduction: ReturnType<InstanceType<typeof ProductionRecord>['toJSON']> | null = null;
  let idempotent = false;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const byPaymentId = await Payment.findOne({ razorpayPaymentId: params.paymentId }).session(session);
      if (byPaymentId) {
        if (
          params.companyIdConstraint &&
          String(byPaymentId.companyId) !== params.companyIdConstraint
        ) {
          throw new PaymentHttpError(403, 'Forbidden: payment belongs to another company.');
        }
        if (
          params.subBrandIdConstraint &&
          String(byPaymentId.subBrandId || '') !== params.subBrandIdConstraint
        ) {
          throw new PaymentHttpError(
            403,
            'Forbidden: payment belongs to another sub-brand.'
          );
        }
        if (byPaymentId.razorpayOrderId && byPaymentId.razorpayOrderId !== params.orderId) {
          throw new PaymentHttpError(409, 'Payment ID is already linked to a different Razorpay order.');
        }
        if (byPaymentId.status === 'cleared') {
          idempotent = true;
          resultPayment = byPaymentId.toJSON();
          if (byPaymentId.productionRecordId) {
            const existingProd = await ProductionRecord.findById(
              byPaymentId.productionRecordId
            ).session(session);
            resultProduction = existingProd ? existingProd.toJSON() : null;
          }
          return;
        }
      }

      const payment = await Payment.findOne({ razorpayOrderId: params.orderId }).session(session);
      if (!payment) {
        throw new PaymentHttpError(404, 'Razorpay payment order not found.');
      }
      if (params.companyIdConstraint && String(payment.companyId) !== params.companyIdConstraint) {
        throw new PaymentHttpError(403, 'Forbidden: payment belongs to another company.');
      }
      if (
        params.subBrandIdConstraint &&
        String(payment.subBrandId || '') !== params.subBrandIdConstraint
      ) {
        throw new PaymentHttpError(403, 'Forbidden: payment belongs to another sub-brand.');
      }

      if (payment.status === 'refunded') {
        throw new PaymentHttpError(409, 'Refunded payment cannot be re-verified.');
      }

      if (payment.status === 'cleared') {
        if (payment.razorpayPaymentId && payment.razorpayPaymentId !== params.paymentId) {
          throw new PaymentHttpError(409, 'Order was already settled with a different payment ID.');
        }
        idempotent = true;
        resultPayment = payment.toJSON();
        if (payment.productionRecordId) {
          const existingProd = await ProductionRecord.findById(payment.productionRecordId).session(
            session
          );
          resultProduction = existingProd ? existingProd.toJSON() : null;
        }
        return;
      }

      if (
        typeof params.expectedAmountPaise === 'number' &&
        Number.isFinite(params.expectedAmountPaise) &&
        Math.round(Number(payment.amount) * 100) !== Math.round(params.expectedAmountPaise)
      ) {
        throw new PaymentHttpError(400, 'Captured payment amount does not match order amount.');
      }

      const prevStatus = payment.status;
      payment.status = 'cleared';
      payment.razorpayPaymentId = params.paymentId;
      payment.referenceNumber = params.paymentId;
      payment.paidAt = new Date();
      await payment.save({ session });

      const synced = await syncTargetBalances(session, String(payment.companyId), {
        productionRecordId: payment.productionRecordId,
        invoiceId: payment.invoiceId,
      });

      resultProduction = synced.updatedProduction;
      resultPayment = payment.toJSON();

      await createPaymentReceivedNotification(
        {
          companyId: payment.companyId,
          subBrandId: payment.subBrandId || null,
          paymentId: payment._id,
          amount: payment.amount,
          mode: 'razorpay',
          referenceNumber: params.paymentId,
          subBrandName: synced.oldProductionSnapshot?.subBrandName,
          balanceAmount: synced.updatedProduction?.balanceAmount,
        },
        session
      );

      await recordAuditLog(
        {
          companyId: payment.companyId,
          subBrandId: payment.subBrandId || null,
          actorId: params.actorId || payment.recordedBy || null,
          actorRole: params.actorRole,
          action: params.auditAction,
          resourceType: 'Payment',
          resourceId: String(payment._id),
          summary: `Verified Razorpay payment ${params.paymentId} for ₹${payment.amount}${
            synced.oldProductionSnapshot && synced.updatedProduction
              ? ` · balance ₹${synced.oldProductionSnapshot.balanceAmount} → ₹${synced.updatedProduction.balanceAmount}`
              : ''
          }`,
          oldValues: {
            status: prevStatus,
            ...(synced.oldProductionSnapshot
              ? {
                  paidAmount: synced.oldProductionSnapshot.paidAmount,
                  balanceAmount: synced.oldProductionSnapshot.balanceAmount,
                }
              : {}),
          },
          newValues: {
            status: 'cleared',
            amount: payment.amount,
            razorpayOrderId: params.orderId,
            razorpayPaymentId: params.paymentId,
            ...(synced.updatedProduction
              ? {
                  paidAmount: synced.updatedProduction.paidAmount,
                  balanceAmount: synced.updatedProduction.balanceAmount,
                }
              : {}),
          },
          ipAddress: params.ipAddress,
        },
        session
      );
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const existing = await Payment.findOne({ razorpayPaymentId: params.paymentId });
      if (existing && existing.status === 'cleared') {
        const existingProd = existing.productionRecordId
          ? await ProductionRecord.findById(existing.productionRecordId)
          : null;
        return {
          idempotent: true,
          payment: existing.toJSON(),
          productionRecord: existingProd ? existingProd.toJSON() : null,
        };
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  return {
    idempotent,
    payment: resultPayment,
    productionRecord: resultProduction,
  };
}

// POST /api/payments/razorpay/verify — Sub-brand owner verifies checkout HMAC signature
router.post(
  '/verify',
  requireCsrf,
  requireAuth,
  requireRole(['sub_brand_owner']),
  async (req: Request, res: Response) => {
    const cfg = getRazorpayConfig();
    if (!cfg.configured) {
      return res.status(503).json({
        ok: false,
        configured: false,
        error: 'Online payment is not configured',
      });
    }

    try {
      await connectToMongo();
      const body = (req.body || {}) as Record<string, unknown>;
      const orderId =
        typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
      const paymentId =
        typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
      const providedSignature =
        typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

      if (!orderId || !paymentId || !providedSignature) {
        return res.status(400).json({
          ok: false,
          error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
        });
      }

      const companyId = req.auth!.companyId;
      const ownerSubBrandId = req.auth!.subBrandId;

      if (!ownerSubBrandId || !mongoose.Types.ObjectId.isValid(ownerSubBrandId)) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: sub-brand owner account has no assigned sub-brand.',
        });
      }

      const preCheck = await Payment.findOne({ razorpayOrderId: orderId })
        .select('companyId subBrandId')
        .lean<{ companyId: mongoose.Types.ObjectId; subBrandId?: mongoose.Types.ObjectId | null } | null>();
      if (!preCheck) {
        return res.status(404).json({ ok: false, error: 'Razorpay payment order not found.' });
      }
      if (String(preCheck.companyId) !== companyId || String(preCheck.subBrandId || '') !== ownerSubBrandId) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: you can only verify payments for your own sub-brand.',
        });
      }

      const validSig = verifyHmacSha256Hex(
        `${orderId}|${paymentId}`,
        cfg.keySecret,
        providedSignature
      );

      if (!validSig) {
        await recordAuditLog({
          companyId,
          subBrandId: ownerSubBrandId,
          actorId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'payment.razorpay_verify_rejected',
          resourceType: 'Payment',
          resourceId: orderId,
          summary: `Rejected Razorpay payment verification due to invalid signature for order ${orderId}`,
          oldValues: null,
          newValues: { razorpayOrderId: orderId, razorpayPaymentId: paymentId },
          ipAddress: extractClientIp(req),
        });
        return res.status(400).json({
          ok: false,
          error: 'Payment verification failed: invalid signature.',
        });
      }

      const outcome = await finalizeRazorpayPaymentSuccess({
        orderId,
        paymentId,
        actorId: req.auth!.userId,
        actorRole: 'sub_brand_owner',
        companyIdConstraint: companyId,
        subBrandIdConstraint: ownerSubBrandId,
        ipAddress: extractClientIp(req),
        auditAction: 'payment.razorpay_verified',
      });

      return res.status(200).json({
        ok: true,
        idempotent: outcome.idempotent,
        item: outcome.payment,
        productionRecord: outcome.productionRecord,
        message: outcome.idempotent ? 'Payment already verified.' : 'Payment successful',
      });
    } catch (err) {
      if (err instanceof PaymentHttpError) {
        return res.status(err.status).json({ ok: false, error: err.message });
      }
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to verify payment.',
      });
    }
  }
);

// POST /api/payments/razorpay/fail — Marks a pending Razorpay order as failed (never changes balance)
router.post(
  '/fail',
  requireCsrf,
  requireAuth,
  requireRole(['sub_brand_owner']),
  async (req: Request, res: Response) => {
    try {
      await connectToMongo();
      const body = (req.body || {}) as Record<string, unknown>;
      const orderId =
        typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
      const reason =
        typeof body.reason === 'string' && body.reason.trim()
          ? body.reason.trim().slice(0, 180)
          : 'Checkout failed or cancelled by customer';

      if (!orderId) {
        return res.status(400).json({ ok: false, error: 'razorpay_order_id is required.' });
      }

      const companyId = req.auth!.companyId;
      const ownerSubBrandId = req.auth!.subBrandId;

      const payment = await Payment.findOne({ razorpayOrderId: orderId });
      if (!payment) {
        return res.status(404).json({ ok: false, error: 'Razorpay payment order not found.' });
      }
      if (
        String(payment.companyId) !== companyId ||
        String(payment.subBrandId || '') !== ownerSubBrandId
      ) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: payment belongs to another sub-brand.',
        });
      }

      if (payment.status === 'pending') {
        payment.status = 'failed';
        await payment.save();
        await recordAuditLog({
          companyId,
          subBrandId: payment.subBrandId || null,
          actorId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'payment.razorpay_failed',
          resourceType: 'Payment',
          resourceId: String(payment._id),
          summary: `Razorpay payment ${orderId} marked failed (${reason})`,
          oldValues: { status: 'pending', amount: payment.amount },
          newValues: { status: 'failed', reason },
          ipAddress: extractClientIp(req),
        });
      }

      return res.status(200).json({ ok: true, item: payment.toJSON() });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to mark payment failed.',
      });
    }
  }
);

// POST /api/payments/razorpay/webhook — Razorpay webhook (payment.captured, payment.failed)
router.post('/webhook', async (req: RawBodyRequest, res: Response) => {
  const webhookSecret = getWebhookSecret();
  if (!webhookSecret) {
    return res.status(503).json({
      ok: false,
      error: 'Online payment webhook is not configured.',
    });
  }

  try {
    const signature = req.get('x-razorpay-signature') || '';
    const rawPayload = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
    if (!verifyHmacSha256Hex(rawPayload, webhookSecret, signature)) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid Razorpay webhook signature.',
      });
    }

    await connectToMongo();
    const payload = (req.body || {}) as {
      event?: unknown;
      payload?: {
        payment?: {
          entity?: {
            id?: unknown;
            order_id?: unknown;
            amount?: unknown;
            error_description?: unknown;
          };
        };
      };
    };

    const event = typeof payload.event === 'string' ? payload.event : '';
    const entity = payload.payload?.payment?.entity;
    const orderId = typeof entity?.order_id === 'string' ? entity.order_id.trim() : '';
    const paymentId = typeof entity?.id === 'string' ? entity.id.trim() : '';

    if (!orderId) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    if (event === 'payment.captured') {
      if (!paymentId) {
        return res.status(400).json({ ok: false, error: 'Missing captured payment id.' });
      }
      const capturedPaise = Number(entity?.amount);
      try {
        const outcome = await finalizeRazorpayPaymentSuccess({
          orderId,
          paymentId,
          expectedAmountPaise: Number.isFinite(capturedPaise) ? capturedPaise : null,
          actorRole: 'sub_brand_owner',
          ipAddress: extractClientIp(req),
          auditAction: 'payment.razorpay_webhook_captured',
        });
        return res.status(200).json({
          ok: true,
          processed: 'payment.captured',
          idempotent: outcome.idempotent,
        });
      } catch (err) {
        if (err instanceof PaymentHttpError && err.status === 404) {
          return res.status(200).json({ ok: true, ignored: true });
        }
        throw err;
      }
    }

    if (event === 'payment.failed') {
      const payment = await Payment.findOne({ razorpayOrderId: orderId });
      if (payment && payment.status === 'pending') {
        payment.status = 'failed';
        await payment.save();
        const reason =
          typeof entity?.error_description === 'string' && entity.error_description.trim()
            ? entity.error_description.trim().slice(0, 180)
            : 'Razorpay payment.failed webhook';
        await recordAuditLog({
          companyId: payment.companyId,
          subBrandId: payment.subBrandId || null,
          actorId: payment.recordedBy || null,
          actorRole: 'sub_brand_owner',
          action: 'payment.razorpay_webhook_failed',
          resourceType: 'Payment',
          resourceId: String(payment._id),
          summary: `Webhook marked Razorpay order ${orderId} as failed (${reason})`,
          oldValues: { status: 'pending', amount: payment.amount },
          newValues: { status: 'failed', reason },
          ipAddress: extractClientIp(req),
        });
      }
      return res.status(200).json({ ok: true, processed: 'payment.failed' });
    }

    return res.status(200).json({ ok: true, ignored: true });
  } catch (err) {
    if (err instanceof PaymentHttpError) {
      return res.status(err.status).json({ ok: false, error: err.message });
    }
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Webhook processing failed.',
    });
  }
});

export default router;
