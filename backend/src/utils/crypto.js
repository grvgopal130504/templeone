import { createHash, randomBytes } from 'node:crypto';

export const randomToken = () => randomBytes(48).toString('base64url');
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
