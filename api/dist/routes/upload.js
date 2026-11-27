"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const auth_1 = require("../middlewares/auth");
const router = (0, express_1.Router)();
// Ensure uploads directory exists
const uploadDir = path_1.default.join(__dirname, '../../uploads');
if (!fs_1.default.existsSync(uploadDir)) {
    fs_1.default.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer_1.default.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path_1.default.extname(file.originalname));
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
const upload = (0, multer_1.default)({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    fileFilter: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname).toLowerCase();
        // Block executable / markup uploads (stored-XSS vectors) and anything
        // outside the receipt formats the UI advertises (PDF, JPG, PNG).
        if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
            return cb(new Error('Only PDF, JPG, PNG, and HEIC files are allowed (max 5MB).'));
        }
        cb(null, true);
    }
});
router.use(auth_1.authMiddleware);
router.post('/', upload.single('file'), (req, res) => {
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
exports.default = router;
