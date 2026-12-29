import multer from 'multer';

// Files are held in memory and checked by content before anything is stored.
export const singleFile = (maxBytes) => multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1, fields: 0 } }).single('file');
