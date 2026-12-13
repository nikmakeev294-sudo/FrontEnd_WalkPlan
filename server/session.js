import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError } from './validation.js';

const deriveKey = promisify(scrypt);
const maxAge = 7 * 24 * 60 * 60 * 1000;
const cookieName = 'walkplan_session';
const hashToken = (value) => createHash('sha256').update(value).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

export async function verifyPassword(password, hash) {
  // Виконуємо scrypt і для невідомої адреси, щоб не розрізняти ці випадки за часом.
  const [salt, stored] = (hash ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const key = await deriveKey(password, salt, 64);
  const matches = timingSafeEqual(key, Buffer.from(stored, 'hex'));
  return Boolean(hash) && matches;
}

function tokenHash(req) {
  const cookies = (req.get('cookie') ?? '').split(';').map((part) => part.trim());
  const token = cookies.find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(token ?? '') ? hashToken(token) : null;
}

export function getUser(db, req) {
  const token = tokenHash(req);
  if (!token) return null;
  return db.prepare(`
    SELECT users.id, users.email, users.name, users.role
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(token, Date.now()) ?? null;
}

function cookieOptions(req) {
  return { httpOnly: true, secure: req.secure, sameSite: 'lax', path: '/' };
}

export function startSession(db, req, res, userId) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  const previous = tokenHash(req);
  if (previous) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(previous);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(hashToken(token), userId, now + maxAge);
  res.cookie(cookieName, token, { ...cookieOptions(req), maxAge });
}

export function endSession(db, req, res) {
  const token = tokenHash(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(token);
  res.clearCookie(cookieName, cookieOptions(req));
}

export function requireUser(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'Спочатку увійдіть до кабінету.'));
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return next(new HttpError(401, 'Спочатку увійдіть до кабінету.'));
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Потрібні права адміністратора.'));
  next();
}
