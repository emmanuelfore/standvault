import { prisma } from '../db';
import { PaymentStatus, StandStatus, UserRole } from '@prisma/client';
import crypto from 'crypto';
import { findSupabaseAuthUserByEmail, listAllSupabaseAuthUsers, supabaseAdmin } from '../lib/supabase';
import { safeUserSelect } from '../lib/safe-selects';
import { ScheduleService } from './schedule.services';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { ValidationUtils } from '../utils/validation.utils';
import { AuthService } from './auth.services';

export class BuyerService {
  private static async getLedgerTotals(buyerIds: string[]) {
    const rows = await prisma.ledger_entries.groupBy({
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
    const totals = new Map<string, { charges: number; payments: number }>();
    for (const row of rows) {
      const total = totals.get(row.buyer_id) ?? { charges: 0, payments: 0 };
      const amount = Number(row._sum.amount ?? 0);
      if (row.entry_type === 'PAYMENT') total.payments += amount;
      else if (row.entry_type === 'REVERSAL') total.payments -= amount;
      else total.charges += amount;
      totals.set(row.buyer_id, total);
    }
    return totals;
  }

  static async createBuyer(projectId: string, data: any) {
    const { 
      stand_id, first_name, last_name, email, id_number, phone_number, allocation_date,
      total_contract_price, payment_plan_months, monthly_instalment, deposit_amount, legacy_customer_code
    } = data;

    if (!ValidationUtils.isValidEmail(email)) {
      throw { status: 400, message: 'Invalid email address format' };
    }

    if (id_number && !ValidationUtils.isValidNationalId(id_number)) {
      throw { status: 400, message: 'Invalid National ID format (Expected: 12-345678A12)' };
    }

    if (phone_number && !ValidationUtils.isValidPhoneNumber(phone_number)) {
      throw { status: 400, message: 'Invalid Phone Number format (Expected: +2637... or 07...)' };
    }

    const normalizedEmail = email.toLowerCase();

    const currentConfig = await prisma.project_configs.findFirst({
      where: { project_id: projectId },
      orderBy: { version: 'desc' }
    });

    if (!currentConfig) throw { status: 400, message: 'Project has no active configuration' };

    const stand = await prisma.stands.findUnique({ where: { id: stand_id } });
    if (!stand || stand.project_id !== projectId || stand.status !== StandStatus.AVAILABLE) {
      throw { status: 400, message: 'Stand is not available or does not belong to this project' };
    }

    const existingBuyerForStand = await prisma.buyers.findFirst({
      where: { stand_id },
      include: { user: true }
    });

    if (existingBuyerForStand) {
      throw {
        status: 400,
        message: `Stand ${stand.stand_number} is already allocated to ${existingBuyerForStand.first_name} ${existingBuyerForStand.last_name}.`
      };
    }

    const bId = crypto.randomUUID();
    const existingUser = await prisma.users.findUnique({ where: { email: normalizedEmail } });

    if (existingUser && existingUser.role !== UserRole.BUYER) {
      throw { status: 400, message: 'This email already belongs to a non-buyer account.' };
    }

    if (existingUser) {
      const existingBuyerProfile = await prisma.buyers.findFirst({ where: { user_id: existingUser.id } });
      if (existingBuyerProfile) {
        throw { status: 400, message: 'A purchaser account already exists for this email address.' };
      }
    }

    const claimedStand = await prisma.stands.updateMany({
      where: {
        id: stand_id,
        project_id: projectId,
        status: StandStatus.AVAILABLE
      },
      data: { status: StandStatus.ALLOCATED }
    });

    if (claimedStand.count === 0) {
      throw { status: 400, message: 'Stand is not available or does not belong to this project' };
    }

    try {
      const buyer = await prisma.$transaction(async (tx) => {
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
              role: UserRole.BUYER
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
            total_contract_price: total_contract_price ? new Prisma.Decimal(total_contract_price) : null,
            payment_plan_months: payment_plan_months ? parseInt(payment_plan_months) : null,
            monthly_instalment: monthly_instalment ? new Prisma.Decimal(monthly_instalment) : null,
            deposit_amount: deposit_amount ? new Prisma.Decimal(deposit_amount) : null,
            legacy_customer_code: legacy_customer_code || null
          }
        });
      });

      return buyer;
    } catch (error) {
      await prisma.stands.updateMany({
        where: {
          id: stand_id,
          project_id: projectId,
          status: StandStatus.ALLOCATED
        },
        data: { status: StandStatus.AVAILABLE }
      });

      throw error;
    }
  }


  static async listProjectBuyers(projectId: string, filters: any) {
    const { name, stand_number, payment_status, arrears_status } = filters;
    const where: any = { stand: { project_id: projectId } };
    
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

    const buyers = await prisma.buyers.findMany({
      where,
      include: { stand: true, user: { select: safeUserSelect } }
    });

    if (!buyers.length) return [];
    const totals = await this.getLedgerTotals(buyers.map((buyer) => buyer.id));
    const buyersWithDerivedStatus = buyers.map((buyer) => {
      const { charges, payments } = totals.get(buyer.id) ?? { charges: 0, payments: 0 };
      const standPrice = Number(buyer.stand.size_sqm) * Number(buyer.stand.price_per_sqm);
      const outstanding = standPrice + charges - payments;
      const paymentStatus = outstanding <= 0
        ? PaymentStatus.FULLY_PAID
        : buyer.arrears_status ? PaymentStatus.IN_ARREARS : PaymentStatus.CURRENT;
      return { ...buyer, payment_status: paymentStatus };
    });

    if (payment_status) {
      return buyersWithDerivedStatus.filter((buyer) => buyer.payment_status === payment_status);
    }

    return buyersWithDerivedStatus;
  }

  static async getBuyer(buyerId: string, options: { includeSchedule?: boolean; primarySchedule?: boolean } = {}) {
    const buyer = await prisma.buyers.findUnique({
      where: { id: buyerId },
      include: { 
        stand: {
          include: { project: true }
        }, 
        user: { select: safeUserSelect }, 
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
      const schedule = await ScheduleService.getReadOnlySchedule(buyer.id);
      return { ...buyer, schedules: schedule ? [schedule] : [] };
    }

    if (buyer.schedules?.length) {
      const computedSchedule = await ScheduleService.materializeSchedule(
        { ...(buyer.schedules[0] as any), buyer },
        buyer.id
      );
      return {
        ...buyer,
        schedules: computedSchedule ? [computedSchedule] : buyer.schedules
      };
    }

    return buyer;
  }

  static async getDashboardData(buyerId: string) {
    const [buyer, ledgerEntries, totals, nextPayment] = await Promise.all([
      prisma.buyers.findUnique({
        where: { id: buyerId },
        include: { stand: { include: { project: true } } },
      }),
      prisma.ledger_entries.findMany({ where: { buyer_id: buyerId }, orderBy: { created_at: 'desc' }, take: 5 }),
      this.getLedgerTotals([buyerId]),
      prisma.instalment_periods.findFirst({
        where: { schedule: { buyer_id: buyerId, status: 'ACTIVE' }, due_date: { gte: new Date() } },
        orderBy: { due_date: 'asc' },
      }),
    ]);
    if (!buyer) throw { status: 404, message: 'Buyer not found' };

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

  static async updateBuyerDetails(buyerId: string, data: any) {
    const { 
      first_name, last_name, id_number, phone_number, allocation_date,
      total_contract_price, payment_plan_months, monthly_instalment, deposit_amount, legacy_customer_code
    } = data;
    
    return await prisma.buyers.update({
      where: { id: buyerId },
      data: {
        first_name,
        last_name,
        id_number,
        phone_number,
        allocation_date: allocation_date ? new Date(allocation_date) : undefined,
        total_contract_price: total_contract_price ? new Prisma.Decimal(total_contract_price) : undefined,
        payment_plan_months: payment_plan_months ? parseInt(payment_plan_months) : undefined,
        monthly_instalment: monthly_instalment ? new Prisma.Decimal(monthly_instalment) : undefined,
        deposit_amount: deposit_amount ? new Prisma.Decimal(deposit_amount) : undefined,
        legacy_customer_code: legacy_customer_code !== undefined ? legacy_customer_code : undefined
      }
    });
  }

  static async updateBuyerAccount(buyerId: string, data: { email?: string }) {
    const buyer = await prisma.buyers.findUnique({
      where: { id: buyerId },
      include: { user: { select: safeUserSelect } }
    });

    if (!buyer) {
      throw { status: 404, message: 'Buyer not found' };
    }

    const nextEmail = data.email?.trim().toLowerCase();
    if (!nextEmail || nextEmail === buyer.user.email.toLowerCase()) {
      return buyer.user;
    }

    const existingUser = await prisma.users.findUnique({ where: { email: nextEmail } });
    if (existingUser && existingUser.id !== buyer.user_id) {
      throw { status: 400, message: 'That email address is already in use.' };
    }

    const existingAuthUser = await findSupabaseAuthUserByEmail(buyer.user.email);

    if (existingAuthUser) {
      const { error: updateAuthError } = await supabaseAdmin.auth.admin.updateUserById(existingAuthUser.id, {
        email: nextEmail
      });

      if (updateAuthError) {
        throw { status: 500, message: `Unable to update Supabase account email: ${updateAuthError.message}` };
      }
    }

    return await prisma.users.update({
      where: { id: buyer.user_id },
      data: { email: nextEmail },
      select: safeUserSelect
    });
  }

  static async listBuyerAccounts(projectId: string) {
    const buyersRequest = prisma.buyers.findMany({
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

    let authUsers = new Map<string, any>();
    const authLookup = listAllSupabaseAuthUsers()
      .then((users) => {
        authUsers = new Map(
          users
            .filter((user) => user.email)
            .map((user) => [user.email!.toLowerCase(), user])
        );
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
        is_active: buyer.user.is_active,
        auth_status: authUser ? (authUser.last_sign_in_at ? 'ACTIVE' : 'INVITED') : 'NOT_PROVISIONED',
        last_sign_in_at: authUser?.last_sign_in_at || null,
        created_at: buyer.created_at,
        supabase_user_id: authUser?.id || null
      };
    });
  }

  static async setBuyerAccess(projectId: string, buyerId: string, isActive: boolean, actorUserId?: string) {
    const buyer = await prisma.buyers.findFirst({
      where: { id: buyerId, stand: { project_id: projectId } },
      include: { user: { select: { id: true, email: true, role: true, is_active: true } } }
    });

    if (!buyer) {
      throw { status: 404, message: 'Buyer not found' };
    }
    if (buyer.user.role !== UserRole.BUYER) {
      throw { status: 400, message: 'Cannot change access for a non-buyer account' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.users.update({
        where: { id: buyer.user.id },
        data: { is_active: isActive }
      });
      await tx.audit_log.create({
        data: {
          user_id: actorUserId || null,
          action: isActive ? 'BUYER_ACCESS_GRANTED' : 'BUYER_ACCESS_RESTRICTED',
          entity_type: 'BUYER',
          entity_id: buyer.id,
          details: { project_id: projectId, email: buyer.user.email, is_active: isActive }
        }
      });
    });

    return { buyer_id: buyer.id, is_active: isActive };
  }

  static async bulkSetBuyerAccess(projectId: string, buyerIds: string[], isActive: boolean, actorUserId?: string) {
    const uniqueBuyerIds = Array.from(new Set(buyerIds));
    const buyers = await prisma.buyers.findMany({
      where: {
        id: { in: uniqueBuyerIds },
        stand: { project_id: projectId },
        user: { role: UserRole.BUYER }
      },
      select: { id: true, user_id: true, user: { select: { email: true } } }
    });

    if (buyers.length === 0) {
      throw { status: 404, message: 'No matching buyers found in this project' };
    }

    const userIds = buyers.map((b) => b.user_id);

    await prisma.$transaction(async (tx) => {
      await tx.users.updateMany({
        where: { id: { in: userIds }, role: UserRole.BUYER },
        data: { is_active: isActive }
      });
      await tx.audit_log.create({
        data: {
          user_id: actorUserId || null,
          action: isActive ? 'BUYER_ACCESS_BULK_GRANTED' : 'BUYER_ACCESS_BULK_RESTRICTED',
          entity_type: 'PROJECT',
          entity_id: projectId,
          details: {
            count: buyers.length,
            buyer_ids: buyers.map((b) => b.id),
            is_active: isActive
          }
        }
      });
    });

    return { updated: buyers.length, buyer_ids: buyers.map((b) => b.id), is_active: isActive };
  }

  static async sendBuyerAccessEmail(projectId: string, buyerId: string) {
    const buyer = await prisma.buyers.findFirst({
      where: { id: buyerId, stand: { project_id: projectId } },
      include: { user: true }
    });

    if (!buyer) {
      throw { status: 404, message: 'Buyer not found' };
    }

    if (buyer.user.is_active === false) {
      throw { status: 400, message: 'This buyer account is currently restricted. Restore access before sending an invite.' };
    }

    const redirectTo = process.env.BUYER_ACCESS_RESET_URL || 'https://standvault.co.zw/portal/reset-password';
    await AuthService.forgotPassword(buyer.user.email, redirectTo);
    return { mode: 'reset', email: buyer.user.email };
  }

  static async updateBuyerPassword(buyerId: string, newPassword: string) {
    const buyer = await prisma.buyers.findUnique({
      where: { id: buyerId },
      include: { user: true }
    });

    if (!buyer) throw { status: 404, message: 'Buyer not found' };

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    // 1. Update local database
    await prisma.users.update({
      where: { id: buyer.user_id },
      data: { password_hash: newPasswordHash, updated_at: new Date() }
    });

    // 2. Update Supabase Auth (if account exists)
    const authUser = await findSupabaseAuthUserByEmail(buyer.user.email);
    if (authUser) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
        password: newPassword,
        email_confirm: true
      });
      if (error) console.error('Failed to update Supabase password:', error.message);
    }

    return { message: 'Password updated successfully' };
  }

  static async deletePurchaserAccount(buyerId: string) {
    const buyer = await prisma.buyers.findUnique({
      where: { id: buyerId },
      include: { user: { select: safeUserSelect }, stand: true }
    });

    if (!buyer) throw { status: 404, message: 'Buyer not found' };

    const userId = buyer.user_id;
    const standId = buyer.stand_id;
    const email = buyer.user.email;

    const [ledgerCount, auditCount] = await Promise.all([
      prisma.ledger_entries.count({ where: { buyer_id: buyerId } }),
      prisma.audit_log.count({ where: { user_id: userId } }),
    ]);

    if (ledgerCount > 0 || auditCount > 0) {
      throw {
        status: 409,
        message: 'Cannot delete a purchaser with existing financial ledger or audit records. Ledger history is immutable.'
      };
    }

    await prisma.$transaction(async (tx) => {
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
        data: { status: StandStatus.AVAILABLE }
      });
    }, {
      timeout: 30000,
      maxWait: 5000
    });

    try {
      const authUser = await findSupabaseAuthUserByEmail(email);
      if (authUser) {
        const { error } = await supabaseAdmin.auth.admin.deleteUser(authUser.id);
        if (error) console.error('Failed to delete Supabase user:', error.message);
      }
    } catch (err) {
      console.error('Unexpected error during Supabase sync:', err);
    }

    return { message: 'Purchaser account deleted successfully. Stand is now available.' };
  }
}
