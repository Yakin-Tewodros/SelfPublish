import { Readable } from 'node:stream';
import { PrismaService } from '../prisma/prisma.service.js';
import type { FileStorage, StoredFile } from './file-storage.js';

export class PostgresFileStorage implements FileStorage {
  constructor(private readonly prisma: PrismaService) {}

  async put(key: string, contents: Buffer, bookId: string): Promise<void> {
    const bytes =
      contents.buffer instanceof ArrayBuffer
        ? new Uint8Array(
            contents.buffer,
            contents.byteOffset,
            contents.byteLength,
          )
        : new Uint8Array(contents);
    await this.prisma.bookFile.upsert({
      where: { key },
      create: { key, bookId, contents: bytes },
      update: { bookId, contents: bytes },
    });
  }

  async get(key: string): Promise<StoredFile | null> {
    const file = await this.prisma.bookFile.findUnique({
      where: { key },
      select: { contents: true },
    });
    if (!file) return null;
    return {
      stream: Readable.from([file.contents]),
      size: file.contents.byteLength,
    };
  }

  async delete(key: string): Promise<void> {
    await this.prisma.bookFile.deleteMany({ where: { key } });
  }

  async exists(key: string): Promise<boolean> {
    return Boolean(
      await this.prisma.bookFile.findUnique({
        where: { key },
        select: { key: true },
      }),
    );
  }
}
