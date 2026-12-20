import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createWriteStream } from 'node:fs';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { PrismaService } from '../prisma/prisma.service.js';
import { FILE_STORAGE } from '../storage/file-storage.js';
import type { FileStorage } from '../storage/file-storage.js';

type UploadedPdf = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};
const execFileAsync = promisify(execFile);

@Injectable()
export class BooksService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  private async deleteStoredFiles(keys: string[]) {
    const results = await Promise.allSettled(
      keys.map((key) => this.storage.delete(key)),
    );
    const errors = results.flatMap((result) =>
      result.status === 'rejected' ? [result.reason] : [],
    );
    if (errors.length)
      throw new AggregateError(errors, 'Failed to delete stored files');
  }

  private async rollbackStoredFiles(
    keys: string[],
    cause: unknown,
    message: string,
  ): Promise<never> {
    try {
      await this.deleteStoredFiles(keys);
    } catch (cleanupError) {
      throw new AggregateError([cause, cleanupError], message);
    }
    throw cause;
  }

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
    const [books, sales, unseenRejections] = await Promise.all([
      this.prisma.book.count({ where: { authorId: user.id } }),
      this.prisma.orderItem.aggregate({
        where: { book: { authorId: user.id } },
        _count: true,
        _sum: { price: true },
      }),
      this.prisma.book.count({
        where: {
          authorId: user.id,
          status: 'REJECTED',
          rejectionSeen: false,
        },
      }),
    ]);
    return {
      books,
      sales: sales._count,
      earnings: sales._sum.price ?? 0,
      unseenRejections,
    };
  }

  async markRejectionsSeen(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    await this.prisma.book.updateMany({
      where: {
        authorId: user.id,
        status: 'REJECTED',
        rejectionSeen: false,
      },
      data: { rejectionSeen: true },
    });
    return { success: true };
  }

  async listCategories() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async listAuthors() {
    const authors = await this.prisma.user.findMany({
      where: { role: 'AUTHOR', accountStatus: 'APPROVED' },
      select: {
        id: true,
        name: true,
        bio: true,
        createdAt: true,
        books: {
          where: { status: 'APPROVED' },
          select: {
            createdAt: true,
            _count: { select: { orderItems: true } },
            reviews: { select: { rating: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return authors.map((author) => {
      const bookCount = author.books.length;
      const salesCount = author.books.reduce(
        (sum, book) => sum + book._count.orderItems,
        0,
      );
      const allRatings = author.books.flatMap((book) =>
        book.reviews.map((review) => review.rating),
      );
      const reviewCount = allRatings.length;
      const averageRating = reviewCount
        ? allRatings.reduce((sum, r) => sum + r, 0) / reviewCount
        : null;
      const latestBookAt = author.books.reduce<Date | null>(
        (latest, book) =>
          !latest || book.createdAt > latest ? book.createdAt : latest,
        null,
      );
      return {
        id: author.id,
        name: author.name,
        bio: author.bio,
        createdAt: author.createdAt,
        bookCount,
        salesCount,
        reviewCount,
        averageRating,
        latestBookAt,
      };
    });
  }

  async getAuthorProfile(id: string) {
    const author = await this.prisma.user.findFirst({
      where: { id, role: 'AUTHOR', accountStatus: 'APPROVED' },
      select: {
        id: true,
        name: true,
        bio: true,
        createdAt: true,
        books: {
          where: { status: 'APPROVED' },
          include: {
            author: { select: { id: true, name: true } },
            category: true,
            reviews: { select: { rating: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!author) throw new NotFoundException('Author not found');
    return author;
  }

  async getMyAuthorProfile(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    return {
      id: user.id,
      name: user.name,
      bio: user.bio,
    };
  }

  async updateAuthorBio(userId: string | undefined, bio?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    const trimmed = typeof bio === 'string' ? bio.trim() : '';
    if (trimmed.length > 500)
      throw new BadRequestException('Bio must be 500 characters or fewer');
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { bio: trimmed || null },
      select: { id: true, name: true, bio: true },
    });
    return updated;
  }

  async getPublishedBook(id: string) {
    const book = await this.prisma.book.findFirst({
      where: { id, status: 'APPROVED' },
      include: {
        author: { select: { id: true, name: true } },
        category: true,
        reviews: {
          include: {
            user: { select: { id: true, name: true, role: true } },
            replies: {
              include: { user: { select: { id: true, name: true, role: true } } },
              orderBy: { createdAt: 'asc' },
            },
          },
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
    if (
      user.role !== 'READER' &&
      user.role !== 'AUTHOR' &&
      user.role !== 'ADMIN'
    )
      throw new ForbiddenException('Reader, author, or admin account required');
    const rating = Math.floor(Number(body.rating));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      throw new BadRequestException('Rating must be between 1 and 5');
    if (user.role !== 'ADMIN') {
      const item = await this.prisma.libraryItem.findUnique({
        where: { userId_bookId: { userId: user.id, bookId } },
      });
      if (!item)
        throw new ForbiddenException('Purchase this book before reviewing it');
    }
    return this.prisma.review.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: {
        userId: user.id,
        bookId,
        rating,
        comment: body.comment?.trim() || null,
      },
      update: { rating, comment: body.comment?.trim() || null },
      include: {
        user: { select: { id: true, name: true, role: true } },
        replies: {
          include: { user: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async updateReview(
    userId: string | undefined,
    bookId: string,
    reviewId: string,
    body: { rating?: number; comment?: string },
  ) {
    const user = await this.requireUser(userId);
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, bookId },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.userId !== user.id)
      throw new ForbiddenException('You can only edit your own review');
    const rating = Math.floor(Number(body.rating ?? review.rating));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      throw new BadRequestException('Rating must be between 1 and 5');
    return this.prisma.review.update({
      where: { id: review.id },
      data: {
        rating,
        comment:
          body.comment !== undefined
            ? body.comment.trim() || null
            : review.comment,
      },
      include: {
        user: { select: { id: true, name: true, role: true } },
        replies: {
          include: { user: { select: { id: true, name: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async deleteReview(
    userId: string | undefined,
    bookId: string,
    reviewId: string,
  ) {
    const user = await this.requireUser(userId);
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, bookId },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.userId !== user.id && user.role !== 'ADMIN')
      throw new ForbiddenException('You can only delete your own review');
    await this.prisma.review.delete({ where: { id: review.id } });
    return { success: true };
  }

  async addReviewReply(
    userId: string | undefined,
    bookId: string,
    reviewId: string,
    bodyText?: string,
  ) {
    const user = await this.requireUser(userId);
    const body = typeof bodyText === 'string' ? bodyText.trim() : '';
    if (!body) throw new BadRequestException('Reply text is required');
    if (body.length > 1000)
      throw new BadRequestException('Reply must be 1000 characters or fewer');
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, bookId },
    });
    if (!review) throw new NotFoundException('Review not found');
    return this.prisma.reviewReply.create({
      data: { reviewId: review.id, userId: user.id, body },
      include: { user: { select: { id: true, name: true, role: true } } },
    });
  }

  async deleteReviewReply(
    userId: string | undefined,
    bookId: string,
    reviewId: string,
    replyId: string,
  ) {
    const user = await this.requireUser(userId);
    const reply = await this.prisma.reviewReply.findFirst({
      where: { id: replyId, reviewId, review: { bookId } },
    });
    if (!reply) throw new NotFoundException('Reply not found');
    if (reply.userId !== user.id && user.role !== 'ADMIN')
      throw new ForbiddenException('You can only delete your own reply');
    await this.prisma.reviewReply.delete({ where: { id: reply.id } });
    return { success: true };
  }

  async getMySupportMessages(userId?: string) {
    const user = await this.requireUser(userId);
    return this.prisma.supportMessage.findMany({
      where: { userId: user.id },
      include: { sender: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  async sendSupportMessage(userId: string | undefined, bodyText?: string) {
    const user = await this.requireUser(userId);
    const body = typeof bodyText === 'string' ? bodyText.trim() : '';
    if (!body) throw new BadRequestException('Message cannot be empty');
    if (body.length > 2000)
      throw new BadRequestException('Message must be 2000 characters or fewer');
    return this.prisma.supportMessage.create({
      data: {
        userId: user.id,
        senderId: user.id,
        body,
        seenByAdmin: false,
      },
      include: { sender: { select: { id: true, name: true, role: true } } },
    });
  }

  async getCoverFile(id: string) {
    const book = await this.prisma.book.findUnique({
      where: { id },
      select: { id: true, coverUrl: true, filePath: true, mimeType: true },
    });
    if (!book) throw new NotFoundException('Cover image not found');
    let coverFilename = book.coverUrl;
    if (!coverFilename) {
      coverFilename = `${book.filePath}.first-page.png`;
      if (!(await this.storage.exists(coverFilename))) {
        const tempDirectory = await mkdtemp(
          path.join(tmpdir(), 'selfpublish-cover-'),
        );
        try {
          const source = await this.storage.get(book.filePath);
          if (!source) throw new NotFoundException('The ebook file is missing');
          const sourcePath = path.join(tempDirectory, 'source.pdf');
          const outputPrefix = path.join(tempDirectory, 'first-page');
          await pipeline(source.stream, createWriteStream(sourcePath));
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
            outputPrefix,
          ]);
          await this.storage.put(
            coverFilename,
            await readFile(`${outputPrefix}.png`),
            book.id,
          );
        } finally {
          await rm(tempDirectory, { recursive: true, force: true });
        }
      }
      await this.prisma.book.update({
        where: { id: book.id },
        data: { coverUrl: coverFilename },
      });
    }
    const coverFile = await this.storage.get(coverFilename);
    if (!coverFile) throw new NotFoundException('Cover image not found');
    const extension = path.extname(coverFilename).toLowerCase();
    const mimeType =
      extension === '.png'
        ? 'image/png'
        : extension === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
    return {
      stream: coverFile.stream,
      size: coverFile.size,
      mimeType,
    };
  }

  async listMyBooks(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR')
      throw new ForbiddenException('Author account required');
    const books = await this.prisma.book.findMany({
      where: { authorId: user.id },
      include: {
        category: true,
        orderItems: { select: { price: true } },
        reviews: { select: { rating: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return books.map(({ orderItems, reviews, ...book }) => {
      const salesCount = orderItems.length;
      const revenue = orderItems.reduce((sum, item) => sum + item.price, 0);
      const reviewCount = reviews.length;
      const averageRating = reviewCount
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount
        : null;
      return {
        ...book,
        salesCount,
        revenue,
        reviewCount,
        averageRating,
      };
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
    if (
      file.size > 5 * 1024 * 1024 ||
      file.buffer.byteLength > 5 * 1024 * 1024
    ) {
      throw new BadRequestException('PDF files cannot be larger than 5 MB');
    }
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

    const storedFilename = `${randomUUID()}.pdf`;
    const coverFilename = cover
      ? `${randomUUID()}${path.extname(cover.originalname).toLowerCase() || '.jpg'}`
      : null;

    let createdBook: { id: string } | null = null;
    try {
      const book = await this.prisma.book.create({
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
      createdBook = book;
      await this.storage.put(storedFilename, file.buffer, book.id);
      if (cover && coverFilename)
        await this.storage.put(coverFilename, cover.buffer, book.id);
      return book;
    } catch (error) {
      if (createdBook) {
        try {
          await this.prisma.book.delete({ where: { id: createdBook.id } });
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            'Book creation failed and the new book could not be removed',
          );
        }
      }
      return this.rollbackStoredFiles(
        [storedFilename, ...(coverFilename ? [coverFilename] : [])],
        error,
        'Book creation failed and uploaded files could not be removed',
      );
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
    const filename = `${randomUUID()}${path.extname(cover.originalname).toLowerCase() || '.jpg'}`;
    await this.storage.put(filename, cover.buffer, book.id);
    try {
      await this.prisma.book.update({
        where: { id: book.id },
        data: { coverUrl: filename },
      });
    } catch (error) {
      return this.rollbackStoredFiles(
        [filename],
        error,
        'Cover update failed and the uploaded cover could not be removed',
      );
    }
    if (book.coverUrl && !book.coverUrl.endsWith('.pdf.first-page.png'))
      await this.storage.delete(book.coverUrl);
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
    await this.deleteStoredFiles([
      book.filePath,
      ...(book.coverUrl ? [book.coverUrl] : []),
    ]);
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
    const [items, progresses] = await Promise.all([
      this.prisma.libraryItem.findMany({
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
      }),
      this.prisma.readingProgress.findMany({
        where: { userId: user.id },
        select: {
          bookId: true,
          pageNumber: true,
          totalPages: true,
          updatedAt: true,
        },
      }),
    ]);
    const progressByBook = new Map(progresses.map((p) => [p.bookId, p]));
    return items.map((item) => {
      const progress = progressByBook.get(item.bookId);
      return {
        ...item,
        progress: progress
          ? {
              pageNumber: progress.pageNumber,
              totalPages: progress.totalPages,
              updatedAt: progress.updatedAt,
            }
          : null,
      };
    });
  }

  private readonly pageCountCache = new Map<string, number>();

  private async getPdfPageCount(book: {
    id: string;
    filePath: string;
    updatedAt: Date;
  }): Promise<number> {
    const cacheKey = `${book.id}:${book.updatedAt.getTime()}`;
    const cached = this.pageCountCache.get(cacheKey);
    if (cached) return cached;

    const tempDirectory = await mkdtemp(
      path.join(tmpdir(), 'selfpublish-pages-'),
    );
    try {
      const source = await this.storage.get(book.filePath);
      if (!source) throw new NotFoundException('The ebook file is missing');
      const sourcePath = path.join(tempDirectory, 'source.pdf');
      await pipeline(source.stream, createWriteStream(sourcePath));
      const { stdout } = await execFileAsync('pdfinfo', [sourcePath]);
      const match = stdout.match(/^Pages:\s+(\d+)/m);
      const totalPages = match ? Math.max(1, Number(match[1])) : 1;
      this.pageCountCache.set(cacheKey, totalPages);
      return totalPages;
    } finally {
      await rm(tempDirectory, { recursive: true, force: true });
    }
  }

  private async requireReadableBook(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN') {
      const adminBook = await this.prisma.book.findUnique({
        where: { id: bookId },
      });
      if (!adminBook) throw new NotFoundException('Book not found');
      return adminBook;
    }
    if (user.role !== 'READER' && user.role !== 'AUTHOR') {
      throw new ForbiddenException('Reader or author account required');
    }
    const ownedBook = await this.prisma.book.findUnique({
      where: { id: bookId },
    });
    if (ownedBook && ownedBook.authorId === user.id) {
      return ownedBook;
    }
    const item = await this.prisma.libraryItem.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
      include: { book: true },
    });
    if (!item) throw new ForbiddenException('Purchase this book to read it');
    return item.book;
  }

  async getReadableBookInfo(userId: string | undefined, bookId: string) {
    const book = await this.requireReadableBook(userId, bookId);
    const totalPages = await this.getPdfPageCount(book);
    return {
      id: book.id,
      title: book.title,
      totalPages,
    };
  }

  private computeSamplePageLimit(totalPages: number): number {
    if (totalPages <= 1) return 1;
    return Math.min(10, Math.max(1, Math.floor(totalPages * 0.25)));
  }

  private async renderAndCachePage(
    book: { id: string; filePath: string },
    pageNumber: number,
  ) {
    const pageKey = `${book.filePath}.page-${pageNumber}.png`;
    if (!(await this.storage.exists(pageKey))) {
      const tempDirectory = await mkdtemp(
        path.join(tmpdir(), 'selfpublish-page-'),
      );
      try {
        const source = await this.storage.get(book.filePath);
        if (!source) throw new NotFoundException('The ebook file is missing');
        const sourcePath = path.join(tempDirectory, 'source.pdf');
        const outputPrefix = path.join(tempDirectory, 'page');
        await pipeline(source.stream, createWriteStream(sourcePath));
        await execFileAsync('pdftoppm', [
          '-f',
          String(pageNumber),
          '-l',
          String(pageNumber),
          '-singlefile',
          '-png',
          '-r',
          '150',
          sourcePath,
          outputPrefix,
        ]);
        await this.storage.put(
          pageKey,
          await readFile(`${outputPrefix}.png`),
          book.id,
        );
      } finally {
        await rm(tempDirectory, { recursive: true, force: true });
      }
    }

    const rendered = await this.storage.get(pageKey);
    if (!rendered) throw new NotFoundException('Rendered page is missing');
    return rendered;
  }

  async getSampleBookInfo(bookId: string) {
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, status: 'APPROVED' },
      select: { id: true, title: true, filePath: true, updatedAt: true },
    });
    if (!book) throw new NotFoundException('Book not found');
    const totalPages = await this.getPdfPageCount(book);
    const samplePages = this.computeSamplePageLimit(totalPages);
    return {
      id: book.id,
      title: book.title,
      totalPages,
      samplePages,
    };
  }

  async getSampleRenderedPage(bookId: string, pageValue: string | number) {
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, status: 'APPROVED' },
      select: { id: true, filePath: true, updatedAt: true },
    });
    if (!book) throw new NotFoundException('Book not found');
    const pageNumber = Math.floor(Number(pageValue));
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new BadRequestException('Invalid page number');
    }
    const totalPages = await this.getPdfPageCount(book);
    const samplePages = this.computeSamplePageLimit(totalPages);
    if (pageNumber > samplePages) {
      throw new ForbiddenException('Purchase this book to read further');
    }
    return this.renderAndCachePage(book, pageNumber);
  }

  async getRenderedPage(
    userId: string | undefined,
    bookId: string,
    pageValue: string | number,
  ) {
    const book = await this.requireReadableBook(userId, bookId);
    const pageNumber = Math.floor(Number(pageValue));
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new BadRequestException('Invalid page number');
    }
    const totalPages = await this.getPdfPageCount(book);
    if (pageNumber > totalPages) {
      throw new NotFoundException('Page not found');
    }
    return this.renderAndCachePage(book, pageNumber);
  }

  async getReadableFile(userId: string | undefined, bookId: string) {
    const book = await this.requireReadableBook(userId, bookId);
    const file = await this.storage.get(book.filePath);
    if (!file) throw new NotFoundException('The ebook file is missing');
    return {
      ...file,
      book,
    };
  }

  async getProgress(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    await this.requireReadableBook(userId, bookId);
    return this.prisma.readingProgress.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
  }

  async saveProgress(
    userId: string | undefined,
    bookId: string,
    pageValue: number,
    totalPagesValue?: number,
  ) {
    const user = await this.requireUser(userId);
    const pageNumber = Math.max(1, Math.floor(Number(pageValue)));
    if (!Number.isFinite(pageNumber))
      throw new BadRequestException('Invalid page number');
    const parsedTotal =
      totalPagesValue !== undefined ? Math.floor(Number(totalPagesValue)) : NaN;
    const totalPages =
      Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : undefined;
    await this.requireReadableBook(userId, bookId);
    return this.prisma.readingProgress.upsert({
      where: { userId_bookId: { userId: user.id, bookId } },
      create: {
        userId: user.id,
        bookId,
        pageNumber,
        ...(totalPages ? { totalPages } : {}),
      },
      update: {
        pageNumber,
        ...(totalPages ? { totalPages } : {}),
      },
    });
  }

  async getBookmarks(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    await this.requireReadableBook(userId, bookId);
    return this.prisma.bookmark.findMany({
      where: { userId: user.id, bookId },
      orderBy: { pageNumber: 'asc' },
    });
  }

  async addBookmark(
    userId: string | undefined,
    bookId: string,
    body: { pageNumber?: number; label?: string },
  ) {
    const user = await this.requireUser(userId);
    await this.requireReadableBook(userId, bookId);
    const pageNumber = Math.max(1, Math.floor(Number(body.pageNumber)));
    if (!Number.isFinite(pageNumber)) {
      throw new BadRequestException('Invalid page number');
    }
    const label =
      typeof body.label === 'string' && body.label.trim()
        ? body.label.trim().slice(0, 80)
        : null;
    return this.prisma.bookmark.upsert({
      where: { userId_bookId_pageNumber: { userId: user.id, bookId, pageNumber } },
      create: { userId: user.id, bookId, pageNumber, label },
      update: { label },
    });
  }

  async deleteBookmark(
    userId: string | undefined,
    bookId: string,
    pageValue: string | number,
  ) {
    const user = await this.requireUser(userId);
    await this.requireReadableBook(userId, bookId);
    const pageNumber = Math.floor(Number(pageValue));
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new BadRequestException('Invalid page number');
    }
    await this.prisma.bookmark.deleteMany({
      where: { userId: user.id, bookId, pageNumber },
    });
    return { success: true };
  }

  async getFavorites(userId?: string) {
    const user = await this.requireUser(userId);
    const [books, authors, starredReviews] = await Promise.all([
      this.prisma.favoriteBook.findMany({
        where: { userId: user.id },
        include: {
          book: {
            include: {
              author: { select: { id: true, name: true } },
              category: true,
              reviews: { select: { rating: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.favoriteAuthor.findMany({
        where: { userId: user.id },
        include: {
          author: {
            select: {
              id: true,
              name: true,
              bio: true,
              _count: { select: { books: { where: { status: 'APPROVED' } } } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.starredReview.findMany({
        where: { userId: user.id },
        include: {
          review: {
            include: {
              user: { select: { id: true, name: true, role: true } },
              book: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      books: books.map((entry) => entry.book),
      authors: authors.map((entry) => ({
        id: entry.author.id,
        name: entry.author.name,
        bio: entry.author.bio,
        bookCount: entry.author._count.books,
      })),
      starredReviews: starredReviews.map((entry) => entry.review),
    };
  }

  async toggleFavoriteBook(userId: string | undefined, bookId: string) {
    const user = await this.requireUser(userId);
    const existing = await this.prisma.favoriteBook.findUnique({
      where: { userId_bookId: { userId: user.id, bookId } },
    });
    if (existing) {
      await this.prisma.favoriteBook.delete({ where: { id: existing.id } });
      return { favorited: false };
    }
    await this.prisma.favoriteBook.create({
      data: { userId: user.id, bookId },
    });
    return { favorited: true };
  }

  async toggleFavoriteAuthor(userId: string | undefined, authorId: string) {
    const user = await this.requireUser(userId);
    const existing = await this.prisma.favoriteAuthor.findUnique({
      where: { userId_authorId: { userId: user.id, authorId } },
    });
    if (existing) {
      await this.prisma.favoriteAuthor.delete({ where: { id: existing.id } });
      return { favorited: false };
    }
    await this.prisma.favoriteAuthor.create({
      data: { userId: user.id, authorId },
    });
    return { favorited: true };
  }

  async toggleStarredReview(userId: string | undefined, reviewId: string) {
    const user = await this.requireUser(userId);
    const existing = await this.prisma.starredReview.findUnique({
      where: { userId_reviewId: { userId: user.id, reviewId } },
    });
    if (existing) {
      await this.prisma.starredReview.delete({ where: { id: existing.id } });
      return { starred: false };
    }
    await this.prisma.starredReview.create({
      data: { userId: user.id, reviewId },
    });
    return { starred: true };
  }

  async reportReview(
    userId: string | undefined,
    bookId: string,
    reviewId: string,
    reasonInput?: string,
  ) {
    const user = await this.requireUser(userId);
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, bookId },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.userId === user.id) {
      throw new BadRequestException('You cannot report your own review');
    }
    const reason =
      typeof reasonInput === 'string' && reasonInput.trim()
        ? reasonInput.trim().slice(0, 500)
        : 'Inappropriate or abusive comment';
    return this.prisma.reviewReport.upsert({
      where: { reviewId_reporterId: { reviewId, reporterId: user.id } },
      create: { reviewId, reporterId: user.id, reason, status: 'OPEN' },
      update: { reason, status: 'OPEN' },
    });
  }

  async purchaseWishlistBooks(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'READER' && user.role !== 'AUTHOR') {
      throw new ForbiddenException('Reader or author account required');
    }
    const [favorites, ownedItems] = await Promise.all([
      this.prisma.favoriteBook.findMany({
        where: { userId: user.id },
        include: { book: true },
      }),
      this.prisma.libraryItem.findMany({
        where: { userId: user.id },
        select: { bookId: true },
      }),
    ]);
    const ownedIds = new Set(ownedItems.map((item) => item.bookId));
    const booksToBuy = favorites
      .map((entry) => entry.book)
      .filter(
        (book) =>
          book.status === 'APPROVED' &&
          book.authorId !== user.id &&
          !ownedIds.has(book.id),
      );
    if (!booksToBuy.length) {
      throw new BadRequestException(
        'No unowned approved books found in your wishlist.',
      );
    }
    const total = booksToBuy.reduce((sum, book) => sum + book.price, 0);
    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          readerId: user.id,
          total,
          status: 'COMPLETED',
          items: {
            create: booksToBuy.map((book) => ({
              bookId: book.id,
              price: book.price,
            })),
          },
        },
        include: { items: true },
      });
      await tx.libraryItem.createMany({
        data: booksToBuy.map((book) => ({
          userId: user.id,
          bookId: book.id,
        })),
        skipDuplicates: true,
      });
      return created;
    });
    return {
      success: true,
      purchasedCount: booksToBuy.length,
      total,
      orderId: order.id,
      bookIds: booksToBuy.map((book) => book.id),
    };
  }

  async getMyPayouts(userId?: string) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR') {
      throw new ForbiddenException('Author account required');
    }
    const [salesAgg, requests] = await Promise.all([
      this.prisma.orderItem.aggregate({
        where: { book: { authorId: user.id } },
        _sum: { price: true },
      }),
      this.prisma.payoutRequest.findMany({
        where: { authorId: user.id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const totalEarned = salesAgg._sum.price ?? 0;
    const paidOut = requests
      .filter((r) => r.status === 'PAID')
      .reduce((sum, r) => sum + r.amount, 0);
    const pendingPayout = requests
      .filter((r) => r.status === 'PENDING')
      .reduce((sum, r) => sum + r.amount, 0);
    const availableBalance = Math.max(0, totalEarned - paidOut - pendingPayout);
    return {
      totalEarned,
      paidOut,
      pendingPayout,
      availableBalance,
      requests,
    };
  }

  async requestPayout(
    userId: string | undefined,
    body: { amount?: number; method?: string; accountDetails?: string },
  ) {
    const user = await this.requireUser(userId);
    if (user.role !== 'AUTHOR') {
      throw new ForbiddenException('Author account required');
    }
    const amount = Number(body.amount);
    const method = typeof body.method === 'string' ? body.method.trim() : '';
    const accountDetails =
      typeof body.accountDetails === 'string' ? body.accountDetails.trim() : '';
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Enter a valid payout amount.');
    }
    if (!method) {
      throw new BadRequestException('Select a payout method.');
    }
    if (accountDetails.length < 4) {
      throw new BadRequestException('Enter valid account details.');
    }
    const summary = await this.getMyPayouts(userId);
    if (amount > summary.availableBalance + 0.001) {
      throw new BadRequestException(
        'Requested amount exceeds your available balance.',
      );
    }
    return this.prisma.payoutRequest.create({
      data: {
        authorId: user.id,
        amount: Math.round(amount * 100) / 100,
        method,
        accountDetails: accountDetails.slice(0, 200),
        status: 'PENDING',
      },
    });
  }
}
