import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import authRoutes from './routes/auth';
import projectRoutes from './routes/projects';
import buyerRoutes from './routes/buyers';
import popRoutes from './routes/pop';
import documentsRoutes from './routes/documents';
import notificationsRoutes from './routes/notifications';
import migrationRoutes from './routes/migration';
import uploadRoutes from './routes/upload';
import adminUserRoutes from './routes/admin-users';
import ownerRoutes from './routes/owner';
import path from 'node:path';
import { uploadDir, verifyProofSignature } from './lib/proof-files';
import { authMiddleware } from './middlewares/auth';

const app: Express = express();

// Trust a single reverse proxy (nginx) so req.protocol/host reflect the
// public URL when building absolute links (e.g. uploaded proof URLs).
app.set('trust proxy', 1);

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  if (req.method === 'POST' && !req.path.startsWith('/auth/') && req.body && typeof req.body === 'object') {
    // Never log credentials / PII: redact sensitive keys.
    const redacted = { ...req.body };
    for (const key of ['password', 'confirmPassword', 'newPassword', 'token', 'refreshToken', 'access_token', 'refresh_token']) {
      if (key in redacted) (redacted as any)[key] = '[REDACTED]';
    }
    console.log('Body:', JSON.stringify(redacted, null, 2));
  }
  next();
});
app.get('/uploads/:filename', (req: Request, res: Response, next: NextFunction) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!filename || filename !== req.params.filename || !/^file-\d+-\d+\.(pdf|jpe?g|png|heic|heif)$/i.test(filename)) {
    return res.status(400).json({ error: 'Invalid proof filename' });
  }

  const sendFile = () => {
    const resolved = path.resolve(uploadDir, filename);
    if (!resolved.startsWith(uploadDir + path.sep)) {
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

  if (verifyProofSignature(filename, req.query.exp, req.query.sig)) {
    return sendFile();
  }

  if (req.headers.authorization?.startsWith('Bearer ')) {
    return authMiddleware(req, res, () => sendFile());
  }

  return res.status(401).json({ error: 'Authentication or valid signed URL required' });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/auth', authRoutes);
app.use('/projects', projectRoutes);
app.use('/buyers', buyerRoutes);
app.use('/pop', popRoutes);
app.use('/documents', documentsRoutes);
app.use('/notifications', notificationsRoutes);
app.use('/migration', migrationRoutes);
app.use('/upload', uploadRoutes);
app.use('/admin-users', adminUserRoutes);
app.use('/owner', ownerRoutes);

// Unknown routes -> JSON 404 (instead of Express default HTML)
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found' });
});

// Generic error handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  // Zod validation errors -> 400 (many routes call schema.parse directly)
  if (err?.name === 'ZodError' || err?.constructor?.name === 'ZodError') {
    const issues = Array.isArray(err.issues) ? err.issues : [];
    return res.status(400).json({
      error: 'Invalid input',
      details: issues.map((i: any) => `${(i.path || []).join('.')}: ${i.message}`.replace(/^: /, ''))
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
  if (err.stack) console.error(err.stack);
  console.error('--- ERROR END ---');
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    details: err.code || undefined
  });
});

export default app;
