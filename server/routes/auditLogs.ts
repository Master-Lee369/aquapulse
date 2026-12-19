import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.ts';
import { AuditLog, User } from '../models/index.ts';
import { resolveKolkataDateRange } from '../utils/kolkataTime.ts';

const router = Router();

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Strict admin-only access for all audit-log routes; sub_brand_owner always gets 403
router.use(requireAuth, requireRole(['admin']));

// GET /api/audit-logs — Searchable & filterable by user, action, and IST date range
router.get('/', async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const companyId = req.auth!.companyId;
    const filter: Record<string, unknown> = { companyId };

    const actorId = typeof req.query.actorId === 'string' ? req.query.actorId.trim() : '';
    if (actorId && actorId !== 'all') {
      if (!mongoose.Types.ObjectId.isValid(actorId)) {
        return res.status(400).json({ ok: false, error: 'Invalid user filter.' });
      }
      filter.actorId = actorId;
    }

    const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
    if (actionFilter && actionFilter !== 'all') {
      if (actionFilter.includes('.')) {
        filter.action = actionFilter;
      } else {
        filter.action = new RegExp(`^${escapeRegex(actionFilter)}\\.`);
      }
    }

    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    if (startDate || endDate) {
      const effectiveStart = startDate || endDate;
      const effectiveEnd = endDate || startDate;
      try {
        const range = resolveKolkataDateRange('custom', effectiveStart, effectiveEnd);
        filter.createdAt = { $gte: range.startUtc, $lte: range.endUtc };
      } catch (err) {
        return res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Invalid date range filter.',
        });
      }
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 80) : '';
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { summary: rx },
        { action: rx },
        { actorName: rx },
        { actorEmail: rx },
        { resourceType: rx },
        { resourceId: rx },
        { ipAddress: rx },
      ];
    }

    const [logs, users] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).limit(200),
      User.find({ companyId })
        .select('displayName email role')
        .sort({ displayName: 1 })
        .lean<Array<{ _id: mongoose.Types.ObjectId; displayName: string; email: string; role: string }>>(),
    ]);

    return res.status(200).json({
      ok: true,
      items: logs.map((doc) => doc.toJSON()),
      users: users.map((u) => ({
        id: String(u._id),
        displayName: u.displayName,
        email: u.email,
        role: u.role,
      })),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load audit log.',
    });
  }
});

// Immutability enforcement: audit log entries cannot be created, edited, or deleted via any API
const rejectMutation = (_req: Request, res: Response) => {
  return res.status(405).json({
    ok: false,
    error: 'Audit log entries are immutable and cannot be modified or deleted.',
  });
};

router.post('/', requireCsrf, rejectMutation);
router.patch('/', requireCsrf, rejectMutation);
router.put('/', requireCsrf, rejectMutation);
router.delete('/', requireCsrf, rejectMutation);
router.patch('/:id', requireCsrf, rejectMutation);
router.put('/:id', requireCsrf, rejectMutation);
router.delete('/:id', requireCsrf, rejectMutation);

export default router;
