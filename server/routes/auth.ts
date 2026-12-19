import bcrypt from 'bcryptjs';
import { Router, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectToMongo } from '../db.ts';
import { Company, GSTIN_PATTERN, SubBrand, User } from '../models/index.ts';
import {
  AUTH_COOKIE_NAME,
  getCookieOptions,
  getJwtSecret,
  requireAuth,
  requireCsrf,
  requireRole,
} from '../middleware/auth.ts';
import { extractClientIp, recordAuditLog } from '../utils/audit.ts';

const router = Router();

// Sliding-window in-memory rate limiter for /api/auth/login
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map<string, number[]>();

function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const timestamps = (loginAttempts.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (timestamps.length >= LOGIN_MAX_ATTEMPTS) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (now - oldest)) / 1000));
    loginAttempts.set(key, timestamps);
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(now);
  loginAttempts.set(key, timestamps);
  return { allowed: true, retryAfterSec: 0 };
}

function clearLoginRateLimit(key: string) {
  loginAttempts.delete(key);
}

function signSessionToken(user: {
  id: string;
  role: string;
  companyId: string;
  subBrandId: string | null;
}) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      companyId: user.companyId,
      subBrandId: user.subBrandId,
    },
    secret,
    { expiresIn: '7d' }
  );
}

function formatUserResponse(user: {
  _id: unknown;
  email: string;
  displayName: string;
  role: string;
  companyId: unknown;
  subBrandId?: unknown;
}) {
  return {
    id: String(user._id),
    uid: String(user._id),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    companyId: String(user.companyId),
    subBrandId: user.subBrandId ? String(user.subBrandId) : '',
  };
}

// POST /api/auth/register — Public signup creates Company + Admin User (never accepts role/companyId/subBrandId)
router.post('/register', requireCsrf, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ ok: false, error: 'Database is not connected.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;

    // Explicitly reject privilege fields if supplied in public signup payload
    if ('role' in body || 'companyId' in body || 'subBrandId' in body) {
      return res.status(400).json({
        ok: false,
        error: 'role, companyId, and subBrandId cannot be specified during public signup.',
      });
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
    const companyName = typeof body.companyName === 'string' ? body.companyName.trim() : '';
    const gstin = typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase() : '';
    const state = typeof body.state === 'string' ? body.state.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const bisLicense = typeof body.bisLicense === 'string' ? body.bisLicense.trim() : '';
    const fssaiLicense = typeof body.fssaiLicense === 'string' ? body.fssaiLicense.trim() : '';
    const plantCode =
      typeof body.plantCode === 'string'
        ? body.plantCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
        : '';

    if (!email || !email.includes('@') || email.length > 180) {
      return res.status(400).json({ ok: false, error: 'A valid email address is required.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res
        .status(400)
        .json({ ok: false, error: 'Password must be between 8 and 128 characters.' });
    }
    if (displayName.length < 1 || companyName.length < 2) {
      return res
        .status(400)
        .json({ ok: false, error: 'Operator name and company legal name are required.' });
    }
    if (!GSTIN_PATTERN.test(gstin)) {
      return res.status(400).json({ ok: false, error: 'Invalid 15-character Indian GSTIN.' });
    }

    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = new mongoose.Types.ObjectId();
    const companyId = new mongoose.Types.ObjectId();

    const company = await Company.create({
      _id: companyId,
      ownerId: userId,
      name: companyName,
      gstin,
      state,
      city,
      bisLicense,
      fssaiLicense,
      plantCode,
    });

    let user;
    try {
      user = await User.create({
        _id: userId,
        email,
        passwordHash,
        displayName,
        role: 'admin',
        companyId,
        subBrandId: null,
      });
    } catch (err) {
      await Company.deleteOne({ _id: companyId });
      throw err;
    }

    const token = signSessionToken({
      id: String(user._id),
      role: 'admin',
      companyId: String(company._id),
      subBrandId: null,
    });

    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions(req));

    await recordAuditLog({
      companyId: company._id,
      actorId: user._id,
      actorRole: 'admin',
      actorName: user.displayName,
      actorEmail: user.email,
      action: 'auth.register',
      resourceType: 'Company',
      resourceId: String(company._id),
      summary: `Registered plant "${company.name}" and admin account ${user.email}`,
      oldValues: null,
      newValues: { email: user.email, displayName: user.displayName, role: 'admin', companyName: company.name },
      ipAddress: extractClientIp(req),
    });

    return res.status(201).json({
      ok: true,
      user: formatUserResponse(user),
      company: company.toJSON(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Registration failed.',
    });
  }
});

// POST /api/auth/login — Rate-limited bcrypt + JWT cookie login
router.post('/login', requireCsrf, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ ok: false, error: 'Database is not connected.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const rateKey = `${req.ip || 'unknown'}:${email || 'anon'}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      return res.status(429).json({
        ok: false,
        error: `Too many login attempts. Try again in ${rate.retryAfterSec} seconds.`,
      });
    }

    if (!email || !password) {
      return res.status(400).json({ ok: false, error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Invalid email or password.' });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      await recordAuditLog({
        companyId: user.companyId,
        subBrandId: user.subBrandId || null,
        actorId: user._id,
        actorRole: user.role,
        actorName: user.displayName,
        actorEmail: user.email,
        action: 'auth.login_failed',
        resourceType: 'User',
        resourceId: String(user._id),
        summary: `Failed login attempt for ${user.email}`,
        oldValues: null,
        newValues: { reason: 'Invalid password' },
        ipAddress: extractClientIp(req),
      });
      return res.status(401).json({ ok: false, error: 'Invalid email or password.' });
    }

    clearLoginRateLimit(rateKey);

    const company = await Company.findById(user.companyId);
    if (!company) {
      return res.status(404).json({ ok: false, error: 'Linked company not found.' });
    }

    const token = signSessionToken({
      id: String(user._id),
      role: user.role,
      companyId: String(user.companyId),
      subBrandId: user.subBrandId ? String(user.subBrandId) : null,
    });

    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions(req));

    await recordAuditLog({
      companyId: user.companyId,
      subBrandId: user.subBrandId || null,
      actorId: user._id,
      actorRole: user.role,
      actorName: user.displayName,
      actorEmail: user.email,
      action: 'auth.login',
      resourceType: 'User',
      resourceId: String(user._id),
      summary: `User ${user.email} signed in (${user.role})`,
      oldValues: null,
      newValues: { email: user.email, role: user.role },
      ipAddress: extractClientIp(req),
    });

    return res.status(200).json({
      ok: true,
      user: formatUserResponse(user),
      company: company.toJSON(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Login failed.',
    });
  }
});

