import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from './http.js';

const KINDS = [
  { ext: '.jpg', type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { ext: '.png', type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { ext: '.pdf', type: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] },
];

export const filePath = (folder, name) => path.resolve(env.UPLOAD_DIR, folder, name);
/** Sends a stored file. Only the part below the upload folder is checked for dot names. */
export const sendStored = (res, file) => res.sendFile(path.relative(path.resolve(env.UPLOAD_DIR), file), { root: path.resolve(env.UPLOAD_DIR) });
export const fileType = (name) => KINDS.find((k) => name.endsWith(k.ext))?.type;
export const removeFile = (folder, name) => unlink(filePath(folder, name)).catch(() => {});

/** The content decides the type; the client's file name and MIME type are ignored. */
export async function storeFile(file, folder, allowed) {
  if (!file) throw new AppError(400, 'BAD_UPLOAD', 'Choose a file');
  const kind = KINDS.find((k) => allowed.includes(k.ext) && k.bytes.every((b, i) => file.buffer[i] === b));
  if (!kind) throw new AppError(400, 'BAD_UPLOAD', `Only ${allowed.join(', ')} files are accepted`);
  const name = `${randomUUID()}${kind.ext}`;
  await mkdir(filePath(folder, ''), { recursive: true });
  await writeFile(filePath(folder, name), file.buffer);
  return name;
}
