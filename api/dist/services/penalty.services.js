"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PenaltyService = void 0;
const db_1 = require("../db");
const schedule_services_1 = require("./schedule.services");
const client_1 = require("@prisma/client");
const Decimal = client_1.Prisma.Decimal;
class PenaltyService {
    static async calculatePenalty(buyerId) {
        const schedule = await schedule_services_1.ScheduleService.getSchedule(buyerId);
        if (!schedule)
            return null;
        const buyer = await db_1.prisma.buyers.findUnique({
            where: { id: buyerId },
            include: { config: true }
        });
        if (!buyer || !buyer.config)
            return null;
        const balance = await schedule_services_1.ScheduleService.getBalance(buyerId);
        if (!balance.arrearsAmount.greaterThan(0)) {
            return { status: 'NO_PENALTY_APPLICABLE' };
        }
        const now = new Date();
        const gracePeriodMs = 5 * 24 * 60 * 60 * 1000;
        let hasOverduePastGrace = false;
        let periodOverdue = 0;
        for (const period of schedule.periods) {
            if (period.status === 'PAID')
                continue;
            if (period.due_date > now)
                continue;
            const graceEnd = new Date(period.due_date.getTime() + gracePeriodMs);
            if (now > graceEnd) {
                hasOverduePastGrace = true;
                periodOverdue = period.period_number;
                break;
            }
        }
        if (!hasOverduePastGrace) {
            return { status: 'NO_PENALTY_APPLICABLE' };
        }
        if (typeof db_1.prisma.penalty_calculations.findFirst === 'function') {
            const existing = await db_1.prisma.penalty_calculations.findFirst({
                where: {
                    buyer_id: buyerId,
                    period_overdue: periodOverdue,
                    status: { in: ['PENDING_REVIEW', 'APPROVED'] },
                },
            });
            if (existing) {
                return existing;
            }
        }
        const penaltyRate = new Decimal(buyer.config.penalty_rate).div(100);
        const penaltyAmount = balance.arrearsAmount.mul(penaltyRate);
        const calculation = await db_1.prisma.penalty_calculations.create({
            data: {
                buyer_id: buyerId,
                calculated_amount: penaltyAmount,
                period_overdue: periodOverdue,
                status: 'PENDING_REVIEW',
                reason: 'Automated Arrears Penalty'
            }
        });
        return calculation;
    }
    static async approvePenalty(calculationId, userId, buyerId) {
        return await db_1.prisma.$transaction(async (tx) => {
            const filter = {
                id: calculationId,
                ...(buyerId ? { buyer_id: buyerId } : {}),
            };
            const calc = await tx.penalty_calculations.findUnique({ where: filter });
            if (!calc) {
                throw { status: 404, message: 'Pending penalty calculation not found' };
            }
            if (calc.status !== 'PENDING_REVIEW') {
                throw { status: 409, message: 'This penalty calculation has already been reviewed.' };
            }
            if (typeof tx.penalty_calculations.updateMany === 'function') {
                const claimed = await tx.penalty_calculations.updateMany({
                    where: { ...filter, status: 'PENDING_REVIEW' },
                    data: { status: 'APPROVED' }
                });
                if (claimed.count === 0) {
                    throw { status: 409, message: 'This penalty calculation has already been reviewed.' };
                }
            }
            else {
                await tx.penalty_calculations.update({
                    where: filter,
                    data: { status: 'APPROVED' }
                });
            }
            return await tx.ledger_entries.create({
                data: {
                    buyer_id: calc.buyer_id,
                    amount: calc.calculated_amount,
                    entry_type: 'PENALTY',
                    description: `Automated Arrears Penalty for Period ${calc.period_overdue}`,
                    effective_date: new Date(),
                    created_by: userId,
                    is_verified: true
                }
            });
        });
    }
}
exports.PenaltyService = PenaltyService;
