import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { Notification, ProductionRecord, type NotificationType } from '../models/index.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';

const router = Router();
const VALID_TYPES = new Set<NotificationType>(['payment_reminder', 'low_stock', 'payment_received']);

function formatInr(val: number): string {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function buildRoleNotificationBaseFilter(req: Request): Record<string, unknown> {
  const { companyId, role, subBrandId } = req.auth!;
  if (role === 'sub_brand_owner') {
    return {
      companyId,
      subBrandId: subBrandId && mongoose.Types.ObjectId.isValid(subBrandId) ? subBrandId : null,
      type: { $ne: 'low_stock' },
    };
  }
  return { companyId };
}

router.use(requireAuth);

// GET /api/notifications — Scoped by role (owners see own sub-brand only, never low_stock)
router.get('/', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const isOwner = req.auth!.role === 'sub_brand_owner';

    const requestedType = typeof req.query.type === 'string' ? req.query.type.trim() : 'all';
    if (requestedType !== 'all' && !VALID_TYPES.has(requestedType as NotificationType)) {
      return res.status(400).json({ ok: false, error: 'Invalid notification type filter.' });
    }
    if (isOwner && requestedType === 'low_stock') {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: sub-brand owners cannot view low-stock notifications.',
      });
    }

    const requestedSubBrandId =
      typeof req.query.subBrandId === 'string' ? req.query.subBrandId.trim() : '';
    if (isOwner && requestedSubBrandId && requestedSubBrandId !== (req.auth!.subBrandId || '')) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: sub-brand owners can only view notifications for their own sub-brand.',
      });
    }
    if (isOwner && (!req.auth!.subBrandId || !mongoose.Types.ObjectId.isValid(req.auth!.subBrandId))) {
      return res.status(200).json({ ok: true, items: [], unreadCount: 0 });
    }

    const baseFilter = buildRoleNotificationBaseFilter(req);
    const listFilter: Record<string, unknown> = { ...baseFilter };

    if (requestedType !== 'all') {
      listFilter.type = requestedType;
    }
    if (!isOwner && requestedSubBrandId) {
      if (!mongoose.Types.ObjectId.isValid(requestedSubBrandId)) {
        return res.status(400).json({ ok: false, error: 'Invalid subBrandId filter.' });
      }
      listFilter.subBrandId = requestedSubBrandId;
    }
    if (req.query.unreadOnly === 'true') {
      listFilter.read = false;
    }

    const [items, unreadCount] = await Promise.all([
      Notification.find(listFilter).sort({ createdAt: -1 }).limit(100),
      Notification.countDocuments({ ...baseFilter, read: false }),
    ]);

    return res.status(200).json({
      ok: true,
      items: items.map((doc) => doc.toJSON()),
      unreadCount,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load notifications.',
    });
  }
});

