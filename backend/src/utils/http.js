export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

export const ok = (res, data = null, meta = {}, status = 200) => res.status(status).json({ success: true, data, meta });
