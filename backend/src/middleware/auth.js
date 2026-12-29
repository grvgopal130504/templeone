import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';
import { findUser, publicUser } from '../services/auth.service.js';

export async function authenticate(req, _res, next) {
  const unauthorised = new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue');
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorised;
  let claims;
  try {
    claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw unauthorised;
  }
  // Read the user each time so deactivation and password reset apply at once.
  const user = await findUser(claims.sub);
  if (!user?.isActive || user.tokenVersion !== claims.ver) throw unauthorised;
  req.user = publicUser(user);
  if (req.user.mustChangePassword && req.baseUrl + req.path !== '/api/v1/auth/change-password' && req.path !== '/me') {
    throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Change your temporary password first');
  }
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user?.roles.some((r) => roles.includes(r))) throw new AppError(403, 'FORBIDDEN', 'You do not have permission to do this');
  next();
};
