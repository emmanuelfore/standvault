import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../src/db'

async function main() {
  const adminEmail = process.env.STANDVAULT_ADMIN_EMAIL?.trim().toLowerCase()
  const adminPassword = process.env.STANDVAULT_ADMIN_PASSWORD

  if (!z.email().safeParse(adminEmail).success || !adminEmail) {
    throw new Error('Set STANDVAULT_ADMIN_EMAIL to a valid email address.')
  }

  const existingAdmin = await prisma.users.findUnique({
    where: { email: adminEmail }
  })

  if (existingAdmin) {
    if (existingAdmin.role !== 'SYSTEM_ADMIN') {
      throw new Error('An account with this email already exists with a different role.')
    }
    console.log('System admin already exists.')
    return
  }

  if (!adminPassword || adminPassword.length < 12 || bcrypt.truncates(adminPassword)) {
    throw new Error('Set STANDVAULT_ADMIN_PASSWORD to at least 12 characters and at most 72 UTF-8 bytes.')
  }

  await prisma.users.create({
    data: {
      email: adminEmail,
      password_hash: await bcrypt.hash(adminPassword, 12),
      role: 'SYSTEM_ADMIN'
    }
  })
  console.log('System admin created.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
