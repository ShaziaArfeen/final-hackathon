import multer from 'multer';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
]);

const storage = multer.memoryStorage();

export const uploadProviderDocs = multer({
  storage,
  limits: {
    fileSize: 4 * 1024 * 1024, // 4 MB per file
    files: 5
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP images or PDF documents are allowed.'));
    }
    return cb(null, true);
  }
});
