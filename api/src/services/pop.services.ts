import { prisma } from '../db';
import { PopStatus } from '@prisma/client';
import { ScheduleService } from './schedule.services';

export class PopService {
  static async validateProofFile(fileUrl: string) {
    if (!/^https?:\/\//i.test(fileUrl)) {
      throw { status: 400, message: 'Proof file is not available. Ask the purchaser to re-upload it.' };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const response = await fetch(fileUrl, { signal: controller.signal });
      const contentType = response.headers.get('content-type') || '';

      if (response.ok && (contentType.startsWith('image/') || contentType.includes('application/pdf'))) {
        return;
      }

      const body = await response.text().catch(() => '');
      if (body.includes('"uri":"file://') || body.includes('"uri": "file://')) {
        throw {
          status: 400,
          message: 'This proof was not uploaded correctly. Ask the purchaser to re-upload it from the updated mobile app before approving.'
        };
      }

      throw { status: 400, message: 'Proof file is not a valid image or PDF. Ask the purchaser to re-upload it.' };
    } catch (error: any) {
      if (error?.status) throw error;
      throw { status: 400, message: 'Unable to verify the proof file. Ask the purchaser to re-upload it.' };
    } finally {
      clearTimeout(timeout);
    }
  }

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
          allocation_type: allocation_type || 'STAND',
          allocation_target_id,
          status: PopStatus.PENDING
        }
      });
      console.log(`[PopService] Submission created: ${submission.id}`);
      return submission;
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
    return await prisma.pop_submissions.findMany({
      where: { buyer_id: buyerId },
      orderBy: { created_at: 'desc' }
    });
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
            user: true,
            pop_submissions: {
               where: { status: PopStatus.REJECTED },
               select: { id: true }
            }
          }
        }
      }
    });

    return submissions.map(sub => ({
       ...sub,
       rejection_count: sub.buyer.pop_submissions.length
    }));
  }

  static async approvePop(submissionId: string, userId: string) {
    const submissionToValidate = await prisma.pop_submissions.findUnique({ where: { id: submissionId } });
    if (!submissionToValidate) throw { status: 404, message: 'Submission not found' };
    if (submissionToValidate.status !== PopStatus.PENDING) throw { status: 400, message: 'Only PENDING submissions can be approved' };
    await this.validateProofFile(submissionToValidate.file_url);

    return await prisma.$transaction(async (tx) => {
      const submission = await tx.pop_submissions.findUnique({ where: { id: submissionId } });
      if (!submission) throw { status: 404, message: 'Submission not found' };
      if (submission.status !== PopStatus.PENDING) throw { status: 400, message: 'Only PENDING submissions can be approved' };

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
          allocation_type: submission.allocation_type || 'STAND',
          allocation_target_id: submission.allocation_target_id,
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

      // Evaluate milestones upon approval (log, never crash approval)
      import('./milestone.services')
        .then(m => m.MilestoneService.evaluatePaymentMilestones(pop.buyer_id))
        .catch(err => console.error('Milestone evaluation failed:', err));
      
      await ScheduleService.recalculateAllocations(pop.buyer_id, tx);

      const buyer = await tx.buyers.findUnique({
        where: { id: pop.buyer_id },
        include: { stand: true, user: true }
      });

      return { approved: pop, ledgerEntry, notif, buyer };
    }, { maxWait: 10000, timeout: 30000 });
  }

  static async rejectPop(submissionId: string, reason: string) {
    return await prisma.$transaction(async (tx) => {
      const submission = await tx.pop_submissions.findUnique({ where: { id: submissionId } });
      if (!submission) throw { status: 404, message: 'Submission not found' };
      if (submission.status !== PopStatus.PENDING) throw { status: 400, message: 'Only PENDING submissions can be rejected' };

      const updated = await tx.pop_submissions.update({
        where: { id: submissionId },
        data: {
          status: PopStatus.REJECTED,
          rejection_reason: reason
        }
      });

      // Enqueue notification
      await tx.notifications.create({
        data: {
          buyer_id: submission.buyer_id,
          title: 'Proof of Payment Rejected',
          message: `Your PoP was rejected: ${reason}`,
          type: 'POP_REJECTED'
        }
      });

      return updated;
    });
  }
}
