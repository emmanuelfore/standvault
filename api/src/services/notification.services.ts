import { prisma } from '../db';

export class NotificationService {
  static async getNotifications(buyerId: string) {
    return await prisma.notifications.findMany({
      where: { buyer_id: buyerId },
      orderBy: { created_at: 'desc' }
    });
  }

  static async markAsRead(notificationId: string, buyerId: string) {
    const notif = await prisma.notifications.findUnique({ where: { id: notificationId } });
    if (!notif || notif.buyer_id !== buyerId) {
      throw { status: 404, message: 'Notification not found' };
    }

    return await prisma.notifications.update({
      where: { id: notificationId },
      data: { is_read: true }
    });
  }

  static async markAllAsRead(buyerId: string) {
    const result = await prisma.notifications.updateMany({
      where: { buyer_id: buyerId, is_read: false },
      data: { is_read: true }
    });
    return { marked: result.count };
  }

  static async getProjectAnnouncements(projectId: string) {
    // We want only unique announcements (not one for every buyer)
    // Or we can just return all and distinct by title/message/created_at
    // But broadcastAnnouncement creates many individual notifications.
    // Let's return unique ones based on their content and project.
    return await prisma.notifications.findMany({
      where: {
        type: 'ANNOUNCEMENT',
        buyer: {
          stand: { project_id: projectId }
        }
      },
      distinct: ['title', 'message', 'created_at'],
      orderBy: { created_at: 'desc' }
    });
  }

  static async broadcastAnnouncement(projectId: string, data: any, userId: string) {
    const { title, message, buyerIds } = data; // buyerIds is optional subset

    return await prisma.$transaction(async (tx) => {
      let targets = [];
      if (buyerIds && buyerIds.length > 0) {
        targets = await tx.buyers.findMany({
          where: { id: { in: buyerIds }, stand: { project_id: projectId } }
        });
      } else {
        targets = await tx.buyers.findMany({
          where: { stand: { project_id: projectId } }
        });
      }

      const notifications = targets.map((b) => ({
        buyer_id: b.id,
        user_id: userId,
        title,
        message,
        type: 'ANNOUNCEMENT'
      }));

      if (notifications.length > 0) {
        await tx.notifications.createMany({ data: notifications });
      }

      return { broadcastCount: notifications.length };
    });
  }

