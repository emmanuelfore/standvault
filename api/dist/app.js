"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const auth_1 = __importDefault(require("./routes/auth"));
const projects_1 = __importDefault(require("./routes/projects"));
const buyers_1 = __importDefault(require("./routes/buyers"));
const pop_1 = __importDefault(require("./routes/pop"));
const documents_1 = __importDefault(require("./routes/documents"));
const notifications_1 = __importDefault(require("./routes/notifications"));
const migration_1 = __importDefault(require("./routes/migration"));
const upload_1 = __importDefault(require("./routes/upload"));
const admin_users_1 = __importDefault(require("./routes/admin-users"));
const owner_1 = __importDefault(require("./routes/owner"));
const node_path_1 = __importDefault(require("node:path"));
const proof_files_1 = require("./lib/proof-files");
const auth_2 = require("./middlewares/auth");
const app = (0, express_1.default)();
// Trust a single reverse proxy (nginx) so req.protocol/host reflect the
// public URL when building absolute links (e.g. uploaded proof URLs).
app.set('trust proxy', 1);
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    if (req.method === 'POST' && !req.path.startsWith('/auth/') && req.body && typeof req.body === 'object') {
        // Never log credentials / PII: redact sensitive keys.
        const redacted = { ...req.body };
        for (const key of ['password', 'confirmPassword', 'newPassword', 'token', 'refreshToken', 'access_token', 'refresh_token']) {
            if (key in redacted)
                redacted[key] = '[REDACTED]';
        }
        console.log('Body:', JSON.stringify(redacted, null, 2));
    }
    next();
});
app.get('/uploads/:filename', (req, res, next) => {
    const filename = node_path_1.default.basename(String(req.params.filename || ''));
    if (!filename || filename !== req.params.filename || !/^file-\d+-\d+\.(pdf|jpe?g|png|heic|heif)$/i.test(filename)) {
        return res.status(400).json({ error: 'Invalid proof filename' });
    }
    const sendFile = () => {
        const resolved = node_path_1.default.resolve(proof_files_1.uploadDir, filename);
        if (!resolved.startsWith(proof_files_1.uploadDir + node_path_1.default.sep)) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.sendFile(resolved, (err) => {
            if (err && !res.headersSent) {
                res.status(404).json({ error: 'Proof file not found' });
            }
        });
    };
    if ((0, proof_files_1.verifyProofSignature)(filename, req.query.exp, req.query.sig)) {
        return sendFile();
    }
    if (req.headers.authorization?.startsWith('Bearer ')) {
        return (0, auth_2.authMiddleware)(req, res, () => sendFile());
    }
    return res.status(401).json({ error: 'Authentication or valid signed URL required' });
});
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
app.use('/auth', auth_1.default);
app.use('/projects', projects_1.default);
app.use('/buyers', buyers_1.default);
app.use('/pop', pop_1.default);
app.use('/documents', documents_1.default);
app.use('/notifications', notifications_1.default);
app.use('/migration', migration_1.default);
app.use('/upload', upload_1.default);
app.use('/admin-users', admin_users_1.default);
app.use('/owner', owner_1.default);
// Unknown routes -> JSON 404 (instead of Express default HTML)
app.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
});
// Generic error handler
app.use((err, req, res, next) => {
    // Zod validation errors -> 400 (many routes call schema.parse directly)
    if (err?.name === 'ZodError' || err?.constructor?.name === 'ZodError') {
        const issues = Array.isArray(err.issues) ? err.issues : [];
        return res.status(400).json({
            error: 'Invalid input',
            details: issues.map((i) => `${(i.path || []).join('.')}: ${i.message}`.replace(/^: /, ''))
        });
    }
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        return res.status(400).json({ error: 'Invalid JSON body' });
    }
    if (err?.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'The maximum upload size is 5 MB.' });
    }
    console.error('--- ERROR START ---');
    console.error(err);
    if (err.stack)
        console.error(err.stack);
    console.error('--- ERROR END ---');
    res.status(err.status || 500).json({
        error: err.message || 'Internal Server Error',
        details: err.code || undefined
    });
});
exports.default = app;
