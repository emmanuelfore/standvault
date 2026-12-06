"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const auth_1 = require("../middlewares/auth");
const document_services_1 = require("../services/document.services");
const rbac_1 = require("../middlewares/rbac");
const router = (0, express_1.Router)();
router.use(auth_1.authMiddleware);
router.get('/:doc_id/versions', (0, rbac_1.requireRole)(['SYSTEM_ADMIN', 'PROJECT_ADMIN']), rbac_1.requireDocumentProjectAccess, async (req, res, next) => {
    try {
        const id = zod_1.z.string().min(1).parse(req.params.doc_id);
        const versions = await document_services_1.DocumentService.listVersions(id);
        res.json(versions);
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
