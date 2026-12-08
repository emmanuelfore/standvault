"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const rbac_1 = require("../middlewares/rbac");
const pop_services_1 = require("../services/pop.services");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware, (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']));
router.use('/:submission_id', rbac_1.requireProofProjectAccess);
router.post('/:submission_id/approve', (0, rbac_1.requireProjectPermission)('pop:review'), async (req, res, next) => {
    try {
        const updated = await pop_services_1.PopService.approvePop(req.params.submission_id, req.user.userId);
        res.json(updated);
    }
    catch (err) {
        next(err);
    }
});
router.get('/:submission_id/proof-status', async (req, res, next) => {
    try {
        const submission = await pop_services_1.PopService.getSubmission(req.params.submission_id);
        await pop_services_1.PopService.validateProofFile(submission.file_url);
        res.json({ ok: true });
    }
    catch (err) {
        next(err);
    }
});
router.post('/:submission_id/reject', (0, rbac_1.requireProjectPermission)('pop:review'), async (req, res, next) => {
    try {
        const schema = zod_1.z.object({ reason: zod_1.z.string().min(1) });
        const parsed = schema.parse(req.body);
        const updated = await pop_services_1.PopService.rejectPop(req.params.submission_id, parsed.reason);
        res.json(updated);
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
