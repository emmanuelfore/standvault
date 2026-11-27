const { prisma } = require('./dist/db.js');
const { PopService } = require('./dist/services/pop.services.js');

async function main() {
  try {
    const pendingPops = await prisma.pop_submissions.findMany({
      where: { status: 'PENDING' },
    });
    console.log(`Found ${pendingPops.length} pending POPs.`);

    if (pendingPops.length === 0) {
      return console.log("No pending POP found to test.");
    }

    const adminUser = await prisma.users.findFirst({
      where: { role: 'SYSTEM_ADMIN' }
    });

    for (const pop of pendingPops) {
      try {
        console.log(`Attempting to approve POP ${pop.id} for buyer ${pop.buyer_id}...`);
        await PopService.approvePop(pop.id, adminUser.id);
        console.log(`Successfully approved POP ${pop.id}`);
      } catch (err) {
        console.error(`Error approving POP ${pop.id}:`, err);
      }
    }
  } catch (error) {
    console.error("Global Error:");
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
