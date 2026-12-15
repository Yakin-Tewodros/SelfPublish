import { PrismaService } from '../prisma/prisma.service.js';
import { PostgresFileStorage } from './postgres-file-storage.js';

describe('PostgresFileStorage', () => {
  it('stores, retrieves, replaces, checks, and deletes binary files', async () => {
    const records = new Map<
      string,
      { key: string; bookId: string; contents: Uint8Array }
    >();
    const prisma = {
      bookFile: {
        upsert: vi.fn(async ({ where, create, update }) => {
          const current = records.get(where.key);
          records.set(where.key, {
            key: where.key,
            bookId: update.bookId ?? current?.bookId ?? create.bookId,
            contents: update.contents ?? current?.contents ?? create.contents,
          });
        }),
        findUnique: vi.fn(async ({ where }) => records.get(where.key) ?? null),
        deleteMany: vi.fn(async ({ where }) => {
          return { count: Number(records.delete(where.key)) };
        }),
      },
    } as unknown as PrismaService;
    const storage = new PostgresFileStorage(prisma);
    const original = Buffer.from([0, 1, 2, 255]);
    const replacement = Buffer.from([10, 0, 20]);

    await storage.put('book-1.pdf', original, 'book-1');
    expect(await storage.exists('book-1.pdf')).toBe(true);

    const originalFile = await storage.get('book-1.pdf');
    expect(originalFile?.size).toBe(original.byteLength);
    const originalChunks: Buffer[] = [];
    for await (const chunk of originalFile!.stream) {
      originalChunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(originalChunks)).toEqual(original);

    await storage.put('book-1.pdf', replacement, 'book-1');
    const replacedFile = await storage.get('book-1.pdf');
    const replacedChunks: Buffer[] = [];
    for await (const chunk of replacedFile!.stream) {
      replacedChunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(replacedChunks)).toEqual(replacement);
    expect(replacedFile?.size).toBe(replacement.byteLength);

    await storage.delete('book-1.pdf');
    expect(await storage.exists('book-1.pdf')).toBe(false);
    expect(await storage.get('book-1.pdf')).toBeNull();
    await storage.delete('book-1.pdf');
  });
});
