import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import { DocumentService } from '../services/document.services';
import { requireDocumentProjectAccess, requireRole } from '../middlewares/rbac';

const router = Router();

router.use(authMiddleware);

router.get('/:doc_id/versions', requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), requireDocumentProjectAccess, async (req, res, next) => {
  try {
    const id = z.string().min(1).parse(req.params.doc_id);
    const versions = await DocumentService.listVersions(id);
    res.json(versions);
  } catch (err) {
    next(err);
  }
});

export default router;
