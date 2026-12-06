"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadProofFile = void 0;
exports.getUploadedFileUrl = getUploadedFileUrl;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const auth_1 = require("../middlewares/auth");
const proof_files_1 = require("../lib/proof-files");
const router = (0, express_1.Router)();
// Ensure uploads directory exists
if (!fs_1.default.existsSync(proof_files_1.uploadDir)) {
    fs_1.default.mkdirSync(proof_files_1.uploadDir, { recursive: true });
}
// Per-user sliding window upload rate limiter (max 20 uploads per 10 minutes)
const uploadTimestamps = new Map();
const UPLOAD_WINDOW_MS = 10 * 60 * 1000;
const UPLOAD_MAX_PER_WINDOW = 20;
const uploadRateLimit = (req, res, next) => {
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
const storage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, proof_files_1.uploadDir);
    },
    filename: (_req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path_1.default.extname(file.originalname).toLowerCase());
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
exports.uploadProofFile = (0, multer_1.default)({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
            return cb(Object.assign(new Error('Only PDF, JPG, PNG, and HEIC files are allowed (max 5MB).'), { status: 400 }));
        }
        cb(null, true);
    }
}).single('file');
router.use(auth_1.authMiddleware);
function getUploadedFileUrl(req, filename) {
    const host = req.get('host');
    const proto = req.protocol || 'http';
    const baseUrl = process.env.PUBLIC_API_URL || (host ? `${proto}://${host}` : 'http://localhost:3000');
    return `${baseUrl.replace(/\/$/, '')}/uploads/${filename}`;
}
router.post('/', uploadRateLimit, exports.uploadProofFile, async (req, res, next) => {
    if (!req.file)
        return res.status(400).json({ error: 'No file uploaded' });
    const rawUrl = getUploadedFileUrl(req, req.file.filename);
    try {
        await (0, proof_files_1.validateStoredProof)(rawUrl);
        res.json({ url: rawUrl, signed_url: (0, proof_files_1.signProofUrl)(rawUrl), filename: req.file.filename });
    }
    catch (error) {
        await fs_1.default.promises.unlink(req.file.path).catch(() => { });
        next(error);
    }
});
exports.default = router;
