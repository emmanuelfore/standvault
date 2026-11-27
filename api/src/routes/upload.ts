import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authMiddleware } from '../middlewares/auth';

const router = Router();

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.heic', '.heif']);
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/jpg',
  // iPhone gallery photos may arrive as HEIC; accept the upload so mobile
  // submissions don't hard-fail (admin can still download the original).
  'image/heic',
  'image/heif'
]);

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    // Block executable / markup uploads (stored-XSS vectors) and anything
    // outside the receipt formats the UI advertises (PDF, JPG, PNG).
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('Only PDF, JPG, PNG, and HEIC files are allowed (max 5MB).') as any);
    }
    cb(null, true);
  }
});

router.use(authMiddleware);

router.post('/', upload.single('file'), (req: any, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  // Build the file URL from the incoming request host, not a stale env var,
  // so stored proof links stay reachable wherever the API is deployed.
  const host = req.get('host');
  const proto = req.protocol || 'http';
  const baseUrl = host ? `${proto}://${host}` : (process.env.VITE_API_URL || 'http://localhost:3000');
  const fileUrl = `${baseUrl}/uploads/${req.file.filename}`;
  res.json({ url: fileUrl, filename: req.file.filename });
});

export default router;
