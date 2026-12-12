import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { execFile } from 'node:child_process';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { PrismaService } from '../prisma/prisma.service.js';

type UploadedPdf = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};
const execFileAsync = promisify(execFile);

@Injectable()
export class BooksService {
  private readonly uploadDir = path.resolve(
    process.env.UPLOAD_DIR || 'uploads',
  );

  constructor(private readonly prisma: PrismaService) {}

  private async requireUser(userId?: string) {
    if (!userId) throw new ForbiddenException('Select a demo account first');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user)
      throw new ForbiddenException(
        'Demo session not found. Please sign in again.',
      );
    return user;
  }

  async listPublished(search?: string, category?: string, sort?: string) {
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
        reviews: { select: { rating: true } },
        _count: { select: { reviews: true } },
      },
      orderBy:
        sort === 'popular'
          ? [{ orderItems: { _count: 'desc' } }, { createdAt: 'desc' }]
          : { createdAt: 'desc' },
    });
  }

  async listPopular() {
    return this.prisma.book.findMany({
      where: { status: 'APPROVED' },
      include: {
        author: { select: { id: true, name: true } },
        category: true,
        reviews: { select: { rating: true } },
        _count: { select: { reviews: true, orderItems: true } },
      },
      orderBy: [{ orderItems: { _count: 'desc' } }, { createdAt: 'desc' }],
      take: 6,
    });
  }

  async getAuthorStats(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    const [books, sales] = await Promise.all([
      this.prisma.book.count({ where: { authorId: user.id } }),
      this.prisma.orderItem.aggregate({
        where: { book: { authorId: user.id } },
        _count: true,
        _sum: { price: true },
      }),
    ]);
    return { books, sales: sales._count, earnings: sales._sum.price ?? 0 };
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

  async createReview(
    userId: string | undefined,
    bookId: string,
    body: { rating?: number; comment?: string },
  ) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER' && user.role !== 'AUTHOR')
      throw new ForbiddenException('Reader or author account required');
    const rating = Math.floor(Number(body.rating));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      throw new BadRequestException('Rating must be between 1 and 5');
    const item = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    if (!item)
      throw new ForbiddenException('Purchase this book before reviewing it');
    return this.prisma.review.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: {
        userId: user.id,
        bookId,
        rating,
        comment: body.comment?.trim() || null,
      },
      update: { rating, comment: body.comment?.trim() || null },
      include: { user: { select: { name: true } } },
    });
  }

  async getCoverFile(id: string) {
    const book = await this.prisma.book.findFirst({
      where: { id, status: 'APPROVED' },
      select: { id: true, coverUrl: true, filePath: true, mimeType: true },
    });
    if (!book) throw new NotFoundException('Cover image not found');
    let coverFilename = book.coverUrl;
    if (!coverFilename) {
      coverFilename = `${book.filePath}.first-page.png`;
      const coverPath = path.join(this.uploadDir, coverFilename);
      if (!(await stat(coverPath).catch(() => null))) {
        const sourcePath = path.join(this.uploadDir, book.filePath);
        await execFileAsync('pdftoppm', [
          '-f',
          '1',
          '-l',
          '1',
          '-singlefile',
          '-png',
          '-r',
          '120',
          sourcePath,
          coverPath.slice(0, -4),
        ]);
      }
      await this.prisma.book.update({
        where: { id: book.id },
        data: { coverUrl: coverFilename },
      });
    }
    const coverPath = path.join(this.uploadDir, coverFilename);
    const fileStats = await stat(coverPath).catch(() => null);
    if (!fileStats?.isFile())
      throw new NotFoundException('Cover image not found');
    const extension = path.extname(coverFilename).toLowerCase();
    const mimeType =
      extension === '.png'
        ? 'image/png'
        : extension === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
    return {
      stream: createReadStream(coverPath),
      size: fileStats.size,
      mimeType,
    };
  }

  async listMyBooks(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    return this.prisma.book.findMany({
      where: { authorId: user.id },
      include: { category: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async uploadBook(
    userId: string | undefined,
    body: Record<string, string>,
    file?: UploadedPdf,
    cover?: UploadedPdf,
  ) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Only authors can upload books');
    if (!file) throw new BadRequestException('Choose a PDF file to upload');
    const looksLikePdf =
      file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (
      !looksLikePdf ||
      (file.mimetype !== 'application/pdf' &&
        !file.originalname.toLowerCase().endsWith('.pdf'))
    ) {
      throw new BadRequestException(
        'Only valid PDF ebooks are supported in this MVP',
      );
    }
    if (
      cover &&
      (!cover.mimetype.startsWith('image/') || cover.size > 5 * 1024 * 1024)
    ) {
      throw new BadRequestException('Cover must be an image smaller than 5 MB');
    }

    const title = body.title?.trim();
    const description = body.description?.trim();
    const price = Number(body.price);
    if (!title || title.length < 2)
      throw new BadRequestException('Book title is required');
    if (!description || description.length < 10) {
      throw new BadRequestException(
        'Description must be at least 10 characters',
      );
    }
    if (!Number.isFinite(price) || price < 0) {
      throw new BadRequestException('Enter a valid non-negative price');
    }

    let categoryId: string | undefined;
    if (body.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: body.categoryId },
      });
      if (!category)
        throw new BadRequestException('Selected category does not exist');
      categoryId = category.id;
    }

    await mkdir(this.uploadDir, { recursive: true });
    const storedFilename = `${randomUUID()}.pdf`;
    await writeFile(path.join(this.uploadDir, storedFilename), file.buffer);
    const coverFilename = cover
      ? `${randomUUID()}${path.extname(cover.originalname).toLowerCase() || '.jpg'}`
      : null;
    if (cover && coverFilename)
      await writeFile(path.join(this.uploadDir, coverFilename), cover.buffer);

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
          coverUrl: coverFilename,
          status: 'PENDING',
        },
        include: { category: true },
      });
    } catch (error) {
      await unlink(path.join(this.uploadDir, storedFilename)).catch(
        () => undefined,
      );
      if (coverFilename)
        await unlink(path.join(this.uploadDir, coverFilename)).catch(
          () => undefined,
        );
      throw error;
    }
  }

  async updateBook(
    userId: string | undefined,
    bookId: string,
    body: Record<string, unknown>,
  ) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, authorId: user.id },
    });
    if (!book) throw new NotFoundException('Book not found');

    const data: {
      title?: string;
      description?: string;
      price?: number;
      categoryId?: string | null;
      status?: 'PENDING';
    } = {};
    if (typeof body.title === 'string' && body.title.trim())
      data.title = body.title.trim();
    if (typeof body.description === 'string' && body.description.trim())
      data.description = body.description.trim();
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price < 0)
        throw new BadRequestException('Enter a valid price');
      data.price = price;
    }
    if (typeof body.categoryId === 'string')
      data.categoryId = body.categoryId || null;
    if (book.status === 'REJECTED') data.status = 'PENDING';

    return this.prisma.book.update({
      where: { id: bookId },
      data,
      include: { category: true },
    });
  }

  async updateCover(
    userId: string | undefined,
    bookId: string,
    cover?: UploadedPdf,
  ) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    if (
      !cover ||
      !cover.mimetype.startsWith('image/') ||
      cover.size > 5 * 1024 * 1024
    ) {
      throw new BadRequestException('Choose an image cover smaller than 5 MB');
    }
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, authorId: user.id },
    });
    if (!book) throw new NotFoundException('Book not found');
    await mkdir(this.uploadDir, { recursive: true });
    const filename = `${randomUUID()}${path.extname(cover.originalname).toLowerCase() || '.jpg'}`;
    await writeFile(path.join(this.uploadDir, filename), cover.buffer);
    await this.prisma.book.update({
      where: { id: book.id },
      data: { coverUrl: filename },
    });
    if (book.coverUrl && !book.coverUrl.endsWith('.pdf.first-page.png'))
      await unlink(path.join(this.uploadDir, book.coverUrl)).catch(
        () => undefined,
      );
    return { coverUrl: filename };
  }

  async deleteBook(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, authorId: user.id },
    });
    if (!book) throw new NotFoundException('Book not found');
    await this.prisma.$transaction(async (tx) => {
      // Order totals remain intact while their line item is removed with the deleted book.
      await tx.orderItem.deleteMany({ where: { bookId: book.id } });
      await tx.book.delete({ where: { id: book.id } });
    });
    await unlink(path.join(this.uploadDir, book.filePath)).catch(
      () => undefined,
    );
    if (book.coverUrl)
      await unlink(path.join(this.uploadDir, book.coverUrl)).catch(
        () => undefined,
      );
    return { success: true };
  }

  async purchase(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER' && user.role !== 'AUTHOR')
      throw new ForbiddenException('Reader or author account required');
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, status: 'APPROVED' },
    });
    if (!book) throw new NotFoundException('Book is not available');

    const existing = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    if (existing)
      return {
        success: true,
        alreadyOwned: true,
        message: 'This book is already in your library',
      };

    const amount = Math.round(book.price * 100);
    if (amount < 100)
      throw new BadRequestException(
        'Book price must be at least Br 1.00 for Chapa test checkout',
      );
    const merchantReference = `SP${randomUUID().replace(/-/g, '').slice(0, 18)}`;
    const callbackBaseUrl =
      process.env.CHAPA_CALLBACK_URL ||
      `${process.env.PUBLIC_BACKEND_URL || 'http://localhost:3000'}/api/payments/chapa/callback`;
    const returnBaseUrl =
      process.env.CHAPA_RETURN_URL ||
      `${process.env.PUBLIC_BACKEND_URL || 'http://localhost:3000'}/api/payments/chapa/return`;
    if (
      !callbackBaseUrl.startsWith('https://') ||
      !returnBaseUrl.startsWith('https://')
    ) {
      throw new BadRequestException(
        'Chapa requires HTTPS callback and return URLs. Set CHAPA_CALLBACK_URL and CHAPA_RETURN_URL to your public HTTPS backend URLs.',
      );
    }
    const callbackUrl = `${callbackBaseUrl}${callbackBaseUrl.includes('?') ? '&' : '?'}merchant_reference=${encodeURIComponent(merchantReference)}`;
    const returnUrl = `${returnBaseUrl}${returnBaseUrl.includes('?') ? '&' : '?'}merchant_reference=${encodeURIComponent(merchantReference)}`;
    const privateKey = process.env.CHAPA_TEST_PRIVATE_KEY;
    if (!privateKey)
      throw new BadRequestException('Chapa test private key is not configured');

    await this.prisma.paymentAttempt.create({
      data: { userId: user.id, bookId: book.id, merchantReference, amount },
    });
    const response = await fetch(
      'https://api.chapa.global/v2/payments/hosted',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${privateKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': merchantReference,
        },
        body: JSON.stringify({
          amount,
          currency: 'ETB',
          merchant_reference: merchantReference,
          customer: {
            first_name: user.name.split(' ')[0],
            last_name: user.name.split(' ').slice(1).join(' ') || user.name,
            email: user.email,
          },
          callback_url: callbackUrl,
          return_url: returnUrl,
          meta: { book_id: book.id, user_id: user.id },
          customization: {
            title: `SelfPublish: ${book.title}`,
            description: 'Online book purchase',
          },
        }),
      },
    );
    const payload = (await response.json()) as {
      status?: string;
      message?: string;
      data?: { checkout_url?: string; chapa_reference?: string };
    };
    if (
      !response.ok ||
      payload.status !== 'success' ||
      !payload.data?.checkout_url
    ) {
      await this.prisma.paymentAttempt.update({
        where: { merchantReference },
        data: { status: 'INITIALIZATION_FAILED' },
      });
      throw new BadRequestException(
        payload.message || 'Chapa could not initialize checkout',
      );
    }
    await this.prisma.paymentAttempt.update({
      where: { merchantReference },
      data: { chapaReference: payload.data.chapa_reference || null },
    });
    return {
      success: true,
      alreadyOwned: false,
      checkoutUrl: payload.data.checkout_url,
      merchantReference,
    };
  }

  async completeChapaPayment(reference?: string, merchantReference?: string) {
    const attempt = reference
      ? await this.prisma.paymentAttempt.findFirst({
          where: { chapaReference: reference },
          include: { book: true },
        })
      : merchantReference
        ? await this.prisma.paymentAttempt.findUnique({
            where: { merchantReference },
            include: { book: true },
          })
        : null;
    if (!attempt) throw new NotFoundException('Payment attempt not found');
    if (attempt.status === 'COMPLETED') return attempt;
    const privateKey = process.env.CHAPA_TEST_PRIVATE_KEY;
    if (!privateKey)
      throw new BadRequestException('Chapa test private key is not configured');
    const paymentReference =
      reference || attempt.chapaReference || attempt.merchantReference;
    const response = await fetch(
      `https://api.chapa.global/v2/payments/${encodeURIComponent(paymentReference)}/verify`,
      { headers: { Authorization: `Bearer ${privateKey}` } },
    );
    const payload = (await response.json()) as {
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        merchant_reference?: string;
      };
      message?: string;
    };
    // console.log('CHAPA VERIFICATION DEBUG:', {
    //   httpStatus: response.status,
    //   response: payload,
    //   paymentReference,
    //   expectedAmount: attempt.amount,
    //   expectedCurrency: attempt.currency,
    // });
    const payment = payload.data;
    if (
      !response.ok ||
      payment?.status !== 'SUCCESS' ||
      payment.amount === undefined ||
      payment.amount < attempt.amount ||
      payment.currency !== attempt.currency ||
      (payment.merchant_reference &&
        payment.merchant_reference !== attempt.merchantReference)
    ) {
      await this.prisma.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: payment?.status || 'FAILED' },
      });
      throw new BadRequestException(
        payload.message || 'Payment was not completed',
      );
    }
    const completed = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.libraryItem.findUnique({
        where: {
          userId_bookId: { userId: attempt.userId, bookId: attempt.bookId },
        },
      });
      if (existing) {
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: { status: 'COMPLETED' },
        });
        return existing;
      }
      const order = await tx.order.create({
        data: {
          readerId: attempt.userId,
          total: attempt.book.price,
          status: 'COMPLETED',
          items: {
            create: { bookId: attempt.bookId, price: attempt.book.price },
          },
        },
      });
      await tx.paymentAttempt.update({
        where: { id: attempt.id },
        data: { status: 'COMPLETED' },
      });
      await tx.libraryItem.create({
        data: { userId: attempt.userId, bookId: attempt.bookId },
      });
      return order;
    });
    return completed;
  }

  async listLibrary(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER' && user.role !== 'AUTHOR')
      throw new ForbiddenException('Reader or author account required');
    return this.prisma.libraryItem.findMany({
      where: { userId: user.id },
      include: {
        book: {
          include: {
            author: { select: { id: true, name: true } },
            category: true,
          },
        },
      },
      orderBy: { purchasedAt: 'desc' },
    });
  }

  async getReadableFile(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN') {
      const book = await this.prisma.book.findUnique({ where: { id: bookId } });
      if (!book) throw new NotFoundException('Book not found');
      const absolutePath = path.join(this.uploadDir, book.filePath);
      const fileStats = await stat(absolutePath).catch(() => null);
      if (!fileStats?.isFile())
        throw new NotFoundException('The ebook file is missing');
      return {
        stream: createReadStream(absolutePath),
        size: fileStats.size,
        book,
      };
    }
    if (user.role !== 'READER' && user.role !== 'AUTHOR')
      throw new ForbiddenException('Reader or author account required');
    const item = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
      include: { book: true },
    });
    if (!item) throw new ForbiddenException('Purchase this book to read it');
    const absolutePath = path.join(this.uploadDir, item.book.filePath);
    const fileStats = await stat(absolutePath).catch(() => null);
    if (!fileStats?.isFile())
      throw new NotFoundException('The ebook file is missing');
    return {
      stream: createReadStream(absolutePath),
      size: fileStats.size,
      book: item.book,
    };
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

  async saveProgress(
    userId: string | undefined,
    bookId: string,
    pageValue: number,
  ) {
    const user = await this.requireUser(userId);
    const pageNumber = Math.max(1, Math.floor(Number(pageValue)));
    if (!Number.isFinite(pageNumber))
      throw new BadRequestException('Invalid page number');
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
