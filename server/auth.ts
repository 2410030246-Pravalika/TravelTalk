import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import db from './db.ts';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  preferredSourceLang: string;
  preferredTargetLang: string;
  voiceRate: number;
  voiceAutoPlay: boolean;
  createdAt: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const SESSION_COOKIE = 'tt_session';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
}

export function createSession(userId: number, rememberMe: boolean): { token: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const id = crypto.randomUUID();
  const days = rememberMe ? 30 : 1;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, remember_me, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, userId, tokenHash, rememberMe ? 1 : 0, expiresAt.toISOString(), now);

  return { token, expiresAt };
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date, rememberMe: boolean) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=None',
    'Secure',
    'Partitioned',
  ];
  if (rememberMe) {
    parts.push(`Expires=${expiresAt.toUTCString()}`);
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  );
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE]) {
    return { token: cookies[SESSION_COOKIE], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

function verifySameOriginOrHeader(req: Request): boolean {
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (!origin || !host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export function authenticateSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  if (viaCookie && isMutatingMethod(req.method) && !verifySameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `
      SELECT s.expires_at, u.id, u.full_name, u.email, u.preferred_source_lang,
             u.preferred_target_lang, u.voice_rate, u.voice_auto_play, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `
    )
    .get(tokenHash) as
    | {
        expires_at: string;
        id: number;
        full_name: string;
        email: string;
        preferred_source_lang: string;
        preferred_target_lang: string;
        voice_rate: number;
        voice_auto_play: number;
        created_at: string;
      }
    | undefined;

  if (!row) {
    res.status(401).json({ error: 'Session is invalid or expired. Please sign in again.' });
    return;
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }

  req.sessionTokenHash = tokenHash;
  req.user = {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    preferredSourceLang: row.preferred_source_lang,
    preferredTargetLang: row.preferred_target_lang,
    voiceRate: row.voice_rate,
    voiceAutoPlay: Boolean(row.voice_auto_play),
    createdAt: row.created_at,
  };

  next();
}
