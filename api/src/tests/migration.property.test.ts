// Feature: stand-vault, Property 39 & 41: Migration dry-run validation catches errors and commits no data

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MigrationService } from '../services/migration.services';
import { prisma } from '../db';
import { StandStatus, UserRole } from '@prisma/client';

vi.mock('../lib/supabase', () => ({
  supabaseAdmin: { auth: { admin: { listUsers: vi.fn(), inviteUserByEmail: vi.fn() } } },
  supabasePublic: { auth: {} },
  findSupabaseAuthUserByEmail: vi.fn(async () => null),
  listAllSupabaseAuthUsers: vi.fn(async () => [])
}));

vi.mock('../db', () => ({
  prisma: {
    projects: { findUnique: vi.fn() },
    stands: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    buyers: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    users: { findMany: vi.fn(), create: vi.fn() },
    ledger_entries: { findMany: vi.fn(), create: vi.fn(), createMany: vi.fn() },
    migration_imports: { create: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(async (callback: any) => callback(prisma))
  }
}));

describe('Migration Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.projects.findUnique).mockResolvedValue({
      id: 'proj-1',
      name: 'Greenbrook',
      configs: [{ id: 'cfg-1', version: 1 }]
    } as any);
    vi.mocked(prisma.stands.findMany).mockResolvedValue([]);
    vi.mocked(prisma.buyers.findMany).mockResolvedValue([]);
    vi.mocked(prisma.users.findMany).mockResolvedValue([]);
  });

  it('Property 41: Migration dry-run commits no data and accepts zero deposit', async () => {
    const report = await MigrationService.validateStructuredImport({
      project_id: 'proj-1',
      stands: [
        { project_name: 'Greenbrook', stand_number: 'A-01', size_sqm: 400, price_per_sqm: 50, status: StandStatus.AVAILABLE }
      ],
      purchasers: [
        {
          project_name: 'Greenbrook',
          stand_number: 'A-01',
          first_name: 'Tapiwa',
          last_name: 'Moyo',
          email: 'tapiwa@example.com',
          allocation_date: '2026-01-15',
          payment_plan_months: 12,
          monthly_instalment: 1500,
          deposit_amount: 0
        }
      ],
      ledger: [
        {
          project_name: 'Greenbrook',
          stand_number: 'A-01',
          purchaser_email: 'tapiwa@example.com',
          entry_type: 'PAYMENT',
          amount: 1500,
          effective_date: '2026-02-01',
          description: 'Instalment 1'
        }
      ]
    });

    expect(report.summary.errors).toBe(0);
    expect(prisma.stands.create).not.toHaveBeenCalled();
    expect(prisma.buyers.create).not.toHaveBeenCalled();
    expect(prisma.ledger_entries.create).not.toHaveBeenCalled();
    expect(prisma.migration_imports.create).not.toHaveBeenCalled();
  });

  it('Property 39: Dry-run flags non-buyer email conflicts and stand/purchaser ledger mismatches', async () => {
    vi.mocked(prisma.users.findMany).mockResolvedValue([
      { id: 'u-admin', email: 'admin@example.com', role: UserRole.PROJECT_ADMIN }
    ] as any);

    const report = await MigrationService.validateStructuredImport({
      project_id: 'proj-1',
      stands: [
        { project_name: 'Greenbrook', stand_number: 'A-01', size_sqm: 400, price_per_sqm: 50, status: StandStatus.AVAILABLE },
        { project_name: 'Greenbrook', stand_number: 'A-02', size_sqm: 400, price_per_sqm: 50, status: StandStatus.AVAILABLE }
      ],
      purchasers: [
        {
          project_name: 'Greenbrook',
          stand_number: 'A-01',
          first_name: 'Admin',
          last_name: 'User',
          email: 'admin@example.com'
        }
      ],
      ledger: [
        {
          project_name: 'Greenbrook',
          stand_number: 'A-02',
          purchaser_email: 'admin@example.com',
          entry_type: 'PAYMENT',
          amount: 500,
          effective_date: '2026-02-01',
          description: 'Wrong stand'
        }
      ]
    });

    expect(report.summary.errors).toBeGreaterThanOrEqual(2);
    expect(report.issues.some((i) => i.field === 'email' && i.message.includes('non-buyer'))).toBe(true);
    expect(report.issues.some((i) => i.section === 'ledger' && i.field === 'stand_number')).toBe(true);
  });
});
