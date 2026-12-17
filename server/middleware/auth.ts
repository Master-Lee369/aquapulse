import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { User, type UserRole } from '../models/index.ts';

export const AUTH_COOKIE_NAME = 'aquapulse_token';

export interface AuthContext {
  userId: string;
  email: string;
  role: UserRole;
  companyId: string;
  subBrandId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured.');
  }
  return secret;
}

export function getCookieOptions(req: Request) {
  const isHttps =
    req.secure ||
    req.get('x-forwarded-proto') === 'https' ||
    process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: isHttps,
    // AI Studio preview runs in a cross-site HTTPS iframe; SameSite=None + Partitioned is required there,
    // while local plain HTTP dev/curl uses SameSite=Lax so non-HTTPS requests still send cookies.
    sameSite: (isHttps ? 'none' : 'lax') as 'none' | 'lax',
    partitioned: isHttps,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function requireCsrf(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const origin = req.get('origin');
  const expectedHost = req.get('x-forwarded-host') || req.get('host');

  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== expectedHost) {
        return res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      }
    } catch {
      return res.status(403).json({ ok: false, error: 'Invalid request origin.' });
    }
  }

  const hasCustomHeader = Boolean(req.get('x-requested-with'));
  const isJsonRequest = Boolean(req.is('application/json'));
  if (!hasCustomHeader && !isJsonRequest) {
    return res.status(403).json({ ok: false, error: 'Missing CSRF request header.' });
  }

  return next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  let secret: string;
  try {
    secret = getJwtSecret();
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Server auth configuration error.',
    });
  }

  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    return res.status(401).json({ ok: false, error: 'Authentication required.' });
  }

  try {
    const decoded = jwt.verify(token, secret) as { sub?: string };
    if (!decoded?.sub) {
      return res.status(401).json({ ok: false, error: 'Invalid session token.' });
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'User account not found.' });
    }

    req.auth = {
      userId: String(user._id),
      email: user.email,
      role: user.role,
      companyId: String(user.companyId),
      subBrandId: user.subBrandId ? String(user.subBrandId) : null,
    };

    return next();
  } catch {
    return res.status(401).json({ ok: false, error: 'Session expired or invalid.' });
  }
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: insufficient role permissions.',
      });
    }
    return next();
  };
}
