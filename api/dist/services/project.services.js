"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectService = void 0;
const db_1 = require("../db");
const client_1 = require("@prisma/client");
const buildDateFilter = (startDate, endDate) => {
    const filter = {};
    if (startDate && !Number.isNaN(startDate.getTime()))
        filter.gte = startDate;
    if (endDate && !Number.isNaN(endDate.getTime())) {
        const inclusiveEnd = new Date(endDate);
        inclusiveEnd.setHours(23, 59, 59, 999);
        filter.lte = inclusiveEnd;
    }
    return Object.keys(filter).length ? filter : undefined;
};
class ProjectService {
    static async createProject(data) {
        const { name, config } = data;
        return await db_1.prisma.$transaction(async (tx) => {
            const project = await tx.projects.create({
                data: { name }
            });
            const projectConfig = await tx.project_configs.create({
                data: {
                    project_id: project.id,
                    version: 1,
                    currency: config.currency,
                    deposit_pct: new client_1.Prisma.Decimal(config.deposit_pct),
                    deposit_amount: config.deposit_amount ? new client_1.Prisma.Decimal(config.deposit_amount) : null,
                    deposit_type: config.deposit_type || 'PERCENTAGE',
                    instalments_max: config.instalments_max,
                    interest_rate: new client_1.Prisma.Decimal(config.interest_rate),
                    penalty_rate: new client_1.Prisma.Decimal(config.penalty_rate)
                }
            });
            return { project, projectConfig };
        }, {
            timeout: 30000 // Increased timeout for slow environments
        });
    }
    static async getProject(id) {
        return await db_1.prisma.projects.findUnique({
            where: { id },
            include: { configs: { orderBy: { version: 'desc' }, take: 1 } }
        });
    }
    static async updateProjectConfig(id, newConfigData) {
        return await db_1.prisma.$transaction(async (tx) => {
            const latestConfig = await tx.project_configs.findFirst({
                where: { project_id: id },
                orderBy: { version: 'desc' }
            });
            if (!latestConfig) {
                throw { status: 404, message: 'Project config not found' };
            }
            // Snapshot logic: Always create a new version of the config, do not mutate existing
            const newVersion = latestConfig.version + 1;
            const newConfig = await tx.project_configs.create({
                data: {
                    project_id: id,
                    version: newVersion,
                    currency: newConfigData.currency ?? latestConfig.currency,
                    deposit_pct: newConfigData.deposit_pct !== undefined ? new client_1.Prisma.Decimal(newConfigData.deposit_pct) : latestConfig.deposit_pct,
                    deposit_amount: newConfigData.deposit_amount !== undefined ? new client_1.Prisma.Decimal(newConfigData.deposit_amount) : latestConfig.deposit_amount,
                    deposit_type: newConfigData.deposit_type ?? latestConfig.deposit_type,
                    instalments_max: newConfigData.instalments_max ?? latestConfig.instalments_max,
                    interest_rate: newConfigData.interest_rate !== undefined ? new client_1.Prisma.Decimal(newConfigData.interest_rate) : latestConfig.interest_rate,
                    penalty_rate: newConfigData.penalty_rate !== undefined ? new client_1.Prisma.Decimal(newConfigData.penalty_rate) : latestConfig.penalty_rate
                }
            });
            return newConfig;
        }, {
            timeout: 10000
        });
    }
    static async assignAdmin(projectId, userId) {
        return await db_1.prisma.project_admin_assignments.create({
            data: {
                project_id: projectId,
                user_id: userId
            }
        });
    }
    static async createStand(projectId, data) {
        return await db_1.prisma.stands.create({
            data: {
                project_id: projectId,
                stand_number: data.stand_number,
                size_sqm: data.size_sqm,
                price_per_sqm: data.price_per_sqm,
                status: data.status || client_1.StandStatus.AVAILABLE
            }
        });
    }
    static async getStands(projectId, statusFilter) {
        const where = { project_id: projectId };
        if (statusFilter) {
            where.status = statusFilter;
        }
        return await db_1.prisma.stands.findMany({ where });
    }
    static async updateStand(projectId, standId, status) {
        const existing = await db_1.prisma.stands.findFirst({
            where: { id: standId, project_id: projectId },
            include: { buyers: { select: { id: true }, take: 1 } }
        });
        if (!existing) {
            throw { status: 404, message: 'Stand not found in this project.' };
        }
        if (status === client_1.StandStatus.AVAILABLE && (existing.status === client_1.StandStatus.ALLOCATED || existing.buyers.length > 0)) {
            throw {
                status: 409,
                message: 'Cannot release an allocated stand back to AVAILABLE while a buyer is assigned to it.'
            };
        }
        return await db_1.prisma.stands.update({
            where: { id: standId, project_id: projectId },
            data: { status }
        });
    }
    static async createStands(projectId, stands) {
        return await db_1.prisma.stands.createMany({
            data: stands.map(s => ({
                project_id: projectId,
                stand_number: s.stand_number,
                size_sqm: new client_1.Prisma.Decimal(s.size_sqm),
                price_per_sqm: new client_1.Prisma.Decimal(s.price_per_sqm),
                status: s.status || client_1.StandStatus.AVAILABLE
            }))
        });
    }
    static async listProjects(userId, role) {
        if (role === 'SYSTEM_ADMIN') {
            const projects = await db_1.prisma.projects.findMany({
                include: {
                    configs: { orderBy: { version: 'desc' }, take: 1 },
                    _count: { select: { stands: true } }
                }
            });
            return projects.map((project) => ({ ...project, project_role: 'SYSTEM_ADMIN' }));
        }
        const assignments = await db_1.prisma.project_admin_assignments.findMany({
            where: { user_id: userId },
            include: {
                project: {
                    include: {
                        configs: { orderBy: { version: 'desc' }, take: 1 },
                        _count: { select: { stands: true } }
                    }
                }
            }
        });
        return assignments.map((a) => ({ ...a.project, project_role: a.role }));
    }
    static async getDashboardData(projectId, dateRange = {}) {
        const currentDateFilter = buildDateFilter(dateRange.startDate, dateRange.endDate);
        const currentStart = currentDateFilter?.gte;
        const currentEnd = currentDateFilter?.lte;
        const previousStart = currentStart && currentEnd
            ? new Date(currentStart.getTime() - (currentEnd.getTime() - currentStart.getTime()) - 1)
            : undefined;
        const previousEnd = currentStart && currentEnd
            ? new Date(currentStart.getTime() - 1)
            : undefined;
        const previousDateFilter = buildDateFilter(previousStart, previousEnd);
        const totalBuyers = await db_1.prisma.buyers.count({
            where: {
                stand: { project_id: projectId },
                ...(currentDateFilter ? { created_at: currentDateFilter } : {})
            }
        });
        const pendingPoP = await db_1.prisma.pop_submissions.count({
            where: {
                buyer: { stand: { project_id: projectId } },
                status: 'PENDING',
                ...(currentDateFilter ? { created_at: currentDateFilter } : {})
            }
        });
        // 1. Lightning-fast payload retrieval using strict SELECT instead of INCLUDE
        // This reduces the DB wire transfer size by up to 90%, entirely fixing the Memory/Network bottleneck
        const buyersWithStands = await db_1.prisma.buyers.findMany({
            where: { stand: { project_id: projectId } },
            select: {
                id: true,
                first_name: true,
                last_name: true,
                created_at: true,
                stand: { select: { size_sqm: true, price_per_sqm: true } },
                deposit_amount: true,
                config: { select: { deposit_pct: true, deposit_type: true, deposit_amount: true } },
                schedules: {
                    where: { status: 'ACTIVE' },
                    select: {
                        id: true,
                        periods: { select: { due_date: true, interest_expected: true, total_expected: true } }
                    }
                },
                ledger_entries: {
                    select: {
                        id: true,
                        amount: true,
                        entry_type: true,
                        effective_date: true,
                        created_at: true,
                        is_verified: true,
                        allocation_type: true
                    }
                }
            }
        });
        // 2. Initialize our accumulators
        let totalStandValue = 0;
        let totalInterest = 0;
        let totalFeesAndPenalties = 0;
        let totalPayments = 0;
        let totalReversals = 0;
        let monthlyTarget = 0;
        let monthlyCollected = 0;
        let monthPaymentsSum = 0;
        let monthReversalsSum = 0;
        let prevPaymentsSum = 0;
        let prevReversalsSum = 0;
        let prevChargesAgg = 0;
        let prevBuyers = 0;
        const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1, 0, 0, 0, 0);
        const endOfMonth = new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() + 1, 0, 23, 59, 59, 999);
        const periodStart = currentStart || startOfMonth;
        const periodEnd = currentEnd || endOfMonth;
        const comparisonStart = previousStart || new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() - 1, 1);
        const comparisonEnd = previousEnd || new Date(startOfMonth.getTime() - 1);
        const agedDebtCategories = { 'Current': 0, '30 Days': 0, '60 Days': 0, '90+ Days': 0 };
        const now = new Date();
        // Arrays to manually group chart data and recent activity
        const monthlyCollectionsMap = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        const recentActivityPool = [];
        const monthBoundaries = Array.from({ length: 6 }, (_, i) => {
            const mStart = new Date(startOfMonth.getFullYear(), startOfMonth.getMonth() - i, 1, 0, 0, 0, 0);
            const mEnd = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 0, 23, 59, 59, 999);
            return { mStart, mEnd };
        });
        // 3. Process EVERYTHING in-memory in one highly optimised loop
        let cumulativePaymentsBeforePeriod = 0;
        let cumulativeChargesBeforePeriod = 0;
        for (const b of buyersWithStands) {
            if (b.created_at >= comparisonStart && b.created_at <= comparisonEnd)
                prevBuyers++;
            const standPrincipal = Number(b.stand?.size_sqm || 0) * Number(b.stand?.price_per_sqm || 0);
            totalStandValue += standPrincipal;
            const depositAmount = b.deposit_amount !== null && b.deposit_amount !== undefined
                ? Number(b.deposit_amount)
                : b.config?.deposit_type === 'FIXED' && b.config?.deposit_amount !== null && b.config?.deposit_amount !== undefined
                    ? Number(b.config.deposit_amount)
                    : standPrincipal * (Number(b.config?.deposit_pct || 0) / 100);
            // Schedule Data processing
            let expectedByNow = depositAmount;
            let perPeriod = 0;
            const schedule = b.schedules[0];
            if (schedule) {
                for (const period of schedule.periods) {
                    totalInterest += Number(period.interest_expected || 0);
                    const pDate = new Date(period.due_date);
                    // Monthly Target
                    if (pDate >= periodStart && pDate <= periodEnd) {
                        monthlyTarget += Number(period.total_expected || 0);
                    }
                    // Arrears calculations
                    if (pDate <= now) {
                        expectedByNow += Number(period.total_expected || 0);
                    }
                }
                if (schedule.periods.length > 0)
                    perPeriod = Number(schedule.periods[0].total_expected);
            }
            // Ledger Data processing
            let pool = 0;
            for (const entry of b.ledger_entries) {
                const amt = Number(entry.amount || 0);
                const eDate = new Date(entry.effective_date);
                const cDate = new Date(entry.created_at);
                const isInSelectedPeriod = eDate >= periodStart && eDate <= periodEnd;
                if ((entry.entry_type === 'PAYMENT' || entry.entry_type === 'FEE' || entry.entry_type === 'PENALTY') && isInSelectedPeriod) {
                    recentActivityPool.push({
                        id: entry.id,
                        buyer: `${b.first_name} ${b.last_name}`,
                        type: entry.entry_type === 'PAYMENT' ? 'payment' : 'fee',
                        amount: amt,
                        date: entry.created_at
                    });
                }
                if (!entry.is_verified)
                    continue;
                if (entry.entry_type === 'PAYMENT') {
                    totalPayments += amt;
                    if (!entry.allocation_type || entry.allocation_type === 'STAND')
                        pool += amt;
                    if (eDate >= periodStart && eDate <= periodEnd)
                        monthPaymentsSum += amt;
                    if (eDate >= comparisonStart && eDate <= comparisonEnd)
                        prevPaymentsSum += amt;
                    if (eDate <= comparisonEnd)
                        cumulativePaymentsBeforePeriod += amt;
                    // Historic 6-month array mapping using pre-calculated boundaries
                    for (let i = 5; i >= 0; i--) {
                        if (eDate >= monthBoundaries[i].mStart && eDate <= monthBoundaries[i].mEnd) {
                            monthlyCollectionsMap[i] += amt;
                        }
                    }
                }
                else if (entry.entry_type === 'REVERSAL') {
                    totalReversals += amt;
                    if (!entry.allocation_type || entry.allocation_type === 'STAND')
                        pool -= amt;
                    if (eDate >= periodStart && eDate <= periodEnd)
                        monthReversalsSum += amt;
                    if (eDate >= comparisonStart && eDate <= comparisonEnd)
                        prevReversalsSum += amt;
                    if (eDate <= comparisonEnd)
                        cumulativePaymentsBeforePeriod -= amt;
                    for (let i = 5; i >= 0; i--) {
                        if (eDate >= monthBoundaries[i].mStart && eDate <= monthBoundaries[i].mEnd) {
                            monthlyCollectionsMap[i] -= amt;
                        }
                    }
                }
                else if (entry.entry_type === 'FEE' || entry.entry_type === 'PENALTY' || entry.entry_type === 'CHARGE') {
                    totalFeesAndPenalties += amt;
                    if (cDate >= comparisonStart && cDate <= comparisonEnd)
                        prevChargesAgg += amt;
                    if (cDate <= comparisonEnd)
                        cumulativeChargesBeforePeriod += amt;
                }
            }
            // Calculate Aged Debt for this buyer
            const arrears = expectedByNow - pool;
            if (arrears <= 0) {
                agedDebtCategories['Current']++;
            }
            else {
                if (perPeriod === 0)
                    agedDebtCategories['90+ Days']++;
                else if (arrears <= perPeriod)
                    agedDebtCategories['30 Days']++;
                else if (arrears <= perPeriod * 2)
                    agedDebtCategories['60 Days']++;
                else
                    agedDebtCategories['90+ Days']++;
            }
        }
        const netPayments = totalPayments - totalReversals;
        const periodNetPayments = monthPaymentsSum - monthReversalsSum;
        const currentCollected = currentDateFilter ? periodNetPayments : netPayments;
        const totalContractValue = totalStandValue + totalInterest;
        monthlyCollected = periodNetPayments;
        const collectionProgress = monthlyTarget === 0 ? 100 : Math.min(100, Math.round((monthlyCollected / monthlyTarget) * 100));
        // Calculate trends (compare period-to-period consistently)
        const prevPayments = prevPaymentsSum - prevReversalsSum;
        const paymentTrend = prevPayments === 0 ? 0 : Math.round(((periodNetPayments - prevPayments) / prevPayments) * 100);
        const buyerTrend = prevBuyers === 0 ? 0 : Math.round(((totalBuyers - prevBuyers) / prevBuyers) * 100);
        const prevOutstandingValue = Math.max(0, (totalStandValue + totalInterest + cumulativeChargesBeforePeriod) - cumulativePaymentsBeforePeriod);
        const currentOutstanding = (totalContractValue + totalFeesAndPenalties) - netPayments;
        const outstandingTrend = prevOutstandingValue === 0 ? 0 : Math.round(((currentOutstanding - prevOutstandingValue) / prevOutstandingValue) * 100);
        // Dynamic Chart Data: Monthly Collections Compilation (using rollover-safe monthBoundaries)
        const monthlyCollections = [];
        for (let i = 5; i >= 0; i--) {
            const { mStart } = monthBoundaries[i];
            monthlyCollections.push({
                name: mStart.toLocaleString('default', { month: 'short' }),
                amount: Math.max(0, monthlyCollectionsMap[i])
            });
        }
        // Pending PoP Trend & Recent Pops
        const prevPendingPoP = await db_1.prisma.pop_submissions.count({
            where: {
                buyer: { stand: { project_id: projectId } },
                status: 'PENDING',
                ...(previousDateFilter ? { created_at: previousDateFilter } : { created_at: { lt: startOfMonth } })
            }
        });
        const popTrend = prevPendingPoP === 0 ? 0 : Math.round(((pendingPoP - prevPendingPoP) / prevPendingPoP) * 100);
        const recentPoPs = await db_1.prisma.pop_submissions.findMany({
            where: {
                buyer: { stand: { project_id: projectId } },
                ...(currentDateFilter ? { created_at: currentDateFilter } : {})
            },
            orderBy: { created_at: 'desc' }, take: 10, include: { buyer: true }
        });
        for (const p of recentPoPs) {
            recentActivityPool.push({
                id: p.id,
                buyer: `${p.buyer.first_name} ${p.buyer.last_name}`,
                type: 'pop',
                amount: Number(p.amount),
                date: p.created_at
            });
        }
        const recentActivity = recentActivityPool
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, 10); // Dynamic Chart Data: Aged Debt Distribution
        const agedDebtDistribution = Object.entries(agedDebtCategories).map(([name, value]) => ({ name, value }));
        return {
            totalBuyers,
            totalBuyersTrend: buyerTrend >= 0 ? `+${buyerTrend}%` : `${buyerTrend}%`,
            totalCollected: currentCollected,
            totalCollectedTrend: paymentTrend >= 0 ? `+${paymentTrend}%` : `${paymentTrend}%`,
            totalOutstanding: Math.max(0, currentOutstanding),
            totalOutstandingTrend: outstandingTrend >= 0 ? `+${outstandingTrend}%` : `${outstandingTrend}%`,
            pendingPoP,
            pendingPoPTrend: popTrend >= 0 ? `+${popTrend}%` : `${popTrend}%`,
            recentActivity,
            monthlyTarget,
            collectionProgress,
            monthlyCollections,
            agedDebtDistribution
        };
    }
}
exports.ProjectService = ProjectService;