  static async previewMonthlyReminders(
    projectId: string,
    options: { daysAhead?: number; includeOverdue?: boolean } = {}
  ) {
    const daysAhead = Math.min(Math.max(Math.trunc(options.daysAhead ?? 7), 0), 90);
    const includeOverdue = options.includeOverdue ?? true;

    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const cutoff = new Date(todayStart);
    cutoff.setUTCDate(cutoff.getUTCDate() + daysAhead);

    const buyers = await prisma.buyers.findMany({
      where: {
        stand: { project_id: projectId },
        schedules: { some: { status: 'ACTIVE' } },
      },
      include: {
        stand: { select: { stand_number: true } },
        user: { select: { email: true, is_active: true } },
        config: { select: { currency: true } },
        schedules: {
          where: { status: 'ACTIVE' },
          orderBy: { version: 'desc' },
          take: 1,
          include: {
            periods: {
              where: {
                status: { in: ['UNPAID', 'PARTIAL'] },
                due_date: { lte: cutoff },
              },
              orderBy: { due_date: 'asc' },
            },
          },
        },
      },
      orderBy: [{ first_name: 'asc' }, { last_name: 'asc' }],
    });

    const recipients = buyers
      .map((buyer) => {
        const periods = buyer.schedules[0]?.periods || [];
        let overdueAmount = 0;
        let dueSoonAmount = 0;
        let overdueCount = 0;
        let dueSoonCount = 0;
        let nextDueDate: string | null = null;

        for (const period of periods) {
          const remaining = Math.max(Number(period.total_expected) - Number(period.paid_amount), 0);
          if (remaining <= 0) continue;

          const due = new Date(period.due_date);
          const isOverdue = due < todayStart;
          if (isOverdue) {
            if (!includeOverdue) continue;
            overdueAmount += remaining;
            overdueCount += 1;
          } else {
            dueSoonAmount += remaining;
            dueSoonCount += 1;
          }
          if (!nextDueDate) {
            nextDueDate = due.toISOString().slice(0, 10);
          }
        }

        const totalDue = overdueAmount + dueSoonAmount;
        if (totalDue <= 0) return null;

        return {
          buyer_id: buyer.id,
          purchaser_name: `${buyer.first_name} ${buyer.last_name}`.trim(),
          stand_number: buyer.stand?.stand_number || '',
          email: buyer.user.email,
          is_active: buyer.user.is_active,
          currency: buyer.config?.currency || 'USD',
          overdue_amount: Number(overdueAmount.toFixed(2)),
          due_soon_amount: Number(dueSoonAmount.toFixed(2)),
          total_due: Number(totalDue.toFixed(2)),
          overdue_count: overdueCount,
          due_soon_count: dueSoonCount,
          period_count: overdueCount + dueSoonCount,
          next_due_date: nextDueDate,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const totalAmount = Number(
      recipients.reduce((sum, item) => sum + item.total_due, 0).toFixed(2)
    );

    return {
      daysAhead,
      includeOverdue,
      recipientCount: recipients.length,
      totalAmount,
      recipients,
    };
  }

  static async sendMonthlyReminders(
    projectId: string,
    actorUserId: string,
    options: { daysAhead?: number; includeOverdue?: boolean; buyerIds?: string[]; customNote?: string } = {}
  ) {
    const preview = await this.previewMonthlyReminders(projectId, {
      daysAhead: options.daysAhead,
      includeOverdue: options.includeOverdue,
    });

    const filterSet = options.buyerIds?.length ? new Set(options.buyerIds) : null;
    const targets = filterSet
      ? preview.recipients.filter((r) => filterSet.has(r.buyer_id))
      : preview.recipients;

    if (targets.length === 0) {
      return { sentCount: 0, totalAmount: 0, buyers: [] };
    }

    const cleanNote = options.customNote?.trim();
    const notifications = targets.map((target) => {
      const amountText = `${target.currency} ${target.total_due.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
      const isOverdue = target.overdue_count > 0;
      const title = isOverdue
        ? `Payment Reminder: ${amountText} Overdue`
        : `Monthly Payment Reminder: ${amountText} Due`;
      const parts = [
        `Stand ${target.stand_number}: ${amountText} is ${isOverdue ? 'currently due/overdue' : 'coming due'}${target.next_due_date ? ` (earliest due date: ${target.next_due_date})` : ''}.`,
      ];
      if (target.overdue_count > 0 && target.due_soon_count > 0) {
        parts.push(
          `Includes ${target.overdue_count} overdue and ${target.due_soon_count} upcoming instalment(s).`
        );
      }
      if (cleanNote) {
        parts.push(cleanNote);
      }

      return {
        buyer_id: target.buyer_id,
        user_id: actorUserId,
        title,
        message: parts.join(' '),
        type: 'PAYMENT_REMINDER',
      };
    });

    const totalAmount = Number(
      targets.reduce((sum, item) => sum + item.total_due, 0).toFixed(2)
    );

    await prisma.$transaction(async (tx) => {
      await tx.notifications.createMany({ data: notifications });
      await tx.audit_log.create({
        data: {
          user_id: actorUserId,
          action: 'PAYMENT_REMINDERS_SENT',
          entity_type: 'PROJECT',
          entity_id: projectId,
          details: {
            sent_count: notifications.length,
            total_amount: totalAmount,
            days_ahead: preview.daysAhead,
            include_overdue: preview.includeOverdue,
          },
        },
      });
    });

    return {
      sentCount: notifications.length,
      totalAmount,
      buyers: targets.map((t) => ({ buyer_id: t.buyer_id, purchaser_name: t.purchaser_name, total_due: t.total_due })),
    };
  }
}
