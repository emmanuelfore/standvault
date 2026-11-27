const { prisma } = require('./dist/db.js');

async function main() {
  const pending = await prisma.pop_submissions.findMany({ where: { status: 'PENDING' } });
  console.log("Pending POPs count:", pending.length);
  
  if (pending.length > 0) {
    console.log(pending);
  }
}
main().finally(() => prisma.$disconnect());