// POST /api/notifications/payment-reminders — Admin sends reminder for any production record with balance > 0
router.post(
  '/payment-reminders',
  requireCsrf,
  requireRole(['admin']),
  async (req: Request, res: Response) => {
    try {
      await connectToMongo();
      const body = (req.body || {}) as Record<string, unknown>;
      const productionRecordId =
        typeof body.productionRecordId === 'string' ? body.productionRecordId.trim() : '';
      const customMessage = typeof body.message === 'string' ? body.message.trim() : '';

      if (!mongoose.Types.ObjectId.isValid(productionRecordId)) {
        return res.status(400).json({ ok: false, error: 'A valid productionRecordId is required.' });
      }

      const prod = await ProductionRecord.findOne({
        _id: productionRecordId,
        companyId: req.auth!.companyId,
      });
      if (!prod) {
        return res.status(404).json({
          ok: false,
          error: 'Production record not found within your company.',
        });
      }

      const balance = Number(
        prod.balanceAmount ?? Math.max(0, Number(prod.totalAmount || 0) - Number(prod.paidAmount || 0))
      );
      if (balance <= 0) {
        return res.status(400).json({
          ok: false,
          error: 'This production record has zero outstanding balance.',
        });
      }

      const defaultMsg = `Payment reminder for batch ${prod.batchCode} (${prod.subBrandName}): outstanding balance is ${formatInr(balance)} out of ${formatInr(prod.totalAmount)}.`;
      const finalMsg = (customMessage || defaultMsg).slice(0, 500);

      const notif = await Notification.create({
        companyId: req.auth!.companyId,
        subBrandId: prod.subBrandId,
        type: 'payment_reminder',
        title: `Payment Reminder · ${prod.batchCode}`,
        message: finalMsg,
        severity: 'warning',
        relatedId: String(prod._id),
        read: false,
      });

      await recordAuditLog({
        companyId: req.auth!.companyId,
        subBrandId: prod.subBrandId,
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'notification.payment_reminder',
        resourceType: 'ProductionRecord',
        resourceId: String(prod._id),
        summary: `Sent payment reminder for batch ${prod.batchCode} (${prod.subBrandName}, balance ${formatInr(balance)})`,
        oldValues: null,
        newValues: {
          batchCode: prod.batchCode,
          subBrandName: prod.subBrandName,
          balanceAmount: balance,
        },
        ipAddress: extractClientIp(req),
      });

      return res.status(201).json({ ok: true, item: notif.toJSON() });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to send payment reminder.',
      });
    }
  }
);

// PATCH /api/notifications/:id/read — Mark a single scoped notification as read
router.patch('/:id/read', requireCsrf, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid notification ID.' });
    }

    await connectToMongo();
    const notif = await Notification.findById(id);
    if (!notif) {
      return res.status(404).json({ ok: false, error: 'Notification not found.' });
    }
    if (String(notif.companyId) !== req.auth!.companyId) {
      return res.status(403).json({ ok: false, error: 'Forbidden: notification belongs to another company.' });
    }
    if (req.auth!.role === 'sub_brand_owner') {
      if (notif.type === 'low_stock') {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: sub-brand owners cannot access low-stock notifications.',
        });
      }
      if (!req.auth!.subBrandId || String(notif.subBrandId || '') !== req.auth!.subBrandId) {
        return res.status(403).json({
          ok: false,
          error: 'Forbidden: notification belongs to another sub-brand.',
        });
      }
    }

    if (!notif.read) {
      notif.read = true;
      await notif.save();
    }

    const baseFilter = buildRoleNotificationBaseFilter(req);
    const unreadCount = await Notification.countDocuments({ ...baseFilter, read: false });

    return res.status(200).json({ ok: true, item: notif.toJSON(), unreadCount });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to mark notification as read.',
    });
  }
});

// POST /api/notifications/read-all — Mark all scoped notifications as read
router.post('/read-all', requireCsrf, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const isOwner = req.auth!.role === 'sub_brand_owner';
    const body = (req.body || {}) as Record<string, unknown>;
    const requestedType = typeof body.type === 'string' ? body.type.trim() : 'all';

    if (requestedType !== 'all' && !VALID_TYPES.has(requestedType as NotificationType)) {
      return res.status(400).json({ ok: false, error: 'Invalid notification type filter.' });
    }
    if (isOwner && requestedType === 'low_stock') {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: sub-brand owners cannot access low-stock notifications.',
      });
    }
    if (isOwner && (!req.auth!.subBrandId || !mongoose.Types.ObjectId.isValid(req.auth!.subBrandId))) {
      return res.status(200).json({ ok: true, modifiedCount: 0, unreadCount: 0 });
    }

    const baseFilter = buildRoleNotificationBaseFilter(req);
    const updateFilter: Record<string, unknown> = { ...baseFilter, read: false };
    if (requestedType !== 'all') {
      updateFilter.type = requestedType;
    }

    const result = await Notification.updateMany(updateFilter, { $set: { read: true } });
    const unreadCount = await Notification.countDocuments({ ...baseFilter, read: false });

    return res.status(200).json({
      ok: true,
      modifiedCount: result.modifiedCount ?? 0,
      unreadCount,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to mark notifications as read.',
    });
  }
});

export default router;
