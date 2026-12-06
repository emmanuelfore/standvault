"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.LedgerService = void 0;
const client_1 = require("@prisma/client");
const db_1 = require("../db");
const reconciliation_services_1 = require("./reconciliation.services");
const schedule_services_1 = require("./schedule.services");
const safe_selects_1 = require("../lib/safe-selects");
const proof_files_1 = require("../lib/proof-files");
const Decimal = client_1.Prisma.Decimal;
class LedgerService {
    static async attachPaymentProof(projectId, entryId, fileUrl, adminId) {
        const proof = await db_1.prisma.$transaction(async (tx) => {
            const [locked] = await tx.$queryRaw `
        SELECT entry.id FROM ledger_entries AS entry
        JOIN buyers ON buyers.id = entry.buyer_id
        JOIN stands ON stands.id = buyers.stand_id
        WHERE entry.id = ${entryId} AND entry.entry_type = 'PAYMENT' AND stands.project_id = ${projectId}
        FOR UPDATE OF entry
      `;
            if (!locked)
                throw { status: 404, message: 'Payment not found in this project.' };
            const payment = await tx.ledger_entries.findUniqueOrThrow({
                where: { id: locked.id },
                include: { pop_submissions: { select: { id: true }, take: 1 } },
            });
            if (payment.pop_submissions.length)
                throw { status: 409, message: 'This payment already has a proof attached.' };
            const created = await tx.pop_submissions.create({
                data: {
                    buyer_id: payment.buyer_id,
                    ledger_entry_id: payment.id,
                    file_url: fileUrl,
                    amount: payment.amount,
                    payment_date: payment.effective_date,
                    payment_method: payment.payment_method,
                    reference_number: payment.reference,
                    allocation_type: payment.allocation_type,
                    allocation_target_id: payment.allocation_target_id,
                    status: 'APPROVED',
                },
            });
            await tx.audit_log.create({
                data: {
                    user_id: adminId,
                    action: 'PAYMENT_PROOF_ATTACHED',
                    entity_type: 'BUYER',
                    entity_id: payment.buyer_id,
                    details: { project_id: projectId, ledger_entry_id: payment.id, proof_id: created.id },
                },
            });
            return created;
        }, { timeout: 20000 });
        return (0, proof_files_1.signPopRecord)(proof);
    }
    static async addPayment(buyerId, data, userId) {
        const { amount, description, effective_date, file_url, reference } = data;
        const buyer = await db_1.prisma.buyers.findUnique({
            where: { id: buyerId },
            include: { stand: true }
        });
        if (data.allocation_type === 'FEE' && data.allocation_target_id) {
            const fee = await db_1.prisma.ledger_entries.findFirst({
                where: { id: data.allocation_target_id, buyer_id: buyerId, entry_type: { in: ['FEE', 'PENALTY'] } },
                select: { id: true },
            });
            if (!fee)
                throw { status: 404, message: 'Fee not found for this buyer' };
        }
        if (file_url) {
            await (0, proof_files_1.validateStoredProof)(file_url);
        }
        let requiresApproval = false;
        let warning = null;
        if (buyer) {
            const isBackdated = await reconciliation_services_1.ReconciliationService.isBackdatedClosed(buyer.stand.project_id, new Date(effective_date));
            if (isBackdated) {
                requiresApproval = true;
                warning = 'Warning: Effective date falls within a closed reconciliation period. Approval required.';
            }
        }
        const entry = await db_1.prisma.ledger_entries.create({
            data: {
                buyer: { connect: { id: buyerId } },
                amount,
                entry_type: 'PAYMENT',
                description: description || 'Payment received',
                effective_date: new Date(effective_date),
                is_verified: !requiresApproval,
                allocation_type: data.allocation_type || 'STAND',
                allocation_target_id: data.allocation_target_id,
                payment_method: data.payment_method,
                reference,
                ...(userId && { creator: { connect: { id: userId } } })
            }
        });
        if (file_url) {
            await db_1.prisma.pop_submissions.create({
                data: {
                    buyer_id: buyerId,
                    file_url,
                    amount,
                    payment_date: new Date(effective_date),
                    status: requiresApproval ? 'PENDING' : 'APPROVED',
                    payment_method: data.payment_method,
                    reference_number: reference,
                    allocation_type: data.allocation_type || 'STAND',
                    allocation_target_id: data.allocation_target_id,
                    ledger_entry_id: entry.id
                }
            });
        }
        if (!requiresApproval) {
            Promise.resolve().then(() => __importStar(require('./milestone.services'))).then((m) => m.MilestoneService.evaluatePaymentMilestones(buyerId))
                .catch((err) => console.error('Milestone evaluation failed:', err));
            if (typeof db_1.prisma.instalment_schedules?.findFirst === 'function') {
                await schedule_services_1.ScheduleService.recalculateAllocations(buyerId);
            }
        }
        return { entry, requires_approval: requiresApproval, warning };
    }
    static async listProjectPayments(projectId, filters) {
        const { name, stand_number, start_date, end_date, payment_method, allocation_type } = filters;
        const where = {
            entry_type: 'PAYMENT',
            buyer: {
                stand: { project_id: projectId }
            }
        };
        if (name) {
            where.buyer = {
                ...where.buyer,
                OR: [
                    { first_name: { contains: name, mode: 'insensitive' } },
                    { last_name: { contains: name, mode: 'insensitive' } }
                ]
            };
        }
        if (stand_number) {
            where.buyer = {
                ...where.buyer,
                stand: {
                    ...where.buyer.stand,
                    stand_number: { contains: stand_number, mode: 'insensitive' }
                }
            };
        }
        if (start_date || end_date) {
            where.effective_date = {};
            if (start_date)
                where.effective_date.gte = new Date(start_date);
            if (end_date)
                where.effective_date.lte = new Date(end_date);
        }
        if (payment_method) {
            where.payment_method = payment_method;
        }
        if (allocation_type) {
            where.allocation_type = allocation_type;
        }
        const entries = await db_1.prisma.ledger_entries.findMany({
            where,
            orderBy: { effective_date: 'desc' },
            include: {
                buyer: {
                    include: {
                        stand: true,
                        user: { select: safe_selects_1.safeUserSelect }
                    }
                },
                pop_submissions: true,
                creator: { select: safe_selects_1.safeUserSelect }
            }
        });
        return entries.map((entry) => ({
            ...entry,
            pop_submissions: entry.pop_submissions.map((pop) => (0, proof_files_1.signPopRecord)(pop)),
        }));
    }
    static async listProjectCharges(projectId, filters) {
        const { name, stand_number, start_date, end_date } = filters;
        const where = {
            entry_type: { in: ['FEE', 'PENALTY'] },
            buyer: {
                stand: { project_id: projectId }
            }
        };
        if (name) {
            where.buyer = {
                ...where.buyer,
                OR: [
                    { first_name: { contains: name, mode: 'insensitive' } },
                    { last_name: { contains: name, mode: 'insensitive' } }
                ]
            };
        }
        if (stand_number) {
            where.buyer = {
                ...where.buyer,
                stand: {
                    ...where.buyer.stand,
                    stand_number: { contains: stand_number, mode: 'insensitive' }
                }
            };
        }
        if (start_date || end_date) {
            where.effective_date = {};
            if (start_date)
                where.effective_date.gte = new Date(start_date);
            if (end_date)
                where.effective_date.lte = new Date(end_date);
        }
        return await db_1.prisma.ledger_entries.findMany({
            where,
            orderBy: { effective_date: 'desc' },
            include: {
                buyer: {
                    include: {
                        stand: true,
                        user: { select: safe_selects_1.safeUserSelect }
                    }
                },
                creator: { select: safe_selects_1.safeUserSelect }
            }
        });
    }
    static async getLedger(buyerId) {
        const entries = await db_1.prisma.ledger_entries.findMany({
            where: { buyer_id: buyerId },
            orderBy: { effective_date: 'asc' },
            include: { pop_submissions: true }
        });
        return entries.map((entry) => ({
            ...entry,
            pop_submissions: entry.pop_submissions.map((pop) => (0, proof_files_1.signPopRecord)(pop)),
        }));
    }
    static async addReversal(buyerId, data, userId) {
        const { amount, description, effective_date, reverses_id } = data;
        if (!description || description.trim() === '') {
            throw { status: 400, message: 'Reversal reason/description cannot be empty' };
        }
        const reversalAmount = new Decimal(amount);
        if (reversalAmount.lessThanOrEqualTo(0)) {
            throw { status: 400, message: 'Reversal amount must be greater than zero' };
        }
        const entry = await db_1.prisma.$transaction(async (tx) => {
            if (typeof tx.$queryRaw === 'function') {
                await tx.$queryRaw `SELECT id FROM ledger_entries WHERE id = ${reverses_id} AND buyer_id = ${buyerId} FOR UPDATE`;
            }
            const entryToReverse = await tx.ledger_entries.findUnique({ where: { id: reverses_id, buyer_id: buyerId } });
            if (!entryToReverse) {
                throw { status: 404, message: 'Ledger entry to reverse not found' };
            }
            if (entryToReverse.entry_type && entryToReverse.entry_type !== 'PAYMENT') {
                throw { status: 400, message: 'Only verified payment entries can be reversed' };
            }
            if (entryToReverse.is_verified === false) {
                throw { status: 400, message: 'Unverified entries cannot be reversed' };
            }
            if (entryToReverse.amount !== undefined && typeof tx.ledger_entries.findMany === 'function') {
                const existingReversals = await tx.ledger_entries.findMany({
                    where: { buyer_id: buyerId, entry_type: 'REVERSAL', reverses_id, is_verified: true },
                    select: { amount: true },
                });
                const alreadyReversed = existingReversals.reduce((sum, r) => sum.add(r.amount), new Decimal(0));
                const remainingReversible = new Decimal(entryToReverse.amount).sub(alreadyReversed);
                if (reversalAmount.greaterThan(remainingReversible)) {
                    throw {
                        status: 400,
                        message: `Reversal amount exceeds remaining reversible amount (${remainingReversible.toString()}).`,
                    };
                }
            }
            if (typeof tx.buyers?.findUnique === 'function') {
                const buyer = await tx.buyers.findUnique({
                    where: { id: buyerId },
                    include: { stand: true },
                });
                if (buyer?.stand?.project_id) {
                    const isClosed = await reconciliation_services_1.ReconciliationService.isBackdatedClosed(buyer.stand.project_id, new Date(effective_date));
                    if (isClosed) {
                        throw { status: 409, message: 'Cannot post a reversal into a closed reconciliation period.' };
                    }
                }
            }
            const created = await tx.ledger_entries.create({
                data: {
                    buyer: { connect: { id: buyerId } },
                    amount,
                    entry_type: 'REVERSAL',
                    description,
                    effective_date: new Date(effective_date),
                    is_verified: true,
                    reverses_id,
                    allocation_type: entryToReverse.allocation_type || 'STAND',
                    allocation_target_id: entryToReverse.allocation_target_id ?? null,
                    ...(userId && { creator: { connect: { id: userId } } })
                }
            });
            if (typeof tx.instalment_schedules?.findFirst === 'function') {
                await schedule_services_1.ScheduleService.recalculateAllocations(buyerId, tx);
            }
            return created;
        });
        return entry;
    }
    static async addCharge(buyerId, data, userId) {
        const { amount, description, effective_date } = data;
        const entry = await db_1.prisma.ledger_entries.create({
            data: {
                buyer: { connect: { id: buyerId } },
                amount,
                entry_type: 'FEE',
                description: description || 'Additional Fee',
                effective_date: new Date(effective_date),
                is_verified: true,
                ...(userId && { creator: { connect: { id: userId } } })
            }
        });
        await db_1.prisma.notifications.create({
            data: {
                buyer_id: buyerId,
                title: 'New Fee Added',
                message: `A new fee of ${amount} was added to your ledger: ${description}`,
                type: 'FEE_ADDED'
            }
        });
        return entry;
    }
    static async addBulkCharge(projectId, data, userId) {
        const { amount, description, effective_date } = data;
        const activeBuyers = await db_1.prisma.buyers.findMany({
            where: { stand: { project_id: projectId } }
        });
        if (activeBuyers.length > 0) {
            await db_1.prisma.ledger_entries.createMany({
                data: activeBuyers.map((buyer) => ({
                    buyer_id: buyer.id,
                    amount,
                    entry_type: 'FEE',
                    description: description || 'Bulk Additional Fee',
                    effective_date: new Date(effective_date),
                    created_by: userId,
                    is_verified: true
                }))
            });
            await db_1.prisma.notifications.createMany({
                data: activeBuyers.map((buyer) => ({
                    buyer_id: buyer.id,
                    title: 'New Fee Added',
                    message: `A new fee of ${amount} was added to your ledger: ${description}`,
                    type: 'FEE_ADDED'
                }))
            });
        }
        return { count: activeBuyers.length };
    }
    static async deletePayment() {
        throw { status: 409, message: 'Verified ledger entries cannot be deleted. Use a Reversal instead.' };
    }
}
exports.LedgerService = LedgerService;
