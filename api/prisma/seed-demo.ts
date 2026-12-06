import bcrypt from 'bcryptjs';
import { prisma } from '../src/db';

const developer = 'Greenbrook Developments (Demo)';
const projects = [
  { id: 'standvault-demo-greenbrook-meadows', name: 'Meadows Phase 1', prefix: 'A' },
  { id: 'standvault-demo-greenbrook-ridge', name: 'Ridge Phase 2', prefix: 'B' },
];

function readPassword(name: string) {
  const password = process.env[name];
  if (!password || password.length < 16 || bcrypt.truncates(password)) {
    throw new Error(`Set ${name} to a password of at least 16 characters and at most 72 UTF-8 bytes.`);
  }
  return password;
}

async function main() {
  const adminHash = await bcrypt.hash(readPassword('STANDVAULT_DEMO_ADMIN_PASSWORD'), 12);
  const buyerHash = await bcrypt.hash(readPassword('STANDVAULT_DEMO_BUYER_PASSWORD'), 12);
  const allocationDate = new Date();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.projects.findMany({
      where: { id: { in: projects.map(({ id }) => id) } },
      select: { id: true },
    });
    if (existing.length) {
      throw new Error('Demo project IDs already exist. The seed stopped without changing records.');
    }

    const admin = await tx.users.create({
      data: { email: 'admin@greenbrook.example', password_hash: adminHash, role: 'PROJECT_ADMIN' },
    });

    for (const [index, project] of projects.entries()) {
      const { id, name, prefix } = project;
      await tx.projects.create({ data: { id, name: `${developer} · ${name}` } });
      await tx.project_admin_assignments.create({ data: { project_id: id, user_id: admin.id } });
      const config = await tx.project_configs.create({
        data: {
          project_id: id, version: 1, currency: 'USD', deposit_pct: 20,
          instalments_max: 12, interest_rate: 0, penalty_rate: 0,
        },
      });

      const allocated = await tx.stands.create({
        data: {
          project_id: id, stand_number: `${prefix}-01`, size_sqm: 600,
          price_per_sqm: 50, status: 'ALLOCATED',
        },
      });
      await tx.stands.createMany({
        data: [
          { project_id: id, stand_number: `${prefix}-02`, size_sqm: 650, price_per_sqm: 50, status: 'RESERVED' },
          { project_id: id, stand_number: `${prefix}-03`, size_sqm: 700, price_per_sqm: 50, status: 'AVAILABLE' },
          { project_id: id, stand_number: `${prefix}-04`, size_sqm: 750, price_per_sqm: 50, status: 'AVAILABLE' },
        ],
      });

      const user = await tx.users.create({
        data: {
          email: index === 0 ? 'buyer@greenbrook.example' : 'buyer2@greenbrook.example',
          password_hash: buyerHash, role: 'BUYER',
        },
      });
      const buyer = await tx.buyers.create({
        data: {
          user_id: user.id, stand_id: allocated.id, project_config_id: config.id,
          first_name: index === 0 ? 'Tariro' : 'Kuda', last_name: 'Demo',
          allocation_date: allocationDate, total_contract_price: 30000,
          payment_plan_months: 12, monthly_instalment: 2000, deposit_amount: 6000,
        },
      });
      const schedule = await tx.instalment_schedules.create({
        data: { buyer_id: buyer.id, version: 1, status: 'ACTIVE' },
      });
      await tx.instalment_periods.createMany({
        data: Array.from({ length: 12 }, (_, period) => ({
          schedule_id: schedule.id, period_number: period + 1,
          due_date: new Date(Date.UTC(allocationDate.getUTCFullYear(), allocationDate.getUTCMonth() + period + 1, 1)),
          principal_expected: 2000, interest_expected: 0, total_expected: 2000,
        })),
      });
      await tx.ledger_entries.create({
        data: {
          buyer_id: buyer.id, amount: 6000, entry_type: 'PAYMENT',
          description: 'Demo allocation deposit', effective_date: allocationDate,
          created_by: admin.id, is_verified: true, reference: `DEMO-${prefix}-001`,
        },
      });
      await tx.notifications.create({
        data: {
          buyer_id: buyer.id, user_id: admin.id, title: 'Your payment plan is ready',
          message: 'Open the payment plan to review upcoming instalments for your allocated stand.',
          type: 'ANNOUNCEMENT',
        },
      });
    }
  }, { timeout: 60000 });

  console.log('Created two demo projects, eight stands, two buyers, and one project admin.');
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Demo seed failed.');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
