import { AppError } from '../utils/http.js';
import { logger } from '../utils/logger.js';

export const notFound = (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Resource not found'));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let { status, code, message, details } = err;
  if (err.type === 'entity.parse.failed') [status, code, message] = [400, 'BAD_JSON', 'Request body is not valid JSON'];
  else if (err.type === 'entity.too.large') [status, code, message] = [413, 'PAYLOAD_TOO_LARGE', 'Request is too large'];
  else if (err.code === 'P2002') [status, code, message, details] = [409, 'DUPLICATE', 'A record with these details already exists', undefined];
  else if (err.name === 'MulterError') [status, code, message] = [400, 'BAD_UPLOAD', err.message];
  else if (!(err instanceof AppError)) {
    logger.error(err.message, { stack: err.stack, path: req.path });
    [status, code, message, details] = [500, 'INTERNAL_ERROR', 'Something went wrong', undefined];
  }
  res.status(status).json({ success: false, error: { code, message, details } });
}
