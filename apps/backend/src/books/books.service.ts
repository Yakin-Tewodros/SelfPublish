import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

type UploadedPdf = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

@Injectable()
export class BooksService {
  private readonly uploadDir = path.resolve(process.env.UPLOAD_DIR || 'uploads');

  constructor(private readonly prisma: PrismaService) {}

  private async requireUser(userId?: string) {
    if (!userId) throw new ForbiddenException('Select a demo account first');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ForbiddenException('Demo session not found. Please sign in again.');
    return user;
  }

  async listPublished(search?: string, category?: string) {
    const term = search?.trim();
    return this.prisma.book.findMany({
      where: {
        status: 'APPROVED',
        ...(category ? { category: { slug: category } } : {}),
        ...(term
          ? {
              OR: [
                { title: { contains: term, mode: 'insensitive' } },
                { description: { contains: term, mode: 'insensitive' } },
                { author: { name: { contains: term, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        author: { select: { id: true, name: true } },
        category: true,
        _count: { select: { reviews: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listCategories() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async getPublishedBook(id: string) {
    const book = await this.prisma.book.findFirst({
      where: { id, status: 'APPROVED' },
      include: {
        author: { select: { id: true, name: true } },
        category: true,
        reviews: {
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!book) throw new NotFoundException('Book not found');
    return book;
  }

  async listMyBooks(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR') throw new ForbiddenException('Author account required');
    return this.prisma.book.findMany({
      where: { authorId: user.id },
      include: { category: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async uploadBook(userId: string | undefined, body: Record<string, string>, file?: UploadedPdf) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR') throw new ForbiddenException('Only authors can upload books');
    if (!file) throw new BadRequestException('Choose a PDF file to upload');
    const looksLikePdf = file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!looksLikePdf || (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf'))) {
      throw new BadRequestException('Only valid PDF ebooks are supported in this MVP');
    }

    const title = body.title?.trim();
    const description = body.description?.trim();
    const price = Number(body.price);
    if (!title || title.length < 2) throw new BadRequestException('Book title is required');
    if (!description || description.length < 10) {
      throw new BadRequestException('Description must be at least 10 characters');
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new BadRequestException('Enter a valid non-negative price');
    }

    let categoryId: string | undefined;
    if (body.categoryId) {
      const category = await this.prisma.category.findUnique({ where: { id: body.categoryId } });
      if (!category) throw new BadRequestException('Selected category does not exist');
      categoryId = category.id;
    }

    await mkdir(this.uploadDir, { recursive: true });
    const storedFilename = `${randomUUID()}.pdf`;
    await writeFile(path.join(this.uploadDir, storedFilename), file.buffer);

    try {
      return await this.prisma.book.create({
        data: {
          title,
          description,
          price,
          authorId: user.id,
          categoryId,
          originalFilename: path.basename(file.originalname),
          filePath: storedFilename,
          mimeType: 'application/pdf',
          fileSize: file.size,
          status: 'PENDING',
        },
        include: { category: true },
      });
    } catch (error) {
      await unlink(path.join(this.uploadDir, storedFilename)).catch(() => undefined);
      throw error;
    }
  }

  async updateBook(userId: string | undefined, bookId: string, body: Record<string, unknown>) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR') throw new ForbiddenException('Author account required');
    const book = await this.prisma.book.findFirst({ where: { id: bookId, authorId: user.id } });
    if (!book) throw new NotFoundException('Book not found');

    const data: { title?: string; description?: string; price?: number; categoryId?: string | null; status?: 'PENDING' } = {};
    if (typeof body.title === 'string' && body.title.trim()) data.title = body.title.trim();
    if (typeof body.description === 'string' && body.description.trim()) data.description = body.description.trim();
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0) throw new BadRequestException('Enter a valid price');
      data.price = price;
    }
    if (typeof body.categoryId === 'string') data.categoryId = body.categoryId || null;
    if (book.status === 'REJECTED') data.status = 'PENDING';

    return this.prisma.book.update({ where: { id: bookId }, data, include: { category: true } });
  }

  async deleteBook(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR') throw new ForbiddenException('Author account required');
    const book = await this.prisma.book.findFirst({ where: { id: bookId, authorId: user.id } });
    if (!book) throw new NotFoundException('Book not found');
    if (book.status === 'APPROVED') {
      throw new BadRequestException('Unpublish or ask an administrator to remove an approved book');
    }
    await this.prisma.book.delete({ where: { id: bookId } });
    await unlink(path.join(this.uploadDir, book.filePath)).catch(() => undefined);
    return { success: true };
  }

  async purchase(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER') throw new ForbiddenException('Reader account required');
    const book = await this.prisma.book.findFirst({ where: { id: bookId, status: 'APPROVED' } });
    if (!book) throw new NotFoundException('Book is not available');

    const existing = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    if (existing) return { success: true, alreadyOwned: true, message: 'This book is already in your library' };

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          readerId: user.id,
          total: book.price,
          status: 'COMPLETED',
          items: { create: { bookId: book.id, price: book.price } },
        },
      });
      await tx.libraryItem.create({ data: { userId: user.id, bookId: book.id } });
      return created;
    });
    return { success: true, alreadyOwned: false, order };
  }

  async listLibrary(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER') throw new ForbiddenException('Reader account required');
    return this.prisma.libraryItem.findMany({
      where: { userId: user.id },
      include: {
        book: {
          include: { author: { select: { id: true, name: true } }, category: true },
        },
      },
      orderBy: { purchasedAt: 'desc' },
    });
  }

  async getReadableFile(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER') throw new ForbiddenException('Reader account required');
    const item = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
      include: { book: true },
    });
    if (!item) throw new ForbiddenException('Purchase this book to read it');
    const absolutePath = path.join(this.uploadDir, item.book.filePath);
    const fileStats = await stat(absolutePath).catch(() => null);
    if (!fileStats?.isFile()) throw new NotFoundException('The ebook file is missing');
    return { stream: createReadStream(absolutePath), size: fileStats.size, book: item.book };
  }

  async getProgress(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    const item = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    if (!item) throw new ForbiddenException('Book is not in your library');
    return this.prisma.readingProgress.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
  }

  async saveProgress(userId: string | undefined, bookId: string, pageValue: number) {
    const user = await this.requireUser(userId);
    const pageNumber = Math.max(1, Math.floor(Number(pageValue)));
    if (!Number.isFinite(pageNumber)) throw new BadRequestException('Invalid page number');
    const item = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    if (!item) throw new ForbiddenException('Book is not in your library');
    return this.prisma.readingProgress.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: { userId: user.id, bookId, pageNumber },
      update: { pageNumber },
    });
  }
}
