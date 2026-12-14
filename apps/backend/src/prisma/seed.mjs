import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.user.upsert({
    where: { email: 'admin@selfpublish.test' },
    update: {
      name: 'Administrator',
      role: 'ADMIN',
      accountStatus: 'APPROVED',
    },
    create: {
      email: 'admin@selfpublish.test',
      name: 'Administrator',
      role: 'ADMIN',
      accountStatus: 'APPROVED',
    },
  });

  const categoryRows = [
    ['Fiction', 'fiction'],
    ['Business', 'business'],
    ['Tech', 'technology'],
    ['Education', 'education'],
    ['Self Help', 'self-help'],
  ];
  for (const [name, slug] of categoryRows) {
    await prisma.category.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
  }
  console.log('SelfPublish bootstrap data ready.');
  console.log('Passwordless admin demo account: admin@selfpublish.test');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
