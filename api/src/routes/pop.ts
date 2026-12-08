import { Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../middlewares/auth';
import { requireProofProjectAccess, requireProjectPermission, requireRole } from '../middlewares/rbac';
import { PopService } from '../services/pop.services';

const router = Router();

router.use(authMiddleware, requireRole(['SYSTEM_ADMIN', 'PROJECT_ADMIN']));
router.use('/:submission_id', requireProofProjectAccess);

router.post('/:submission_id/approve', requireProjectPermission('pop:review'), async (req: any, res, next) => {
  try {
    const updated = await PopService.approvePop(req.params.submission_id, req.user.userId);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.get('/:submission_id/proof-status', async (req: any, res, next) => {
  try {
    const submission = await PopService.getSubmission(req.params.submission_id);
    await PopService.validateProofFile(submission.file_url);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/:submission_id/reject', requireProjectPermission('pop:review'), async (req, res, next) => {
  try {
    const schema = z.object({ reason: z.string().min(1) });
    const parsed = schema.parse(req.body);
    const updated = await PopService.rejectPop(req.params.submission_id, parsed.reason);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
