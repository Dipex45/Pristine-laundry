import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@prisma/client';
import { can, type Permission } from '../shared/roles';
import * as repo from './repo';

const COOKIE = 'pl_session';
const SESSION_DAYS = 14;

// scrypt with a per-user salt (Node built-in, no native add-ons needed).
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, actual);
}

const sha = (t: string) => crypto.createHash('sha256').update(t).digest('hex');

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roles: Role[];
  createdAt: Date;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: SessionUser;
  }
}

export function toSessionUser(u: repo.UserWithRoles): SessionUser {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, roles: repo.rolesOf(u), createdAt: u.createdAt };
}

export async function startSession(req: Request, res: Response, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  await repo.createSession(sha(token), userId, new Date(Date.now() + SESSION_DAYS * 86_400_000), req.headers['user-agent']?.slice(0, 200) ?? null);
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_DAYS * 86_400_000,
    path: '/',
  });
}

export async function endSession(req: Request, res: Response) {
  const token = readCookie(req, COOKIE);
  if (token) await repo.deleteSession(sha(token));
  res.clearCookie(COOKIE, { path: '/' });
}

export function loadUser(req: Request, _res: Response, next: NextFunction) {
  const token = readCookie(req, COOKIE);
  if (!token) return next();
  repo
    .findSession(sha(token))
    .then((s) => {
      if (s) req.user = toSessionUser(s.user);
      next();
    })
    .catch(next);
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}

export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (!can(req.user.roles, permission)) return res.status(403).json({ error: 'You do not have access to this.' });
    next();
  };
}

export function publicUser(u: SessionUser) {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, roles: u.roles, createdAt: u.createdAt.toISOString() };
}
