import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });
const uploadDir = process.env.UPLOAD_DIR || '/app/uploads';

function makeDemoPdf() {
  const stream = [
    'BT',
    '/F1 24 Tf',
    '72 740 Td',
    '(Welcome to SelfPublish) Tj',
    '/F1 13 Tf',
    '0 -42 Td',
    '(This sample ebook is included for the SelfPublish assignment demo.) Tj',
    '0 -24 Td',
    '(Authors can upload their own PDF books and submit them for approval.) Tj',
    '0 -24 Td',
    '(Readers can simulate a purchase and read approved books online.) Tj',
    '0 -48 Td',
    '(/ SelfPublish - Demo Edition) Tj',
    'ET',
  ].join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf);
}

async function main() {
  await mkdir(uploadDir, { recursive: true });
  const demoFileName = 'selfpublish-demo-book.pdf';
  const demoFilePath = path.join(uploadDir, demoFileName);
  await writeFile(demoFilePath, makeDemoPdf());
  const demoFileSize = (await stat(demoFilePath)).size;

  const admin = await prisma.user.upsert({
    where: { email: 'admin@selfpublish.test' },
    update: { name: 'Administrator', role: 'ADMIN' },
    create: {
      email: 'admin@selfpublish.test',
      name: 'Administrator',
      role: 'ADMIN',
    },
  });
  const author = await prisma.user.upsert({
    where: { email: 'author@selfpublish.test' },
    update: { name: 'Demo Author', role: 'AUTHOR' },
    create: {
      email: 'author@selfpublish.test',
      name: 'Demo Author',
      role: 'AUTHOR',
    },
  });
  await prisma.user.upsert({
    where: { email: 'reader@selfpublish.test' },
    update: { name: 'Demo Reader', role: 'READER' },
    create: {
      email: 'reader@selfpublish.test',
      name: 'Demo Reader',
      role: 'READER',
    },
  });

  const categoryRows = [
    ['Fiction', 'fiction'],
    ['Business', 'business'],
    ['Tech', 'technology'],
    ['Education', 'education'],
    ['Self Help', 'personal-development'],
  ];
  const categories = {};
  for (const [name, slug] of categoryRows) {
    categories[slug] = await prisma.category.upsert({
      where: { slug },
      update: { name },
      create: { name, slug },
    });
  }

  const samples = [
    {
      title: 'The Art of Starting',
      description:
        'A practical guide to turning ideas into meaningful projects.',
      price: 8.5,
      categoryId: categories.business.id,
      status: 'APPROVED',
    },
    {
      title: 'Stories Between Pages',
      description:
        'A collection of short stories about people, places, and possibility.',
      price: 5.99,
      categoryId: categories.fiction.id,
      status: 'APPROVED',
    },
    {
      title: 'Digital Foundations',
      description:
        'An approachable introduction to the digital world and its tools.',
      price: 12,
      categoryId: categories.technology.id,
      status: 'APPROVED',
    },
    {
      title: 'Learning Every Day',
      description:
        'Small habits and practical techniques for lifelong learning.',
      price: 6.25,
      categoryId: categories.education.id,
      status: 'PENDING',
    },
  ];

  for (const sample of samples) {
    const exists = await prisma.book.findFirst({
      where: { title: sample.title, authorId: author.id },
    });
    if (!exists) {
      await prisma.book.create({
        data: {
          ...sample,
          authorId: author.id,
          originalFilename: demoFileName,
          filePath: demoFileName,
          mimeType: 'application/pdf',
          fileSize: demoFileSize,
        },
      });
    }
  }

  console.log('SelfPublish demo data ready.');
  console.log(
    'Demo accounts: admin@selfpublish.test, author@selfpublish.test, reader@selfpublish.test',
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
