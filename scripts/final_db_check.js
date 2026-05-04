const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const count = await prisma.storeAnalysis.count();
  console.log(`✅ Connection successful! Records: ${count}`);
  await prisma.$disconnect();
}

main().catch(e => { console.error('❌ Failed:', e.message); process.exit(1); });
