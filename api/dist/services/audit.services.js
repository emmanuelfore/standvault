"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditService = void 0;
const db_1 = require("../db");
class AuditService {
    static async logChange(userId, action, entityType, entityId, details, ipAddress = null) {
        try {
            return await db_1.prisma.audit_log.create({
                data: {
                    user_id: userId,
                    action,
                    entity_type: entityType,
                    entity_id: entityId,
                    details,
                    ip_address: ipAddress
                }
            });
        }
        catch (e) {
            console.error('Audit Log Error', e);
            // Suppress throwing to avoid breaking main transaction, or reconsider based on strictness.
            // Usually audit logs should be part of the transaction, but that requires passing `tx` down.
            // For MVP we just fire and forget if outside tx.
        }
    }
    static async getLogs(projectId, filters) {
        const buyers = await db_1.prisma.buyers.findMany({
            where: { id: filters.entity_id, stand: { project_id: projectId } },
            select: { id: true },
        });
        const scope = [
            { entity_type: 'PROJECT', entity_id: projectId },
            { entity_type: 'BUYER', entity_id: { in: buyers.map(({ id }) => id) } },
        ];
        return await db_1.prisma.audit_log.findMany({
            where: {
                OR: scope,
                action: filters.action,
                entity_id: filters.entity_id,
                entity_type: filters.entity_type,
                user_id: filters.user_id,
                created_at: { gte: filters.startDate, lte: filters.endDate },
            },
            orderBy: { created_at: 'desc' },
            include: { user: { select: { email: true } } },
            take: filters.limit,
        });
    }
    static async deleteLog() {
        // Should be rejected by trigger. Also blocked at API.
        throw { status: 409, message: 'Audit logs cannot be deleted or modified.' };
    }
}
exports.AuditService = AuditService;
