import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth';
import { requireProjectIsolation, requireProjectPermission, requireRole } from '../middlewares/rbac';
import { MigrationService } from '../services/migration.services';
import { z } from 'zod';
import multer from 'multer';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB cap: unbounded in-memory uploads are a DoS vector
  fileFilter: (_req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    const mime = file.mimetype || '';
    const looksXlsx =
      name.endsWith('.xlsx') ||
      mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (!looksXlsx) {
      return cb(Object.assign(new Error('Only .xlsx migration workbooks are accepted.'), { status: 400 }) as any);
    }
    cb(null, true);
  }
});

const router = Router();

router.use(authMiddleware);
router.use(requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']));

const importSchema = z.object({
  project_id: z.string(),
  stands_csv: z.string().optional(),
  purchasers_csv: z.string().optional(),
  ledger_csv: z.string().optional()
});

router.get('/template', (req, res) => {
  const buffer = MigrationService.generateTemplate();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="migration_template.xlsx"');
  res.send(buffer);
});

router.post('/validate', requireProjectIsolation, requireProjectPermission('migration:manage'), async (req, res, next) => {
  try {
    const parsed = importSchema.parse(req.body);
    const report = await MigrationService.validateStructuredImport(parsed);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

router.post('/upload', upload.single('file'), requireProjectIsolation, requireProjectPermission('migration:manage'), async (req: any, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const projectId = req.body.project_id;
    if (!projectId) {
      return res.status(400).json({ error: 'project_id is required' });
    }

    const data = MigrationService.processExcelFile(req.file.buffer);
    const report = await MigrationService.validateStructuredImport({
      ...data,
      project_id: projectId
    });
    res.json(report);
  } catch (err) {
    next(err);
  }
});

const httpUrlSchema = z.url({ protocol: /^https?$/ });

router.post('/commit', requireProjectIsolation, requireProjectPermission('migration:manage'), async (req: any, res, next) => {
  try {
    const schema = importSchema.extend({
      invite_base_url: httpUrlSchema.optional(),
      send_invites: z.boolean().optional()
    });
    const parsed = schema.parse(req.body);
    const result = await MigrationService.commitStructuredImport(parsed, req.user.userId, {
      inviteBaseUrl: parsed.invite_base_url,
      sendInvites: parsed.send_invites === true
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/commit-upload', upload.single('file'), requireProjectIsolation, requireProjectPermission('migration:manage'), async (req: any, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const projectId = req.body.project_id;
    const rawInviteBaseUrl = req.body.invite_base_url;
    if (!projectId) {
      return res.status(400).json({ error: 'project_id is required' });
    }
    if (rawInviteBaseUrl !== undefined) {
      const urlCheck = httpUrlSchema.safeParse(rawInviteBaseUrl);
      if (!urlCheck.success) {
        return res.status(400).json({ error: 'invite_base_url must be a valid HTTP(S) URL' });
      }
    }
    const inviteBaseUrl: string | undefined = rawInviteBaseUrl;

    const data = MigrationService.processExcelFile(req.file.buffer);
    const sendInvites = String(req.body.send_invites ?? '').toLowerCase() === 'true';
    const result = await MigrationService.commitStructuredImport(
      {
        ...data,
        project_id: projectId
      },
      req.user.userId,
      {
        inviteBaseUrl,
        sendInvites
      }
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/invitations', requireProjectIsolation, requireProjectPermission('migration:manage'), async (req, res, next) => {
  try {
    const schema = z.object({
      project_id: z.string(),
      emails: z.array(z.string().email()).min(1),
      invite_base_url: httpUrlSchema
    });
    const parsed = schema.parse(req.body);
    const result = await MigrationService.createInvitationLinks(parsed.project_id, parsed.emails, parsed.invite_base_url);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
