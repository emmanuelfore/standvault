import { prisma } from '../db';
import { PopStatus } from '@prisma/client';
import { ScheduleService } from './schedule.services';
import { ReconciliationService } from './reconciliation.services';
import { signPopRecord, validateStoredProof } from '../lib/proof-files';
import { safeUserSelect } from '../lib/safe-selects';

export class PopService {
  static validateProofFile = validateStoredProof;

  static async submitPop(buyerId: string, data: any) {
    console.log(`[PopService] Submitting PoP for buyer: ${buyerId}`, data);
    const {
      amount,
      payment_date,
      file_url,
      payment_method,
      reference_number,
      notes,
      allocation_type,
      allocation_target_id
    } = data;

    const normalizedAllocationType = allocation_type === 'FEE' ? 'FEE' : 'STAND';
    let normalizedTargetId: string | null = null;

    if (normalizedAllocationType === 'FEE') {
      if (!allocation_target_id) {
        throw { status: 400, message: 'Please select which fee this payment is for.' };
      }
      const fee = await prisma.ledger_entries.findFirst({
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
      const submission = await prisma.pop_submissions.create({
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
          status: PopStatus.PENDING
        }
      });
      console.log(`[PopService] Submission created: ${submission.id}`);
      return signPopRecord(submission);
    } catch (error) {
      console.error(`[PopService] Error creating submission:`, error);
      throw error;
    }
  }

  static async getSubmission(submissionId: string) {
    const submission = await prisma.pop_submissions.findUnique({ where: { id: submissionId } });
    if (!submission) throw { status: 404, message: 'Submission not found' };
    return submission;
  }

  static async listBuyerSubmissions(buyerId: string) {
    const rows = await prisma.pop_submissions.findMany({
      where: { buyer_id: buyerId },
      orderBy: { created_at: 'desc' }
    });
    return rows.map((row) => signPopRecord(row));
  }

  static async listQueue(projectId: string) {
    const submissions = await prisma.pop_submissions.findMany({
      where: {
        status: PopStatus.PENDING,
        buyer: { stand: { project_id: projectId } }
      },
      include: {
        buyer: {
          include: {
            stand: true,
            user: { select: safeUserSelect },
            pop_submissions: {
              where: { status: PopStatus.REJECTED },
              select: { id: true }
            }
          }
        }
      }
    });

    return submissions.map((sub) => ({
      ...signPopRecord(sub),
      rejection_count: sub.buyer.pop_submissions.length
    }));
  }

  static async approvePop(submissionId: string, userId: string) {
    const submissionToValidate = await prisma.pop_submissions.findUnique({
      where: { id: submissionId },
      include: { buyer: { include: { stand: { select: { project_id: true } } } } },
    });
    if (!submissionToValidate) throw { status: 404, message: 'Submission not found' };
    if (submissionToValidate.status !== PopStatus.PENDING) throw { status: 400, message: 'Only PENDING submissions can be approved' };
    await this.validateProofFile(submissionToValidate.file_url);

    const projectId = submissionToValidate.buyer?.stand?.project_id;
    if (projectId && typeof prisma.reconciliation_periods?.findFirst === 'function') {
      const isClosed = await ReconciliationService.isBackdatedClosed(projectId, submissionToValidate.payment_date);
      if (isClosed) {
        throw {
          status: 409,
          message: 'Payment date falls within a closed reconciliation period and cannot be posted automatically.',
        };
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.pop_submissions.findUnique({ where: { id: submissionId } });
      if (!submission) throw { status: 404, message: 'Submission not found' };

      const normalizedAllocationType = submission.allocation_type === 'FEE' ? 'FEE' : 'STAND';
      let normalizedTargetId: string | null = null;
      if (normalizedAllocationType === 'FEE' && submission.allocation_target_id) {
        const fee = await tx.ledger_entries.findFirst({
          where: {
            id: submission.allocation_target_id,
            buyer_id: submission.buyer_id,
            entry_type: { in: ['FEE', 'PENALTY'] },
          },
          select: { id: true },
        });
        if (!fee) throw { status: 400, message: 'Target fee for this submission no longer exists.' };
        normalizedTargetId = fee.id;
      }

      const claimed = await tx.pop_submissions.updateMany({
        where: { id: submissionId, status: PopStatus.PENDING },
        data: { status: PopStatus.APPROVED },
      });
      if (!claimed.count) throw { status: 409, message: 'This submission was already reviewed.' };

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
          status: PopStatus.APPROVED,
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

      await ScheduleService.recalculateAllocations(pop.buyer_id, tx);

      const buyer = await tx.buyers.findUnique({
        where: { id: pop.buyer_id },
        include: { stand: true, user: { select: safeUserSelect } }
      });

      return { approved: signPopRecord(pop), ledgerEntry, notif, buyer };
    }, { maxWait: 10000, timeout: 30000 });

    void import('./milestone.services')
      .then(({ MilestoneService }) => MilestoneService.evaluatePaymentMilestones(result.approved.buyer_id))
      .catch((error) => console.error('Milestone evaluation failed:', error));
    return result;
  }

  static async rejectPop(submissionId: string, reason: string) {
    return await prisma.$transaction(async (tx) => {
      const submission = await tx.pop_submissions.findUnique({ where: { id: submissionId } });
      if (!submission) throw { status: 404, message: 'Submission not found' };
      const rejected = await tx.pop_submissions.updateMany({
        where: { id: submissionId, status: PopStatus.PENDING },
        data: { status: PopStatus.REJECTED, rejection_reason: reason },
      });
      if (!rejected.count) throw { status: 409, message: 'This submission was already reviewed.' };
      const updated = await tx.pop_submissions.findUniqueOrThrow({ where: { id: submissionId } });

      await tx.notifications.create({
        data: {
          buyer_id: submission.buyer_id,
          title: 'Proof of Payment Rejected',
          message: `Your PoP was rejected: ${reason}`,
          type: 'POP_REJECTED'
        }
      });

      return signPopRecord(updated);
    });
  }
}
