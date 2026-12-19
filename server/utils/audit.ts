import type { Request } from 'express';
import type mongoose from 'mongoose';
import { AuditLog, User, type UserRole } from '../models/index.ts';

const FORBIDDEN_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'jwt',
  'ap_token',
  'ap_csrf',
  'cookie',
  'cookies',
  'secret',
  'authorization',
  'csrf',
  'rawbody',
  'razorpay_key_secret',
  'razorpaykeysecret',
  'razorpay_webhook_secret',
  'razorpaywebhooksecret',
  'razorpay_signature',
  'razorpaysignature',
  'x-razorpay-signature',
  'signature',
]);

export function extractClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  let candidate = '';
  if (typeof xff === 'string' && xff.trim()) {
    candidate = xff.split(',')[0]?.trim() || '';
  } else if (Array.isArray(xff) && xff.length > 0) {
    candidate = String(xff[0] || '').split(',')[0]?.trim() || '';
  }
  if (!candidate) {
    candidate = req.ip || req.socket?.remoteAddress || 'unknown';
  }
  if (candidate.startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  return candidate.slice(0, 64) || 'unknown';
}

export function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return null;
  if (depth > 3) return '[truncated]';
  if (typeof value === 'string') return value.slice(0, 300);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k.toLowerCase())) continue;
      if (v === undefined) continue;
      out[k] = sanitizeAuditValue(v, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 120);
}

export interface RecordAuditParams {
  companyId: mongoose.Types.ObjectId | string;
  subBrandId?: mongoose.Types.ObjectId | string | null;
  actorId?: mongoose.Types.ObjectId | string | null;
  actorRole: UserRole;
  actorName?: string;
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress: string;
}

export async function recordAuditLog(
  params: RecordAuditParams,
  session?: mongoose.ClientSession
): Promise<void> {
  let actorName = params.actorName || '';
  let actorEmail = params.actorEmail || '';

  if ((!actorName || !actorEmail) && params.actorId) {
    const q = User.findById(params.actorId).select('displayName email').lean<{
      displayName?: string;
      email?: string;
    } | null>();
    if (session) q.session(session);
    const actor = await q;
    if (actor) {
      actorName = actorName || actor.displayName || '';
      actorEmail = actorEmail || actor.email || '';
    }
  }

  const cleanOld = params.oldValues
    ? (sanitizeAuditValue(params.oldValues) as Record<string, unknown>)
    : null;
  const cleanNew = params.newValues
    ? (sanitizeAuditValue(params.newValues) as Record<string, unknown>)
    : null;

  await AuditLog.create(
    [
      {
        companyId: params.companyId,
        subBrandId: params.subBrandId || null,
        actorId: params.actorId || null,
        actorRole: params.actorRole,
        actorName: actorName.slice(0, 120),
        actorEmail: actorEmail.slice(0, 180),
        action: params.action,
        resourceType: params.resourceType,
        resourceId: String(params.resourceId || '-').slice(0, 120),
        summary: params.summary.slice(0, 300),
        oldValues: cleanOld,
        newValues: cleanNew,
        details: {
          ...(cleanOld ? { old: cleanOld } : {}),
          ...(cleanNew ? { new: cleanNew } : {}),
        },
        ipAddress: params.ipAddress.slice(0, 64),
      },
    ],
    session ? { session } : undefined
  );
}
