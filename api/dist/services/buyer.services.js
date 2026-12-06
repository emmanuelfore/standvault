"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BuyerService = void 0;
const db_1 = require("../db");
const client_1 = require("@prisma/client");
const crypto_1 = __importDefault(require("crypto"));
const supabase_1 = require("../lib/supabase");
const safe_selects_1 = require("../lib/safe-selects");
const schedule_services_1 = require("./schedule.services");
const client_2 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const validation_utils_1 = require("../utils/validation.utils");
const auth_services_1 = require("./auth.services");
class BuyerService {
    static async getLedgerTotals(buyerIds) {
        const rows = await db_1.prisma.ledger_entries.groupBy({
            by: ['buyer_id', 'entry_type'],
            where: {
                buyer_id: { in: buyerIds },
                OR: [
                    { entry_type: { in: ['FEE', 'PENALTY'] } },
                    { entry_type: { in: ['PAYMENT', 'REVERSAL'] }, is_verified: true },
                ],
            },
            _sum: { amount: true },
        });
        const totals = new Map();
        for (const row of rows) {
            const total = totals.get(row.buyer_id) ?? { charges: 0, payments: 0 };
            const amount = Number(row._sum.amount ?? 0);
            if (row.entry_type === 'PAYMENT')
                total.payments += amount;
            else if (row.entry_type === 'REVERSAL')
                total.payments -= amount;
            else
                total.charges += amount;
            totals.set(row.buyer_id, total);
        }
        return totals;
    }
    static async createBuyer(projectId, data) {
        const { stand_id, first_name, last_name, email, id_number, phone_number, allocation_date, total_contract_price, payment_plan_months, monthly_instalment, deposit_amount, legacy_customer_code } = data;
        if (!validation_utils_1.ValidationUtils.isValidEmail(email)) {
            throw { status: 400, message: 'Invalid email address format' };
        }
        if (id_number && !validation_utils_1.ValidationUtils.isValidNationalId(id_number)) {
            throw { status: 400, message: 'Invalid National ID format (Expected: 12-345678A12)' };
        }
        if (phone_number && !validation_utils_1.ValidationUtils.isValidPhoneNumber(phone_number)) {
            throw { status: 400, message: 'Invalid Phone Number format (Expected: +2637... or 07...)' };
        }
        const normalizedEmail = email.toLowerCase();
        const currentConfig = await db_1.prisma.project_configs.findFirst({
            where: { project_id: projectId },
            orderBy: { version: 'desc' }
        });
        if (!currentConfig)
            throw { status: 400, message: 'Project has no active configuration' };
        const stand = await db_1.prisma.stands.findUnique({ where: { id: stand_id } });
        if (!stand || stand.project_id !== projectId || stand.status !== client_1.StandStatus.AVAILABLE) {
            throw { status: 400, message: 'Stand is not available or does not belong to this project' };
        }
        const existingBuyerForStand = await db_1.prisma.buyers.findFirst({
            where: { stand_id },
            include: { user: true }
        });
        if (existingBuyerForStand) {
            throw {
                status: 400,
                message: `Stand ${stand.stand_number} is already allocated to ${existingBuyerForStand.first_name} ${existingBuyerForStand.last_name}.`
            };
        }
        const bId = crypto_1.default.randomUUID();
        const existingUser = await db_1.prisma.users.findUnique({ where: { email: normalizedEmail } });
        if (existingUser && existingUser.role !== client_1.UserRole.BUYER) {
            throw { status: 400, message: 'This email already belongs to a non-buyer account.' };
        }
        if (existingUser) {
            const existingBuyerProfile = await db_1.prisma.buyers.findFirst({ where: { user_id: existingUser.id } });
            if (existingBuyerProfile) {
                throw { status: 400, message: 'A purchaser account already exists for this email address.' };
            }
        }
        const claimedStand = await db_1.prisma.stands.updateMany({
            where: {
                id: stand_id,
                project_id: projectId,
                status: client_1.StandStatus.AVAILABLE
            },
            data: { status: client_1.StandStatus.ALLOCATED }
        });
        if (claimedStand.count === 0) {
            throw { status: 400, message: 'Stand is not available or does not belong to this project' };
        }
        try {
            const buyer = await db_1.prisma.$transaction(async (tx) => {
                const duplicateBuyerForStand = await tx.buyers.findFirst({
                    where: { stand_id }
                });
                if (duplicateBuyerForStand) {
                    throw {
                        status: 400,
                        message: `Stand ${stand.stand_number} is already allocated and cannot be assigned twice.`
                    };
                }
                let resolvedUser = existingUser;
                if (!resolvedUser) {
                    resolvedUser = await tx.users.create({
                        data: {
                            email: normalizedEmail,
                            role: client_1.UserRole.BUYER
                        }
                    });
                }
                return await tx.buyers.create({
                    data: {
                        id: bId,
                        user_id: resolvedUser.id,
                        stand_id,
                        project_config_id: currentConfig.id,
                        first_name,
                        last_name,
                        id_number,
                        phone_number,
                        allocation_date: allocation_date ? new Date(allocation_date) : new Date(),
                        total_contract_price: total_contract_price ? new client_2.Prisma.Decimal(total_contract_price) : null,
                        payment_plan_months: payment_plan_months ? parseInt(payment_plan_months) : null,
                        monthly_instalment: monthly_instalment ? new client_2.Prisma.Decimal(monthly_instalment) : null,
                        deposit_amount: deposit_amount ? new client_2.Prisma.Decimal(deposit_amount) : null,
                        legacy_customer_code: legacy_customer_code || null
                    }
                });
            });
            return buyer;
        }
        catch (error) {
            await db_1.prisma.stands.updateMany({
                where: {
                    id: stand_id,
                    project_id: projectId,
                    status: client_1.StandStatus.ALLOCATED
                },
                data: { status: client_1.StandStatus.AVAILABLE }
            });
            throw error;
        }
    }
    static async listProjectBuyers(projectId, filters) {
        const { name, stand_number, payment_status, arrears_status } = filters;
        const where = { stand: { project_id: projectId } };
        if (name) {
            where.OR = [
                { first_name: { contains: name, mode: 'insensitive' } },
                { last_name: { contains: name, mode: 'insensitive' } }
            ];
        }
        if (stand_number) {
            where.stand = { ...where.stand, stand_number: { contains: stand_number } };
        }
        if (arrears_status !== undefined) {
            where.arrears_status = arrears_status === 'true' || arrears_status === true;
        }
        const buyers = await db_1.prisma.buyers.findMany({
            where,
            include: { stand: true, user: { select: safe_selects_1.safeUserSelect } }
        });
        if (!buyers.length)
            return [];
        const totals = await this.getLedgerTotals(buyers.map((buyer) => buyer.id));
        const buyersWithDerivedStatus = buyers.map((buyer) => {
            const { charges, payments } = totals.get(buyer.id) ?? { charges: 0, payments: 0 };
            const standPrice = Number(buyer.stand.size_sqm) * Number(buyer.stand.price_per_sqm);
            const outstanding = standPrice + charges - payments;
            const paymentStatus = outstanding <= 0
                ? client_1.PaymentStatus.FULLY_PAID
                : buyer.arrears_status ? client_1.PaymentStatus.IN_ARREARS : client_1.PaymentStatus.CURRENT;
            return { ...buyer, payment_status: paymentStatus };
        });
        if (payment_status) {
            return buyersWithDerivedStatus.filter((buyer) => buyer.payment_status === payment_status);
        }
        return buyersWithDerivedStatus;
    }
    static async getBuyer(buyerId, options = {}) {
        const buyer = await db_1.prisma.buyers.findUnique({
            where: { id: buyerId },
            include: {
                stand: {
                    include: { project: true }
                },
                user: { select: safe_selects_1.safeUserSelect },
                config: true,
                schedules: options.includeSchedule !== false && !options.primarySchedule && {
                    orderBy: { created_at: 'desc' },
                    take: 1,
                    include: {
                        periods: { orderBy: { period_number: 'asc' } }
                    }
                }
            }
        });
        if (!buyer) {
            return null;
        }
        if (options.includeSchedule !== false && options.primarySchedule) {
            const schedule = await schedule_services_1.ScheduleService.getReadOnlySchedule(buyer.id);
            return { ...buyer, schedules: schedule ? [schedule] : [] };
        }
        if (buyer.schedules?.length) {
            const computedSchedule = await schedule_services_1.ScheduleService.materializeSchedule({ ...buyer.schedules[0], buyer }, buyer.id);
            return {
                ...buyer,
                schedules: computedSchedule ? [computedSchedule] : buyer.schedules
            };
        }
        return buyer;
    }
    static async getDashboardData(buyerId) {
        const [buyer, ledgerEntries, totals, nextPayment] = await Promise.all([
            db_1.prisma.buyers.findUnique({
                where: { id: buyerId },
                include: { stand: { include: { project: true } } },
            }),
            db_1.prisma.ledger_entries.findMany({ where: { buyer_id: buyerId }, orderBy: { created_at: 'desc' }, take: 5 }),
            this.getLedgerTotals([buyerId]),
            db_1.prisma.instalment_periods.findFirst({
                where: { schedule: { buyer_id: buyerId, status: 'ACTIVE' }, due_date: { gte: new Date() } },
                orderBy: { due_date: 'asc' },
            }),
        ]);
        if (!buyer)
            throw { status: 404, message: 'Buyer not found' };
        const { charges: totalCharges, payments: totalPaid } = totals.get(buyerId) ?? { charges: 0, payments: 0 };
        const totalPrice = Number(buyer.stand.size_sqm) * Number(buyer.stand.price_per_sqm);
        const progressPct = totalPrice > 0 ? Math.min(100, Math.max(0, Math.round((totalPaid / totalPrice) * 100))) : 0;
        return {
            first_name: buyer.first_name,
            project_name: buyer.stand.project.name,
            stand_number: buyer.stand.stand_number,
            balance_status: buyer.arrears_status ? 'ARREARS' : 'HEALTHY',
            total_price: totalPrice,
            total_paid: totalPaid,
            outstanding: Math.max(0, (totalPrice + totalCharges) - totalPaid),
            progress_pct: progressPct,
            next_payment_date: nextPayment ? nextPayment.due_date.toISOString().split('T')[0] : 'N/A',
            next_payment_amount: nextPayment ? nextPayment.total_expected.toString() : '0.00',
            recent_activity: ledgerEntries
        };
    }
    static async updateBuyerDetails(buyerId, data) {
        const { first_name, last_name, id_number, phone_number, allocation_date, total_contract_price, payment_plan_months, monthly_instalment, deposit_amount, legacy_customer_code } = data;
        return await db_1.prisma.buyers.update({
            where: { id: buyerId },
            data: {
                first_name,
                last_name,
                id_number,
                phone_number,
                allocation_date: allocation_date ? new Date(allocation_date) : undefined,
                total_contract_price: total_contract_price ? new client_2.Prisma.Decimal(total_contract_price) : undefined,
                payment_plan_months: payment_plan_months ? parseInt(payment_plan_months) : undefined,
                monthly_instalment: monthly_instalment ? new client_2.Prisma.Decimal(monthly_instalment) : undefined,
                deposit_amount: deposit_amount ? new client_2.Prisma.Decimal(deposit_amount) : undefined,
                legacy_customer_code: legacy_customer_code !== undefined ? legacy_customer_code : undefined
            }
        });
    }
    static async updateBuyerAccount(buyerId, data) {
        const buyer = await db_1.prisma.buyers.findUnique({
            where: { id: buyerId },
            include: { user: { select: safe_selects_1.safeUserSelect } }
        });
        if (!buyer) {
            throw { status: 404, message: 'Buyer not found' };
        }
        const nextEmail = data.email?.trim().toLowerCase();
        if (!nextEmail || nextEmail === buyer.user.email.toLowerCase()) {
            return buyer.user;
        }
        const existingUser = await db_1.prisma.users.findUnique({ where: { email: nextEmail } });
        if (existingUser && existingUser.id !== buyer.user_id) {
            throw { status: 400, message: 'That email address is already in use.' };
        }
        const existingAuthUser = await (0, supabase_1.findSupabaseAuthUserByEmail)(buyer.user.email);
        if (existingAuthUser) {
            const { error: updateAuthError } = await supabase_1.supabaseAdmin.auth.admin.updateUserById(existingAuthUser.id, {
                email: nextEmail
            });
            if (updateAuthError) {
                throw { status: 500, message: `Unable to update Supabase account email: ${updateAuthError.message}` };
            }
        }
        return await db_1.prisma.users.update({
            where: { id: buyer.user_id },
            data: { email: nextEmail },
            select: safe_selects_1.safeUserSelect
        });
    }
    static async listBuyerAccounts(projectId) {
        const buyersRequest = db_1.prisma.buyers.findMany({
            where: { stand: { project_id: projectId } },
            include: {
                user: true,
                stand: true
            },
            orderBy: [
                { first_name: 'asc' },
                { last_name: 'asc' }
            ]
        });
        let authUsers = new Map();
        const authLookup = (0, supabase_1.listAllSupabaseAuthUsers)()
            .then((users) => {
            authUsers = new Map(users
                .filter((user) => user.email)
                .map((user) => [user.email.toLowerCase(), user]));
        })
            .catch((error) => {
            console.error('Unexpected Supabase Auth lookup failure for buyer accounts', error);
        });
        const [buyers] = await Promise.all([buyersRequest, authLookup]);
        return buyers.map((buyer) => {
            const authUser = authUsers.get(buyer.user.email.toLowerCase());
            return {
                buyer_id: buyer.id,
                purchaser_name: `${buyer.first_name} ${buyer.last_name}`,
                email: buyer.user.email,
                stand_number: buyer.stand?.stand_number || '',
                has_local_account: Boolean(buyer.user_id),
                has_supabase_account: Boolean(authUser),
                auth_status: authUser ? (authUser.last_sign_in_at ? 'ACTIVE' : 'INVITED') : 'NOT_PROVISIONED',
                last_sign_in_at: authUser?.last_sign_in_at || null,
                created_at: buyer.created_at,
                supabase_user_id: authUser?.id || null
            };
        });
    }
    static async sendBuyerAccessEmail(projectId, buyerId) {
        const buyer = await db_1.prisma.buyers.findFirst({
            where: { id: buyerId, stand: { project_id: projectId } },
            include: { user: true }
        });
        if (!buyer) {
            throw { status: 404, message: 'Buyer not found' };
        }
        const redirectTo = process.env.BUYER_ACCESS_RESET_URL || 'https://standvault.co.zw/portal/reset-password';
        await auth_services_1.AuthService.forgotPassword(buyer.user.email, redirectTo);
        return { mode: 'reset', email: buyer.user.email };
    }
    static async updateBuyerPassword(buyerId, newPassword) {
        const buyer = await db_1.prisma.buyers.findUnique({
            where: { id: buyerId },
            include: { user: true }
        });
        if (!buyer)
            throw { status: 404, message: 'Buyer not found' };
        const newPasswordHash = await bcryptjs_1.default.hash(newPassword, 12);
        // 1. Update local database
        await db_1.prisma.users.update({
            where: { id: buyer.user_id },
            data: { password_hash: newPasswordHash, updated_at: new Date() }
        });
        // 2. Update Supabase Auth (if account exists)
        const authUser = await (0, supabase_1.findSupabaseAuthUserByEmail)(buyer.user.email);
        if (authUser) {
            const { error } = await supabase_1.supabaseAdmin.auth.admin.updateUserById(authUser.id, {
                password: newPassword,
                email_confirm: true
            });
            if (error)
                console.error('Failed to update Supabase password:', error.message);
        }
        return { message: 'Password updated successfully' };
    }
    static async deletePurchaserAccount(buyerId) {
        const buyer = await db_1.prisma.buyers.findUnique({
            where: { id: buyerId },
            include: { user: { select: safe_selects_1.safeUserSelect }, stand: true }
        });
        if (!buyer)
            throw { status: 404, message: 'Buyer not found' };
        const userId = buyer.user_id;
        const standId = buyer.stand_id;
        const email = buyer.user.email;
        const [ledgerCount, auditCount] = await Promise.all([
            db_1.prisma.ledger_entries.count({ where: { buyer_id: buyerId } }),
            db_1.prisma.audit_log.count({ where: { user_id: userId } }),
        ]);
        if (ledgerCount > 0 || auditCount > 0) {
            throw {
                status: 409,
                message: 'Cannot delete a purchaser with existing financial ledger or audit records. Ledger history is immutable.'
            };
        }
        await db_1.prisma.$transaction(async (tx) => {
            await tx.instalment_periods.deleteMany({
                where: { schedule: { buyer_id: buyerId } }
            });
            await tx.instalment_schedules.deleteMany({
                where: { buyer_id: buyerId }
            });
            await tx.document_versions.deleteMany({
                where: { document: { buyer_id: buyerId } }
            });
            await tx.documents.deleteMany({
                where: { buyer_id: buyerId }
            });
            await tx.pop_submissions.deleteMany({
                where: { buyer_id: buyerId }
            });
            await tx.milestones.deleteMany({
                where: { buyer_id: buyerId }
            });
            await tx.notifications.deleteMany({
                where: {
                    OR: [
                        { buyer_id: buyerId },
                        { user_id: userId }
                    ]
                }
            });
            await tx.penalty_calculations.deleteMany({
                where: { buyer_id: buyerId }
            });
            await tx.tokens.deleteMany({
                where: { user_id: userId }
            });
            await tx.project_admin_assignments.deleteMany({
                where: { user_id: userId }
            });
            await tx.buyers.delete({
                where: { id: buyerId }
            });
            await tx.users.delete({
                where: { id: userId }
            });
            await tx.stands.update({
                where: { id: standId },
                data: { status: client_1.StandStatus.AVAILABLE }
            });
        }, {
            timeout: 30000,
            maxWait: 5000
        });
        try {
            const authUser = await (0, supabase_1.findSupabaseAuthUserByEmail)(email);
            if (authUser) {
                const { error } = await supabase_1.supabaseAdmin.auth.admin.deleteUser(authUser.id);
                if (error)
                    console.error('Failed to delete Supabase user:', error.message);
            }
        }
        catch (err) {
            console.error('Unexpected error during Supabase sync:', err);
        }
        return { message: 'Purchaser account deleted successfully. Stand is now available.' };
    }
}
exports.BuyerService = BuyerService;
