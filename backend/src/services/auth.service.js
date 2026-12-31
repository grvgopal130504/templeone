import { currentAccess } from './access.service.js';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { audit } from './audit.service.js';
import { sendPasswordReset } from './mail.service.js';

export const BCRYPT_ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;
export const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const RESET_MINUTES = 30;
// Compared against when the email is unknown, so both paths take similar time.
const DUMMY_HASH = bcrypt.hashSync(randomToken(), BCRYPT_ROUNDS);

const withRoles = () => ({ roles: { include: { role: true } }, templeAccess: { where: currentAccess(), include: { role: true } }, organisation: { select: { id: true, name: true } } });

export const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  fullName: u.fullName,
  organisation: u.organisation ? { id: u.organisation.id, name: u.organisation.name } : null,
  roles: u.roles.map((r) => r.role.code),
  mustChangePassword: env.FORCE_PASSWORD_CHANGE && Boolean(u.mustChangePassword),
  passwordChangedAt: u.passwordChangedAt ?? null,
  templeRoles: [...new Set((u.templeAccess ?? []).map((a) => a.role.code))],
});

export const findUser = (id) => prisma.user.findUnique({ where: { id }, include: withRoles() });

const signAccess = (user) =>
  jwt.sign({ ver: user.tokenVersion }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: env.ACCESS_TOKEN_TTL,
    algorithm: 'HS256',
  });

async function issueSession(db, user, familyId = randomUUID()) {
  const refreshToken = randomToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 86_400_000);
  await db.refreshToken.create({
    data: { userId: user.id, familyId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt },
  });
  return { accessToken: signAccess(user), refreshToken, refreshExpiresAt, user: publicUser(user) };
}

const revokeAll = (db, where) => db.refreshToken.updateMany({ where: { ...where, revokedAt: null }, data: { revokedAt: new Date() } });

export async function login({ email, password }, ipAddress) {
  const user = await prisma.user.findUnique({ where: { email }, include: withRoles() });
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  const locked = user?.lockedUntil && user.lockedUntil > new Date();

  if (!user || !user.isActive || locked || !passwordOk) {
    if (user && !locked && !passwordOk) {
      const { failedLoginCount } = await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginCount: { increment: 1 } },
      });
      if (failedLoginCount >= MAX_FAILED_LOGINS) {
        await prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
        });
      }
    }
    await audit({ actorId: user?.id ?? null, action: 'auth.login_failed', ipAddress });
    // One message for every case, so accounts cannot be discovered.
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect, or the account is temporarily locked');
  }

  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } });
    await audit({ actorId: user.id, action: 'auth.login', ipAddress }, tx);
    return issueSession(tx, user);
  });
}

const expired = () => new AppError(401, 'SESSION_EXPIRED', 'Please sign in again');

export async function refresh(token, ipAddress) {
  if (!token) throw expired();
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!stored) throw expired();

  const result = await prisma.$transaction(async (tx) => {
    // Atomic claim: only one request can rotate a given token.
    const claimed = await tx.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) {
      // A revoked token presented again may have been stolen: end the whole session.
      if (stored.expiresAt > new Date()) {
        const revoked = await revokeAll(tx, { familyId: stored.familyId });
        if (revoked.count) await audit({ actorId: stored.userId, action: 'auth.refresh_reuse', ipAddress }, tx);
      }
      return null;
    }
    const user = await tx.user.findUnique({ where: { id: stored.userId }, include: withRoles() });
    if (!user?.isActive) return null;
    return issueSession(tx, user, stored.familyId);
  });

  if (!result) throw expired();
  return result;
}

export async function logout(token, ipAddress) {
  if (!token) return;
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!stored) return;
  await prisma.$transaction(async (tx) => {
    await revokeAll(tx, { familyId: stored.familyId });
    await audit({ actorId: stored.userId, action: 'auth.logout', ipAddress }, tx);
  });
}

/** Signs out every other session and starts a new one for this browser. */
export async function changePassword(userId, { currentPassword, password }, ipAddress) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    await audit({ actorId: userId, action: 'auth.password_change_failed', ipAddress });
    throw new AppError(400, 'WRONG_PASSWORD', 'The current password is incorrect');
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false, tokenVersion: { increment: 1 } },
      include: withRoles(),
    });
    await revokeAll(tx, { userId });
    await audit({ actorId: userId, action: 'auth.password_change', ipAddress }, tx);
    return issueSession(tx, updated);
  });
}

export async function requestPasswordReset(email, ipAddress) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.isActive) return;
  const token = randomToken();
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000) },
    });
    await audit({ actorId: user.id, action: 'auth.password_reset_requested', ipAddress }, tx);
  });
  // Token is in the URL fragment so it is not sent to web servers or logged by them.
  await sendPasswordReset(user.email, `${env.APP_URL}/reset-password#token=${token}`);
}

export async function resetPassword({ token, password }, ipAddress) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await prisma.$transaction(async (tx) => {
    const tokenHash = sha256(token);
    const claimed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new AppError(400, 'INVALID_RESET_TOKEN', 'This reset link is invalid or has expired');
    const { userId } = await tx.passwordResetToken.findUnique({ where: { tokenHash } });
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false, failedLoginCount: 0, lockedUntil: null, tokenVersion: { increment: 1 } },
    });
    await revokeAll(tx, { userId });
    await audit({ actorId: userId, action: 'auth.password_reset', ipAddress }, tx);
  });
}
