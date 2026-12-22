import crypto from 'node:crypto';
import { config } from '../config.js';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

/**
 * Generates an opaque, cryptographically strong bearer token.
 * Only its SHA-256 hash is stored in the database, so a DB leak cannot expose active tokens.
 */
export function generateOpaqueToken(prefix = 'twg'): { token: string; hash: string } {
  const raw = crypto.randomBytes(24).toString('base64url');
  const token = `${prefix}_${raw}`;
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', config.tokenSecret)
    .update(token)
    .digest('hex');
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function hashCartSnapshot(items: Array<{ dish_id: string; quantity: number; unit_price: number }>): string {
  const canonical = [...items]
    .sort((a, b) => a.dish_id.localeCompare(b.dish_id))
    .map((i) => `${i.dish_id}:${i.quantity}:${i.unit_price}`)
    .join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}
