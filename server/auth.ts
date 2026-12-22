import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';
import type { UserRole } from '../src/types/helpdesk.ts';

export interface AuthSession {
  token: string;
  csrfToken: string;
  userId: number;
  role: UserRole;
  fullName: string;
  email: string;
  departmentId: number | null;
  technicianId: number | null;
}

export interface AuthedRequest extends Request {
  auth?: AuthSession;
}

const SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours

export function createSession(userId: number): { token: string; csrfToken: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS).toISOString();

  db.prepare(
    'INSERT INTO sessions (token, user_id, csrf_token, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(token, userId, csrfToken, expiresAt, now.toISOString());

  return { token, csrfToken, expiresAt };
}

export function destroySession(token: string) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getSafeUserById(userId: number) {
  return db.prepare(`
    SELECT
      u.id, u.full_name, u.email, u.role, u.department_id,
      d.name AS department_name, d.code AS department_code,
      u.phone, u.job_title, u.is_active, u.created_at, u.updated_at,
      t.id AS technician_id, t.specialization, t.skill_level,
      t.availability_status, t.max_concurrent_tickets
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN technicians t ON t.user_id = u.id
    WHERE u.id = ?
  `).get(userId) as Record<string, unknown> | undefined;
}

function loadSessionFromToken(token: string): AuthSession | null {
  const row = db.prepare(`
    SELECT
      s.token, s.csrf_token, s.user_id, s.expires_at,
      u.role, u.full_name, u.email, u.department_id, u.is_active,
      t.id AS technician_id
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN technicians t ON t.user_id = u.id
    WHERE s.token = ?
  `).get(token) as {
    token: string;
    csrf_token: string;
    user_id: number;
    expires_at: string;
    role: UserRole;
    full_name: string;
    email: string;
    department_id: number | null;
    is_active: number;
    technician_id: number | null;
  } | undefined;

  if (!row) return null;
  if (!row.is_active) return null;
  if (Date.parse(row.expires_at) < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    token: row.token,
    csrfToken: row.csrf_token,
    userId: row.user_id,
    role: row.role,
    fullName: row.full_name,
    email: row.email,
    departmentId: row.department_id,
    technicianId: row.technician_id,
  };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    return token.length >= 32 ? token : null;
  }
  return null;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const session = loadSessionFromToken(token);
  if (!session) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  req.auth = session;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function verifyCsrf(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const provided = req.headers['x-csrf-token'];
  if (typeof provided !== 'string' || provided.length === 0) {
    res.status(403).json({ error: 'Missing CSRF security token.' });
    return;
  }
  const expectedBuf = Buffer.from(req.auth.csrfToken);
  const providedBuf = Buffer.from(provided);
  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    res.status(403).json({ error: 'Invalid CSRF security token.' });
    return;
  }
  next();
}
