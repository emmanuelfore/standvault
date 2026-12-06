"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.preventBuyerFinancialMutation = exports.requireDocumentProjectAccess = exports.requireProofProjectAccess = exports.requireProjectIsolation = exports.requireBuyerIsolation = exports.requireRole = void 0;
const db_1 = require("../db");
const requireRole = (allowedRoles) => {
    return async (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            await logUnauthorizedAccess(req, 'ROLE_RESTRICTION');
            return res.status(403).json({ message: 'Forbidden' });
        }
        next();
    };
};
exports.requireRole = requireRole;
const assignedBuyerScope = (userId) => ({
    stand: { project: { admins: { some: { user_id: userId } } } },
});
async function denyAccess(req, res, reason) {
    await logUnauthorizedAccess(req, reason);
    res.status(403).json({ message: 'Forbidden' });
}
const requireBuyerIsolation = async (req, res, next) => {
    const buyerId = req.params.buyer_id;
    if (typeof buyerId !== 'string' || !buyerId) {
        res.status(400).json({ message: 'buyer_id is required' });
        return;
    }
    const user = req.user;
    if (user?.role === 'SYSTEM_ADMIN' || (user?.role === 'BUYER' && user.buyerId === buyerId))
        return next();
    if (user?.role === 'PROJECT_ADMIN' && await db_1.prisma.buyers.findFirst({
        where: { id: buyerId, ...assignedBuyerScope(user.userId) },
        select: { id: true },
    }))
        return next();
    await denyAccess(req, res, 'BUYER_ISOLATION');
};
exports.requireBuyerIsolation = requireBuyerIsolation;
const requireProjectIsolation = async (req, res, next) => {
    const projectId = req.params.id || req.params.project_id || req.body?.project_id;
    if (typeof projectId !== 'string' || !projectId) {
        res.status(400).json({ message: 'project_id is required' });
        return;
    }
    const user = req.user;
    if (user?.role === 'SYSTEM_ADMIN')
        return next();
    if (user?.role === 'PROJECT_ADMIN' && await db_1.prisma.project_admin_assignments.findUnique({
        where: { project_id_user_id: { project_id: projectId, user_id: user.userId } },
        select: { project_id: true },
    }))
        return next();
    await denyAccess(req, res, 'PROJECT_ISOLATION');
};
exports.requireProjectIsolation = requireProjectIsolation;
const requireProofProjectAccess = async (req, res, next) => {
    const user = req.user;
    if (user?.role === 'SYSTEM_ADMIN')
        return next();
    const id = req.params.submission_id;
    if (user?.role === 'PROJECT_ADMIN' && typeof id === 'string' && id && await db_1.prisma.pop_submissions.findFirst({
        where: { id, buyer: assignedBuyerScope(user.userId) },
        select: { id: true },
    }))
        return next();
    await denyAccess(req, res, 'PROJECT_ISOLATION');
};
exports.requireProofProjectAccess = requireProofProjectAccess;
const requireDocumentProjectAccess = async (req, res, next) => {
    const user = req.user;
    if (user?.role === 'SYSTEM_ADMIN')
        return next();
    const id = req.params.doc_id;
    if (user?.role === 'PROJECT_ADMIN' && typeof id === 'string' && id && await db_1.prisma.documents.findFirst({
        where: { id, buyer: assignedBuyerScope(user.userId) },
        select: { id: true },
    }))
        return next();
    await denyAccess(req, res, 'PROJECT_ISOLATION');
};
exports.requireDocumentProjectAccess = requireDocumentProjectAccess;
const preventBuyerFinancialMutation = async (req, res, next) => {
    if (req.user.role === 'BUYER' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        // If route implies financial mutation
        const path = req.originalUrl || req.url;
        if (path.includes('/ledger') || path.includes('/charges') || path.includes('/penalty') || path.includes('/pop/')) {
            // exception for PoP upload ?
            if (path.includes('/pop') && req.method === 'POST' && !path.includes('/approve') && !path.includes('/reject')) {
                return next(); // Buyer can submit PoP
            }
            await logUnauthorizedAccess(req, 'FINANCIAL_MUTATION_RESTRICTION');
            return res.status(403).json({ message: 'Forbidden' });
        }
    }
    next();
};
exports.preventBuyerFinancialMutation = preventBuyerFinancialMutation;
// 3.5 Implement audit log write on every 403 response
const logUnauthorizedAccess = async (req, reason) => {
    try {
        await db_1.prisma.audit_log.create({
            data: {
                user_id: req.user?.userId || null,
                action: 'UNAUTHORIZED_ACCESS',
                entity_type: 'ROUTE',
                entity_id: req.originalUrl || req.url,
                details: { reason, method: req.method },
                ip_address: req.ip || null,
            }
        });
    }
    catch (error) {
        console.error('Failed to write audit log for unauthorized access', error);
    }
};
