import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authMiddleware } from '../middlewares/auth';
import { signProofUrl, uploadDir, validateStoredProof } from '../lib/proof-files';

const router = Router();

// Ensure uploads directory exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Per-user sliding window upload rate limiter (max 20 uploads per 10 minutes)
const uploadTimestamps = new Map<string, number[]>();
const UPLOAD_WINDOW_MS = 10 * 60 * 1000;
const UPLOAD_MAX_PER_WINDOW = 20;

const uploadRateLimit = (req: any, res: any, next: any) => {
  const key = req.user?.userId || req.ip || 'unknown';
  const now = Date.now();
  const recent = (uploadTimestamps.get(key) || []).filter((ts) => now - ts < UPLOAD_WINDOW_MS);
  if (recent.length >= UPLOAD_MAX_PER_WINDOW) {
    return res.status(429).json({ error: 'Too many file uploads. Please wait a few minutes before uploading again.' });
  }
  recent.push(now);
  uploadTimestamps.set(key, recent);
  next();
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname).toLowerCase());
  }
});

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.heic', '.heif']);
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/heic',
  'image/heif'
]);

export const uploadProofFile = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(Object.assign(new Error('Only PDF, JPG, PNG, and HEIC files are allowed (max 5MB).'), { status: 400 }));
    }
    cb(null, true);
  }
}).single('file');

router.use(authMiddleware);

export function getUploadedFileUrl(req: import('express').Request, filename: string) {
  const host = req.get('host');
  const proto = req.protocol || 'http';
  const baseUrl = process.env.PUBLIC_API_URL || (host ? `${proto}://${host}` : 'http://localhost:3000');
  return `${baseUrl.replace(/\/$/, '')}/uploads/${filename}`;
}

router.post('/', uploadRateLimit, uploadProofFile, async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const rawUrl = getUploadedFileUrl(req, req.file.filename);
  try {
    await validateStoredProof(rawUrl);
    res.json({ url: rawUrl, signed_url: signProofUrl(rawUrl), filename: req.file.filename });
  } catch (error) {
    await fs.promises.unlink(req.file.path).catch(() => {});
    next(error);
  }
});

export default router;
