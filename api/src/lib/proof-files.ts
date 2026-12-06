import crypto from 'node:crypto';
import { open, stat } from 'node:fs/promises';
import path from 'node:path';

export const uploadDir = path.resolve(__dirname, '../../uploads');

const LOCAL_UPLOAD_PATTERN = /^\/(?:api\/)?uploads\/(file-\d+-\d+\.(pdf|jpe?g|png|heic|heif))$/i;

function getProofSigningSecret(): string {
  const secret =
    process.env.PROOF_SIGNING_SECRET ||
    process.env.JWT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.DATABASE_URL ||
    'standvault-local-proof-signing-key';
  return secret;
}

export function extractLocalUploadFilename(fileUrl?: string | null): string | null {
  if (!fileUrl) return null;
  try {
    const url = new URL(fileUrl, 'http://localhost');
    const match = LOCAL_UPLOAD_PATTERN.exec(url.pathname);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function createProofSignature(filename: string, expUnixSeconds: number): string {
  return crypto
    .createHmac('sha256', getProofSigningSecret())
    .update(`${filename}:${expUnixSeconds}`)
    .digest('hex');
}

export function verifyProofSignature(filename: string, expRaw: unknown, sigRaw: unknown): boolean {
  if (typeof expRaw !== 'string' || typeof sigRaw !== 'string') return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = createProofSignature(filename, exp);
  const actualBuf = Buffer.from(sigRaw, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Appends a short-lived HMAC signature (`?exp=...&sig=...`) to local `/uploads/<filename>`
 * proof URLs so authorized callers can render previews/downloads without exposing `/uploads`
 * publicly or leaking bearer JWTs in query strings. Non-local URLs pass through unchanged.
 */
export function signProofUrl<T extends string | null | undefined>(fileUrl: T, ttlSeconds = 3600): T {
  if (!fileUrl) return fileUrl;
  const filename = extractLocalUploadFilename(fileUrl);
  if (!filename) return fileUrl;
  try {
    const url = new URL(fileUrl);
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    url.searchParams.set('exp', String(exp));
    url.searchParams.set('sig', createProofSignature(filename, exp));
    return url.toString() as T;
  } catch {
    return fileUrl;
  }
}

export function signPopRecord<T extends { file_url?: string | null } | null | undefined>(record: T): T {
  if (!record || typeof record !== 'object') return record;
  if (!record.file_url) return record;
  return { ...record, file_url: signProofUrl(record.file_url) };
}

export async function validateStoredProof(fileUrl: string) {
  let url: URL;
  try {
    url = new URL(fileUrl);
  } catch {
    throw { status: 400, message: 'The proof link is invalid. Please upload the receipt again.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw { status: 400, message: 'The proof file must be uploaded before approval.' };
  }

  const local = LOCAL_UPLOAD_PATTERN.exec(url.pathname);
  if (local) {
    const filename = path.join(uploadDir, local[1]);
    try {
      const metadata = await stat(filename);
      if (!metadata.isFile() || metadata.size === 0) throw new Error('Empty or missing proof file');
      const file = await open(filename, 'r');
      try {
        const header = Buffer.alloc(12);
        const { bytesRead } = await file.read(header);
        const format = local[2].toLowerCase();
        const matches = format === 'pdf'
          ? header.subarray(0, 5).toString('ascii') === '%PDF-'
          : format === 'png'
            ? header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            : format === 'jpg' || format === 'jpeg'
              ? header[0] === 255 && header[1] === 216 && header[2] === 255
              : bytesRead >= 12 && header.subarray(4, 8).toString('ascii') === 'ftyp';
        if (matches) return;
      } finally {
        await file.close();
      }
    } catch {
      throw { status: 400, message: 'The uploaded proof is unavailable. Please upload the receipt again.' };
    }
    throw { status: 400, message: 'The uploaded proof is not a valid image or PDF.' };
  }

  const storageOrigins = (process.env.PROOF_STORAGE_ORIGINS || process.env.SUPABASE_URL || '')
    .split(',').map((origin) => origin.trim().replace(/\/$/, ''));
  if (!storageOrigins.includes(url.origin) || !url.pathname.startsWith('/storage/v1/object/')) {
    throw { status: 400, message: 'The proof is outside the configured storage. Please upload the receipt again.' };
  }
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    const type = response.headers.get('content-type') || '';
    if (response.ok && (type.startsWith('image/') || type.includes('application/pdf'))) return;
  } catch {
    // Return the same actionable error when storage is temporarily unavailable.
  }
  throw { status: 400, message: 'Unable to verify the proof file. Please upload the receipt again.' };
}
