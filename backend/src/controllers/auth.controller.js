import * as auth from '../services/auth.service.js';
import { env } from '../config/env.js';
import { ok } from '../utils/http.js';

const COOKIE = 'nexora_refresh';
const cookieOptions = { httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'strict', path: '/api/v1/auth' };

function sendSession(res, { refreshToken, refreshExpiresAt, accessToken, user }) {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions, expires: refreshExpiresAt });
  ok(res, { accessToken, user });
}

export const login = async (req, res) => sendSession(res, await auth.login(req.body, req.ip));

export const refresh = async (req, res) => sendSession(res, await auth.refresh(req.cookies[COOKIE], req.ip));

export async function logout(req, res) {
  await auth.logout(req.cookies[COOKIE], req.ip);
  res.clearCookie(COOKIE, cookieOptions);
  ok(res);
}

export const changePassword = async (req, res) => sendSession(res, await auth.changePassword(req.user.id, req.body, req.ip));

export const me = (req, res) => ok(res, req.user);

export async function forgotPassword(req, res) {
  await auth.requestPasswordReset(req.body.email, req.ip);
  ok(res, { message: 'If that account exists, a reset link has been issued' });
}

export async function resetPassword(req, res) {
  await auth.resetPassword(req.body, req.ip);
  ok(res);
}
