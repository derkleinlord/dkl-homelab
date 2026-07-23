import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import type { Permission, Role } from '../types.js';

const roleOrder: Record<Role, number> = { viewer: 1, operator: 2, admin: 3, owner: 4 };
const permissionRole: Record<Permission, Role> = { read: 'viewer', operate: 'operator', admin: 'admin', owner: 'owner' };

function encryptionKey() {
  return createHash('sha256').update(env.TOKEN_ENCRYPTION_KEY ?? env.SESSION_SECRET).digest();
}

export async function hashPassword(password: string) { return bcrypt.hash(password, 12); }
export async function verifyPassword(password: string, hash: string) { return bcrypt.compare(password, hash); }
export function hasPermission(role: Role, permission: Permission) { return roleOrder[role] >= roleOrder[permissionRole[permission]]; }

export function encryptSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return `${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string) {
  const [iv, tag, encrypted] = payload.split(':').map((part) => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
