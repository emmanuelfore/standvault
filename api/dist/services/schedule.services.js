"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScheduleService = void 0;
exports.computeRequiredDeposit = computeRequiredDeposit;
const db_1 = require("../db");
const client_1 = require("@prisma/client");
const Decimal = client_1.Prisma.Decimal;
function addMonthsClamped(baseDate, monthsToAdd) {
    const year = baseDate.getUTCFullYear();
    const month = baseDate.getUTCMonth();
    const day = baseDate.getUTCDate();
    const targetMonthIndex = month + monthsToAdd;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    return new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, lastDayOfTargetMonth), baseDate.getUTCHours(), baseDate.getUTCMinutes(), baseDate.getUTCSeconds(), baseDate.getUTCMilliseconds()));
}
function computeRequiredDeposit(standPrincipal, config, buyer, customDepositAmount) {
    if (customDepositAmount !== undefined && customDepositAmount !== null) {
        return new Decimal(customDepositAmount);
    }
    if (buyer?.deposit_amount !== undefined && buyer?.deposit_amount !== null) {
        return new Decimal(buyer.deposit_amount);
    }
    if (config?.deposit_type === 'FIXED' && config?.deposit_amount !== undefined && config?.deposit_amount !== null) {
        return new Decimal(config.deposit_amount);
    }
    return standPrincipal.mul(config?.deposit_pct || 0).div(100);
}
class ScheduleService {
    static async findPrimarySchedule(buyerId, txContext) {
        const tx = txContext || db_1.prisma;
        const include = {
            periods: { orderBy: { period_number: 'asc' } },
            buyer: { include: { stand: true, config: true } },
        };
        const activeSchedule = await tx.instalment_schedules.findFirst({
            where: { buyer_id: buyerId, status: client_1.ScheduleStatus.ACTIVE },
            include,
            orderBy: { version: 'desc' },
        });
        if (activeSchedule) {
            return activeSchedule;
        }
        return await tx.instalment_schedules.findFirst({
            where: { buyer_id: buyerId },
            include,
            orderBy: { created_at: 'desc' },
        });
    }
    static calculateScheduleData(config, stand, options = {}) {
        const { startDate = new Date(), customInstalments, customDepositAmount } = options;
        const principal = new Decimal(stand.size_sqm).mul(stand.price_per_sqm);
        const depositAmount = computeRequiredDeposit(principal, config, null, customDepositAmount);
        if (depositAmount.lessThan(0)) {
            throw { status: 400, message: 'Deposit amount cannot be negative.' };
        }
        if (depositAmount.greaterThan(principal)) {
            throw { status: 400, message: 'Deposit amount cannot exceed the stand price.' };
        }
        const amountToFinance = principal.sub(depositAmount);
        const numberOfInstalments = customInstalments || config.instalments_max;
        if (!Number.isInteger(numberOfInstalments) || numberOfInstalments <= 0) {
            throw { status: 400, message: 'Number of instalments must be a positive integer.' };
        }
        const interestRateDec = new Decimal(config.interest_rate || 0).div(100);
        const totalInterest = amountToFinance.mul(interestRateDec);
        const principalPerPeriod = amountToFinance.div(numberOfInstalments);
        const interestPerPeriod = totalInterest.div(numberOfInstalments);
        const periods = [];
        const baseDate = new Date(startDate);
        for (let i = 1; i <= numberOfInstalments; i++) {
            const periodDate = addMonthsClamped(baseDate, i - 1);
            periods.push({
                period_number: i,
                due_date: periodDate,
                principal_expected: principalPerPeriod,
                interest_expected: interestPerPeriod,
                total_expected: principalPerPeriod.add(interestPerPeriod),
            });
        }
        return {
            principal,
            depositAmount,
            amountToFinance,
            totalInterest,
            periods,
        };
    }
    static computeStandPool(ledgerEntries) {
        let pool = new Decimal(0);
        for (const entry of ledgerEntries) {
            const isStandAllocated = !entry.allocation_type || entry.allocation_type === 'STAND';
            if (!isStandAllocated)
                continue;
            if (entry.entry_type === 'PAYMENT') {
                pool = pool.add(entry.amount);
            }
            else if (entry.entry_type === 'REVERSAL') {
                pool = pool.sub(entry.amount);
            }
        }
        return pool;
    }
    static allocatePeriodsFromLedger(periods, ledgerEntries, depositRequired = new Decimal(0)) {
        const pool = this.computeStandPool(ledgerEntries);
        let remainingPool = pool.sub(depositRequired);
        return periods.map((period) => {
            let allocated = new Decimal(0);
            let status = 'UNPAID';
            if (remainingPool.greaterThanOrEqualTo(period.total_expected)) {
                allocated = period.total_expected;
                remainingPool = remainingPool.sub(period.total_expected);
                status = 'PAID';
            }
            else if (remainingPool.greaterThan(0)) {
                allocated = remainingPool;
                remainingPool = new Decimal(0);
                status = 'PARTIAL';
            }
            return {
                ...period,
                paid_amount: allocated,
                status,
            };
        });
    }
    static async materializeSchedule(schedule, buyerId) {
        if (!schedule) {
            return null;
        }
        const ledgerEntries = await db_1.prisma.ledger_entries.findMany({
            where: {
                buyer_id: buyerId,
                is_verified: true,
                entry_type: { in: ['PAYMENT', 'REVERSAL'] },
                OR: [
                    { allocation_type: 'STAND' },
                    { allocation_type: null },
                ],
            },
            orderBy: { effective_date: 'asc' },
        });
        const standPrincipal = schedule.buyer?.stand
            ? new Decimal(schedule.buyer.stand.size_sqm || 0).mul(schedule.buyer.stand.price_per_sqm || 0)
            : new Decimal(0);
        const depositRequired = schedule.buyer?.stand
            ? computeRequiredDeposit(standPrincipal, schedule.buyer.config, schedule.buyer)
            : new Decimal(0);
        return {
            ...schedule,
            periods: this.allocatePeriodsFromLedger(schedule.periods || [], ledgerEntries, depositRequired),
        };
    }
    static async generateSchedule(buyerId, projectConfigId, standId, options = {}, txContext) {
        const run = async (tx) => {
            if (typeof tx.$queryRaw === 'function') {
                await tx.$queryRaw `SELECT id FROM buyers WHERE id = ${buyerId} FOR UPDATE`;
            }
            const buyer = await tx.buyers.findUnique({ where: { id: buyerId } });
            if (!buyer)
                throw { status: 404, message: `Buyer with ID ${buyerId} not found` };
            const config = await tx.project_configs.findFirst({
                where: { id: projectConfigId },
                orderBy: { version: 'desc' },
            });
            const stand = await tx.stands.findUnique({ where: { id: standId } });
            if (!config || !stand)
                throw new Error('Missing config or stand');
            const { periods, depositAmount } = this.calculateScheduleData(config, stand, options);
            // Supersede any existing ACTIVE schedule before creating the new version
            if (typeof tx.instalment_schedules.updateMany === 'function') {
                await tx.instalment_schedules.updateMany({
                    where: { buyer_id: buyerId, status: client_1.ScheduleStatus.ACTIVE },
                    data: { status: client_1.ScheduleStatus.SUPERSEDED },
                });
            }
            // Persist custom deposit on the buyer record so subsequent balance calculations use it
            if (options.customDepositAmount !== undefined && typeof tx.buyers.update === 'function') {
                await tx.buyers.update({
                    where: { id: buyerId },
                    data: { deposit_amount: depositAmount },
                });
            }
            const latest = await tx.instalment_schedules.findFirst({
                where: { buyer_id: buyerId },
                orderBy: { version: 'desc' },
                select: { version: true },
            });
            const nextVersion = (latest?.version ?? 0) + 1;
            const schedule = await tx.instalment_schedules.create({
                data: {
                    buyer_id: buyerId,
                    version: nextVersion,
                    status: client_1.ScheduleStatus.ACTIVE,
                    periods: {
                        create: periods.map((p) => ({
                            period_number: p.period_number,
                            due_date: p.due_date,
                            principal_expected: p.principal_expected,
                            interest_expected: p.interest_expected,
                            total_expected: p.total_expected,
                        })),
                    },
                },
            });
            // Automatically record the deposit as PAID only if no prior initial deposit exists
            if (depositAmount.greaterThan(0) && !options.skipDepositEntry && typeof tx.ledger_entries?.create === 'function') {
                const existingDeposit = typeof tx.ledger_entries.findFirst === 'function'
                    ? await tx.ledger_entries.findFirst({
                        where: {
                            buyer_id: buyerId,
                            entry_type: 'PAYMENT',
                            description: { contains: 'Initial Deposit', mode: 'insensitive' },
                        },
                        select: { id: true },
                    })
                    : null;
                if (!existingDeposit) {
                    await tx.ledger_entries.create({
                        data: {
                            buyer_id: buyerId,
                            amount: depositAmount,
                            entry_type: 'PAYMENT',
                            description: 'Initial Deposit (Auto-recorded on plan generation)',
                            effective_date: options.depositDate || new Date(),
                            allocation_type: 'STAND',
                            is_verified: true,
                        },
                    });
                }
            }
            await this.recalculateAllocations(buyerId, tx);
            return schedule;
        };
        if (txContext)
            return run(txContext);
        if (typeof db_1.prisma.$transaction === 'function') {
            return await db_1.prisma.$transaction((tx) => run(tx), { timeout: 20000 });
        }
        return run(db_1.prisma);
    }
    static async getReadOnlySchedule(buyerId) {
        return this.materializeSchedule(await this.findPrimarySchedule(buyerId), buyerId);
    }
    static async getSchedule(buyerId) {
        const existingSchedule = await this.findPrimarySchedule(buyerId);
        if (!existingSchedule) {
            return null;
        }
        try {
            await this.recalculateAllocations(buyerId);
            const refreshedSchedule = await this.findPrimarySchedule(buyerId);
            if (!refreshedSchedule) {
                return null;
            }
            return await this.materializeSchedule(refreshedSchedule, buyerId);
        }
        catch (error) {
            console.error('Failed to recalculate schedule allocations, returning existing schedule', error);
            return await this.materializeSchedule(existingSchedule, buyerId);
        }
    }
    static async getBalance(buyerId) {
        const schedule = await this.getSchedule(buyerId);
        const ledgers = await db_1.prisma.ledger_entries.findMany({
            where: { buyer_id: buyerId, is_verified: true },
        });
        const totalPaid = this.computeStandPool(ledgers);
        let expectedByNow = new Decimal(0);
        const now = new Date();
        if (schedule) {
            if (schedule.buyer?.stand) {
                const standPrincipal = new Decimal(schedule.buyer.stand.size_sqm || 0).mul(schedule.buyer.stand.price_per_sqm || 0);
                const depositAmount = computeRequiredDeposit(standPrincipal, schedule.buyer.config, schedule.buyer);
                expectedByNow = expectedByNow.add(depositAmount);
            }
            for (const period of schedule.periods) {
                if (period.due_date <= now) {
                    expectedByNow = expectedByNow.add(period.total_expected);
                }
            }
        }
        const arrears = expectedByNow.sub(totalPaid);
        const inArrears = arrears.greaterThan(0);
        return {
            totalPaid,
            expectedToDate: expectedByNow,
            arrearsAmount: arrears.greaterThan(0) ? arrears : new Decimal(0),
            isInArrears: inArrears,
        };
    }
    static async getBalanceBreakdown(buyerId) {
        const schedule = await this.getSchedule(buyerId);
        const ledgers = await db_1.prisma.ledger_entries.findMany({
            where: { buyer_id: buyerId, is_verified: true },
        });
        let totalPaid = new Decimal(0);
        let totalAdditionalCharges = new Decimal(0);
        for (const entry of ledgers) {
            const entryType = String(entry.entry_type);
            if (entryType === 'PAYMENT') {
                totalPaid = totalPaid.add(entry.amount);
            }
            else if (entryType === 'REVERSAL') {
                totalPaid = totalPaid.sub(entry.amount);
            }
            else if (entryType === 'FEE' || entryType === 'PENALTY' || entryType === 'CHARGE') {
                totalAdditionalCharges = totalAdditionalCharges.add(entry.amount);
            }
        }
        let originalContractValue = new Decimal(0);
        if (schedule && schedule.periods) {
            const hasStand = Boolean(schedule.buyer?.stand);
            const standPrincipal = hasStand
                ? new Decimal(schedule.buyer.stand.size_sqm || 0).mul(schedule.buyer.stand.price_per_sqm || 0)
                : schedule.periods.reduce((acc, p) => acc.add(p.principal_expected ?? p.total_expected ?? 0), new Decimal(0));
            const totalInterest = schedule.periods.reduce((acc, p) => acc.add(p.interest_expected || 0), new Decimal(0));
            originalContractValue = standPrincipal.add(totalInterest);
        }
        const contractValueWithCharges = originalContractValue.add(totalAdditionalCharges);
        const remainingBalance = contractValueWithCharges.sub(totalPaid);
        return {
            original_contract_value: originalContractValue,
            total_additional_charges: totalAdditionalCharges,
            contract_value_with_charges: contractValueWithCharges,
            total_paid: totalPaid,
            remaining_balance: remainingBalance,
        };
    }
    static async initializeSchedule(buyerId, options = {}) {
        const normalizedOptions = {
            ...options,
            customDepositAmount: options.customDepositAmount !== undefined && typeof options.customDepositAmount === 'number'
                ? new Decimal(options.customDepositAmount)
                : options.customDepositAmount,
        };
        const run = async (tx) => {
            if (typeof tx.$queryRaw === 'function') {
                await tx.$queryRaw `SELECT id FROM buyers WHERE id = ${buyerId} FOR UPDATE`;
            }
            const buyer = await tx.buyers.findUnique({
                where: { id: buyerId },
                include: {
                    stand: true,
                    config: true,
                    schedules: {
                        where: { status: client_1.ScheduleStatus.ACTIVE },
                        orderBy: { created_at: 'desc' },
                        take: 1,
                    },
                },
            });
            if (!buyer)
                throw { status: 404, message: 'Buyer not found' };
            if (buyer.schedules.length > 0) {
                return buyer.schedules[0];
            }
            return await this.generateSchedule(buyerId, buyer.project_config_id, buyer.stand_id, normalizedOptions, tx);
        };
        if (typeof db_1.prisma.$transaction === 'function') {
            return await db_1.prisma.$transaction((tx) => run(tx), { timeout: 20000 });
        }
        return run(db_1.prisma);
    }
    static async recalculateAllocations(buyerId, txContext) {
        const tx = txContext || db_1.prisma;
        const ledgerAgg = await tx.ledger_entries.findMany({
            where: { buyer_id: buyerId, is_verified: true },
        });
        const pool = this.computeStandPool(ledgerAgg);
        let totalCharges = new Decimal(0);
        let feePayments = new Decimal(0);
        for (const entry of ledgerAgg) {
            const entryType = String(entry.entry_type);
            if (entryType === 'FEE' || entryType === 'PENALTY' || entryType === 'CHARGE') {
                totalCharges = totalCharges.add(entry.amount);
            }
            else if (entryType === 'PAYMENT' && entry.allocation_type === 'FEE') {
                feePayments = feePayments.add(entry.amount);
            }
            else if (entryType === 'REVERSAL' && entry.allocation_type === 'FEE') {
                feePayments = feePayments.sub(entry.amount);
            }
        }
        const unpaidCharges = totalCharges.sub(feePayments);
        const schedule = await tx.instalment_schedules.findFirst({
            where: { buyer_id: buyerId, status: client_1.ScheduleStatus.ACTIVE },
            include: {
                buyer: { include: { stand: true, config: true } },
                periods: { orderBy: { period_number: 'asc' } },
            },
            orderBy: { version: 'desc' },
        });
        if (!schedule)
            return;
        const standPrincipal = schedule.buyer?.stand
            ? new Decimal(schedule.buyer.stand.size_sqm || 0).mul(schedule.buyer.stand.price_per_sqm || 0)
            : new Decimal(0);
        const depositRequired = schedule.buyer?.stand
            ? computeRequiredDeposit(standPrincipal, schedule.buyer.config, schedule.buyer)
            : new Decimal(0);
        let remainingPool = pool.sub(depositRequired);
        let expectedToDate = depositRequired;
        const now = new Date();
        for (const period of schedule.periods) {
            let allocated = new Decimal(0);
            let status = 'UNPAID';
            if (remainingPool.greaterThanOrEqualTo(period.total_expected)) {
                allocated = period.total_expected;
                remainingPool = remainingPool.sub(period.total_expected);
                status = 'PAID';
            }
            else if (remainingPool.greaterThan(0)) {
                allocated = remainingPool;
                remainingPool = new Decimal(0);
                status = 'PARTIAL';
            }
            if (period.due_date <= now) {
                expectedToDate = expectedToDate.add(period.total_expected);
            }
            if (typeof tx.instalment_periods?.update === 'function') {
                await tx.instalment_periods.update({
                    where: { id: period.id },
                    data: {
                        paid_amount: allocated,
                        status,
                    },
                });
            }
        }
        const arrearsAmount = expectedToDate.sub(pool);
        const totalInstalmentsValue = schedule.periods.reduce((acc, p) => acc.add(p.total_expected), new Decimal(0));
        const totalStandContractValue = depositRequired.add(totalInstalmentsValue);
        let buyersPaymentStatus = 'CURRENT';
        if (pool.greaterThanOrEqualTo(totalStandContractValue) && unpaidCharges.lessThanOrEqualTo(0)) {
            buyersPaymentStatus = 'FULLY_PAID';
        }
        else if (arrearsAmount.greaterThan(0)) {
            buyersPaymentStatus = 'IN_ARREARS';
        }
        if (typeof tx.buyers?.update === 'function') {
            await tx.buyers.update({
                where: { id: buyerId },
                data: {
                    payment_status: buyersPaymentStatus,
                    arrears_status: arrearsAmount.greaterThan(0),
                },
            });
        }
        return { pool, arrearsAmount, buyersPaymentStatus };
    }
}
exports.ScheduleService = ScheduleService;
