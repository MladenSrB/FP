const { PrismaClient } = require('@prisma/client');
const { PrismaLibSql } = require('@prisma/adapter-libsql');
const { createClient } = require('@libsql/client');

const libsql = createClient({
  url: 'file:./dev.db',
});
const adapter = new PrismaLibSql(libsql);
const prisma = new PrismaClient({ adapter });

async function main() {
  try {
    const count = await prisma.storeAnalysis.count();
    console.log(`Total analysis records: ${count}`);
    const latest = await prisma.storeAnalysis.findFirst({
      orderBy: { createdAt: 'desc' }
    });
    console.log('Latest record:', latest);
  } catch (e) {
    console.error('Error querying database:', e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
