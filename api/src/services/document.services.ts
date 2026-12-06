import { prisma } from '../db';
import { signProofUrl } from '../lib/proof-files';

export class DocumentService {
  static async uploadDocument(buyerId: string, data: any, userId: string) {
    const { title, document_type, file_url } = data;

    return await prisma.$transaction(async (tx) => {
      let document = await tx.documents.findFirst({
        where: { buyer_id: buyerId, document_type, title }
      });

      let nextVersion = 1;

      if (!document) {
        document = await tx.documents.create({
          data: { buyer_id: buyerId, title, document_type }
        });
      } else {
        const latestVersion = await tx.document_versions.findFirst({
          where: { document_id: document.id },
          orderBy: { version_number: 'desc' }
        });
        nextVersion = (latestVersion ? latestVersion.version_number : 0) + 1;
      }

      await tx.document_versions.create({
        data: {
          document_id: document.id,
          version_number: nextVersion,
          file_url,
          uploaded_by: userId
        }
      });

      await tx.notifications.create({
        data: {
          buyer_id: buyerId,
          title: 'New Document Uploaded',
          message: `A new document (${title}) has been added to your vault.`,
          type: 'DOCUMENT_UPLOADED'
        }
      });

      if (document_type === 'transfer_deed') {
        await tx.milestones.create({
          data: {
            buyer_id: buyerId,
            milestone_type: 'TRANSFER_DEED_UPLOADED'
          }
        });
      }

      return document;
    });
  }

  static async listDocuments(buyerId: string) {
    const docs = await prisma.documents.findMany({
      where: { buyer_id: buyerId },
      include: {
        versions: {
          orderBy: { version_number: 'desc' }
        }
      }
    });
    return docs.map((doc) => ({
      ...doc,
      versions: doc.versions.map((v) => ({
        ...v,
        file_url: signProofUrl(v.file_url),
      })),
    }));
  }

  static async listVersions(documentId: string) {
    const versions = await prisma.document_versions.findMany({
      where: { document_id: documentId },
      orderBy: { version_number: 'desc' }
    });
    return versions.map((v) => ({
      ...v,
      file_url: signProofUrl(v.file_url),
    }));
  }
}