// POST /api/auth/logout
router.post('/logout', requireCsrf, async (req: Request, res: Response) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof token === 'string' && token) {
    try {
      const payload = jwt.verify(token, getJwtSecret()) as {
        sub?: string;
        role?: 'admin' | 'sub_brand_owner';
        companyId?: string;
        subBrandId?: string | null;
      };
      if (payload?.sub && payload?.companyId && (payload.role === 'admin' || payload.role === 'sub_brand_owner')) {
        await connectToMongo();
        await recordAuditLog({
          companyId: payload.companyId,
          subBrandId: payload.subBrandId || null,
          actorId: payload.sub,
          actorRole: payload.role,
          action: 'auth.logout',
          resourceType: 'User',
          resourceId: String(payload.sub),
          summary: `User signed out (${payload.role})`,
          oldValues: null,
          newValues: { loggedOut: true },
          ipAddress: extractClientIp(req),
        });
      }
    } catch {
      // Ignore expired/invalid cookie during logout
    }
  }
  const opts = getCookieOptions(req);
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    partitioned: opts.partitioned,
    path: opts.path,
  });
  return res.status(200).json({ ok: true });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    await connectToMongo();
    const user = await User.findById(req.auth!.userId);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Session user not found.' });
    }
    const company = await Company.findById(user.companyId);
    if (!company) {
      return res.status(404).json({ ok: false, error: 'Linked company not found.' });
    }
    return res.status(200).json({
      ok: true,
      user: formatUserResponse(user),
      company: company.toJSON(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to load session.',
    });
  }
});

// POST /api/auth/sub-brand-owners — Admin-only creation of sub_brand_owner accounts for own company
router.post(
  '/sub-brand-owners',
  requireCsrf,
  requireAuth,
  requireRole(['admin']),
  async (req: Request, res: Response) => {
    try {
      await connectToMongo();
      const body = (req.body || {}) as Record<string, unknown>;
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
      const subBrandId = typeof body.subBrandId === 'string' ? body.subBrandId.trim() : '';

      if (!email || !email.includes('@')) {
        return res.status(400).json({ ok: false, error: 'A valid email is required.' });
      }
      if (password.length < 8 || password.length > 128) {
        return res
          .status(400)
          .json({ ok: false, error: 'Password must be between 8 and 128 characters.' });
      }
      if (!displayName || !mongoose.Types.ObjectId.isValid(subBrandId)) {
        return res
          .status(400)
          .json({ ok: false, error: 'Valid displayName and subBrandId are required.' });
      }

      const subBrand = await SubBrand.findById(subBrandId);
      if (!subBrand || String(subBrand.companyId) !== req.auth!.companyId) {
        return res.status(403).json({
          ok: false,
          error: 'Sub-brand not found within your company.',
        });
      }

      const existingUser = await User.findOne({ email }).lean();
      if (existingUser) {
        return res.status(409).json({ ok: false, error: 'Email already registered.' });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const ownerUser = await User.create({
        email,
        passwordHash,
        displayName,
        role: 'sub_brand_owner',
        companyId: req.auth!.companyId,
        subBrandId: subBrand._id,
      });

      await recordAuditLog({
        companyId: req.auth!.companyId,
        subBrandId: subBrand._id,
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'owner.created',
        resourceType: 'User',
        resourceId: String(ownerUser._id),
        summary: `Created sub-brand owner ${ownerUser.email} for ${subBrand.brandName}`,
        oldValues: null,
        newValues: {
          email: ownerUser.email,
          displayName: ownerUser.displayName,
          role: 'sub_brand_owner',
          subBrandId: String(subBrand._id),
          brandName: subBrand.brandName,
        },
        ipAddress: extractClientIp(req),
      });

      return res.status(201).json({
        ok: true,
        user: formatUserResponse(ownerUser),
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to create sub-brand owner account.',
      });
    }
  }
);

// GET /api/auth/admin-check — Admin-only endpoint for verifying role enforcement
router.get('/admin-check', requireAuth, requireRole(['admin']), (req: Request, res: Response) => {
  return res.status(200).json({
    ok: true,
    role: req.auth!.role,
    companyId: req.auth!.companyId,
  });
});

export default router;
