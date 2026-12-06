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
exports.PopService = void 0;
const db_1 = require("../db");
const client_1 = require("@prisma/client");
const schedule_services_1 = require("./schedule.services");
const reconciliation_services_1 = require("./reconciliation.services");
const proof_files_1 = require("../lib/proof-files");
const safe_selects_1 = require("../lib/safe-selects");
class PopService {
    static validateProofFile = proof_files_1.validateStoredProof;
    static async submitPop(buyerId, data) {
        console.log(`[PopService] Submitting PoP for buyer: ${buyerId}`, data);
        const { amount, payment_date, file_url, payment_method, reference_number, notes, allocation_type, allocation_target_id } = data;
        const normalizedAllocationType = allocation_type === 'FEE' ? 'FEE' : 'STAND';
        let normalizedTargetId = null;
        if (normalizedAllocationType === 'FEE') {
            if (!allocation_target_id) {
                throw { status: 400, message: 'Please select which fee this payment is for.' };
            }
            const fee = await db_1.prisma.ledger_entries.findFirst({
                where: {
                    id: allocation_target_id,
                    buyer_id: buyerId,
                    is_verified: true,
                    entry_type: { in: ['FEE', 'PENALTY'] },
                },
                select: { id: true },
            });
            if (!fee) {
                throw { status: 404, message: 'Selected fee was not found on your account.' };
            }
            normalizedTargetId = fee.id;
        }
        try {
            const submission = await db_1.prisma.pop_submissions.create({
                data: {
                    buyer_id: buyerId,
                    amount,
                    payment_date: new Date(payment_date),
                    file_url,
                    payment_method,
                    reference_number,
                    notes,
                    allocation_type: normalizedAllocationType,
                    allocation_target_id: normalizedTargetId,
                    status: client_1.PopStatus.PENDING
                }
            });
            console.log(`[PopService] Submission created: ${submission.id}`);
            return (0, proof_files_1.signPopRecord)(submission);
        }
        catch (error) {
            console.error(`[PopService] Error creating submission:`, error);
            throw error;
        }
    }
    static async getSubmission(submissionId) {
        const submission = await db_1.prisma.pop_submissions.findUnique({ where: { id: submissionId } });
        if (!submission)
            throw { status: 404, message: 'Submission not found' };
        return submission;
    }
    static async listBuyerSubmissions(buyerId) {
        const rows = await db_1.prisma.pop_submissions.findMany({
            where: { buyer_id: buyerId },
            orderBy: { created_at: 'desc' }
        });
        return rows.map((row) => (0, proof_files_1.signPopRecord)(row));
    }
    static async listQueue(projectId) {
        const submissions = await db_1.prisma.pop_submissions.findMany({
            where: {
                status: client_1.PopStatus.PENDING,
                buyer: { stand: { project_id: projectId } }
            },
            include: {
                buyer: {
                    include: {
                        stand: true,
                        user: { select: safe_selects_1.safeUserSelect },
                        pop_submissions: {
                            where: { status: client_1.PopStatus.REJECTED },
                            select: { id: true }
                        }
                    }
                }
            }
        });
        return submissions.map((sub) => ({
            ...(0, proof_files_1.signPopRecord)(sub),
            rejection_count: sub.buyer.pop_submissions.length
        }));
    }
    static async approvePop(submissionId, userId) {
        const submissionToValidate = await db_1.prisma.pop_submissions.findUnique({
            where: { id: submissionId },
            include: { buyer: { include: { stand: { select: { project_id: true } } } } },
        });
        if (!submissionToValidate)
            throw { status: 404, message: 'Submission not found' };
        if (submissionToValidate.status !== client_1.PopStatus.PENDING)
            throw { status: 400, message: 'Only PENDING submissions can be approved' };
        await this.validateProofFile(submissionToValidate.file_url);
        const projectId = submissionToValidate.buyer?.stand?.project_id;
        if (projectId && typeof db_1.prisma.reconciliation_periods?.findFirst === 'function') {
            const isClosed = await reconciliation_services_1.ReconciliationService.isBackdatedClosed(projectId, submissionToValidate.payment_date);
            if (isClosed) {
                throw {
                    status: 409,
                    message: 'Payment date falls within a closed reconciliation period and cannot be posted automatically.',
                };
            }
        }
        const result = await db_1.prisma.$transaction(async (tx) => {
            const submission = await tx.pop_submissions.findUnique({ where: { id: submissionId } });
            if (!submission)
                throw { status: 404, message: 'Submission not found' };
            const normalizedAllocationType = submission.allocation_type === 'FEE' ? 'FEE' : 'STAND';
            let normalizedTargetId = null;
            if (normalizedAllocationType === 'FEE' && submission.allocation_target_id) {
                const fee = await tx.ledger_entries.findFirst({
                    where: {
                        id: submission.allocation_target_id,
                        buyer_id: submission.buyer_id,
                        entry_type: { in: ['FEE', 'PENALTY'] },
                    },
                    select: { id: true },
                });
                if (!fee)
                    throw { status: 400, message: 'Target fee for this submission no longer exists.' };
                normalizedTargetId = fee.id;
            }
            const claimed = await tx.pop_submissions.updateMany({
                where: { id: submissionId, status: client_1.PopStatus.PENDING },
                data: { status: client_1.PopStatus.APPROVED },
            });
            if (!claimed.count)
                throw { status: 409, message: 'This submission was already reviewed.' };
            const description = submission.reference_number
                ? `Proof of Payment Approved (Ref: ${submission.reference_number})`
                : 'Proof of Payment Approved';
            const ledgerEntry = await tx.ledger_entries.create({
                data: {
                    buyer_id: submission.buyer_id,
                    amount: submission.amount,
                    entry_type: 'PAYMENT',
                    description,
                    effective_date: submission.payment_date,
                    created_by: userId,
                    allocation_type: normalizedAllocationType,
                    allocation_target_id: normalizedTargetId,
                    payment_method: submission.payment_method,
                    reference: submission.reference_number,
                    is_verified: true
                }
            });
            const pop = await tx.pop_submissions.update({
                where: { id: submissionId },
                data: {
                    status: client_1.PopStatus.APPROVED,
                    ledger_entry_id: ledgerEntry.id
                }
            });
            const notif = await tx.notifications.create({
                data: {
                    buyer_id: pop.buyer_id,
                    title: 'Proof of Payment Approved',
                    message: `Your payment of ${pop.amount} has been verified and added to your ledger.`,
                    type: 'POP_APPROVED'
                }
            });
            await schedule_services_1.ScheduleService.recalculateAllocations(pop.buyer_id, tx);
            const buyer = await tx.buyers.findUnique({
                where: { id: pop.buyer_id },
                include: { stand: true, user: { select: safe_selects_1.safeUserSelect } }
            });
            return { approved: (0, proof_files_1.signPopRecord)(pop), ledgerEntry, notif, buyer };
        }, { maxWait: 10000, timeout: 30000 });
        void Promise.resolve().then(() => __importStar(require('./milestone.services'))).then(({ MilestoneService }) => MilestoneService.evaluatePaymentMilestones(result.approved.buyer_id))
            .catch((error) => console.error('Milestone evaluation failed:', error));
        return result;
    }
    static async rejectPop(submissionId, reason) {
        return await db_1.prisma.$transaction(async (tx) => {
            const submission = await tx.pop_submissions.findUnique({ where: { id: submissionId } });
            if (!submission)
                throw { status: 404, message: 'Submission not found' };
            const rejected = await tx.pop_submissions.updateMany({
                where: { id: submissionId, status: client_1.PopStatus.PENDING },
                data: { status: client_1.PopStatus.REJECTED, rejection_reason: reason },
            });
            if (!rejected.count)
                throw { status: 409, message: 'This submission was already reviewed.' };
            const updated = await tx.pop_submissions.findUniqueOrThrow({ where: { id: submissionId } });
            await tx.notifications.create({
                data: {
                    buyer_id: submission.buyer_id,
                    title: 'Proof of Payment Rejected',
                    message: `Your PoP was rejected: ${reason}`,
                    type: 'POP_REJECTED'
                }
            });
            return (0, proof_files_1.signPopRecord)(updated);
        });
    }
}
exports.PopService = PopService;
