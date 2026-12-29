// SANDBOX ONLY: no email provider has been chosen. Nothing is actually sent.
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const outbox = []; // read by tests

export async function sendPasswordReset(email, link) {
  if (env.NODE_ENV === 'production') {
    logger.error('Password reset requested but no email provider is configured. No email was sent.');
    return;
  }
  if (env.NODE_ENV === 'test') outbox.push({ email, link });
  logger.warn(`[SANDBOX EMAIL - not sent] Password reset for ${email}: ${link}`);
}
