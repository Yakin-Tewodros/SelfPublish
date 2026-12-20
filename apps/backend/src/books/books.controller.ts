import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Redirect,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { BooksService } from './books.service.js';

type UploadedPdf = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};
type UploadedAsset = UploadedPdf;

@Controller()
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get('categories')
  getCategories() {
    return this.books.listCategories();
  }

  @Get('authors')
  getAuthors() {
    return this.books.listAuthors();
  }

  @Get('authors/me/profile')
  getMyAuthorProfile(@Headers('x-user-id') userId?: string) {
    return this.books.getMyAuthorProfile(userId);
  }

  @Patch('authors/me/bio')
  updateAuthorBio(
    @Headers('x-user-id') userId: string | undefined,
    @Body('bio') bio?: string,
  ) {
    return this.books.updateAuthorBio(userId, bio);
  }

  @Get('authors/:id')
  getAuthorProfile(@Param('id') id: string) {
    return this.books.getAuthorProfile(id);
  }

  @Get('books')
  getBooks(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('sort') sort?: string,
  ) {
    return this.books.listPublished(search, category, sort);
  }

  @Get('books/popular')
  getPopularBooks() {
    return this.books.listPopular();
  }

  @Get('books/stats')
  getAuthorStats(@Headers('x-user-id') userId?: string) {
    return this.books.getAuthorStats(userId);
  }

  @Get('books/:id/cover')
  @Header('Content-Disposition', 'inline')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  async cover(@Param('id') id: string) {
    const file = await this.books.getCoverFile(id);
    return new StreamableFile(file.stream, {
      type: file.mimeType,
      disposition: 'inline',
    });
  }

  @Post('books/:id/reviews')
  createReview(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Body() body: { rating?: number; comment?: string },
  ) {
    return this.books.createReview(userId, id, body);
  }

  @Patch('books/:id/reviews/:reviewId')
  updateReview(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Param('reviewId') reviewId: string,
    @Body() body: { rating?: number; comment?: string },
  ) {
    return this.books.updateReview(userId, id, reviewId, body);
  }

  @Delete('books/:id/reviews/:reviewId')
  deleteReview(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Param('reviewId') reviewId: string,
  ) {
    return this.books.deleteReview(userId, id, reviewId);
  }

  @Post('books/:id/reviews/:reviewId/replies')
  addReviewReply(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Param('reviewId') reviewId: string,
    @Body('body') body?: string,
  ) {
    return this.books.addReviewReply(userId, id, reviewId, body);
  }

  @Post('books/:id/reviews/:reviewId/report')
  reportReview(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Param('reviewId') reviewId: string,
    @Body('reason') reason?: string,
  ) {
    return this.books.reportReview(userId, id, reviewId, reason);
  }

  @Delete('books/:id/reviews/:reviewId/replies/:replyId')
  deleteReviewReply(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Param('reviewId') reviewId: string,
    @Param('replyId') replyId: string,
  ) {
    return this.books.deleteReviewReply(userId, id, reviewId, replyId);
  }

  @Get('support/messages')
  getMySupportMessages(@Headers('x-user-id') userId?: string) {
    return this.books.getMySupportMessages(userId);
  }

  @Post('support/messages')
  sendSupportMessage(
    @Headers('x-user-id') userId: string | undefined,
    @Body('body') body?: string,
  ) {
    return this.books.sendSupportMessage(userId, body);
  }

  @Get('books/mine')
  getMyBooks(@Headers('x-user-id') userId?: string) {
    return this.books.listMyBooks(userId);
  }

  @Post('books/mine/seen-rejections')
  markRejectionsSeen(@Headers('x-user-id') userId?: string) {
    return this.books.markRejectionsSeen(userId);
  }

  @Post('books/upload')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'file', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
      ],
      { limits: { fileSize: 5 * 1024 * 1024 } },
    ),
  )
  uploadBook(
    @Headers('x-user-id') userId: string | undefined,
    @Body() body: Record<string, string>,
    @UploadedFiles() files?: { file?: UploadedPdf[]; cover?: UploadedAsset[] },
  ) {
    return this.books.uploadBook(
      userId,
      body,
      files?.file?.[0],
      files?.cover?.[0],
    );
  }

  @Patch('books/:id')
  updateBook(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.books.updateBook(userId, id, body);
  }

  @Delete('books/:id')
  deleteBook(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.books.deleteBook(userId, id);
  }

  @Patch('books/:id/cover')
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'cover', maxCount: 1 }], {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  updateCover(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @UploadedFiles() files?: { cover?: UploadedAsset[] },
  ) {
    return this.books.updateCover(userId, id, files?.cover?.[0]);
  }

  @Get('books/:id/sample/info')
  getSampleBookInfo(@Param('id') id: string) {
    return this.books.getSampleBookInfo(id);
  }

  @Get('books/:id/sample/pages/:page')
  @Header('Content-Type', 'image/png')
  @Header('Content-Disposition', 'inline')
  @Header('Cache-Control', 'public, max-age=86400')
  async getSampleRenderedPage(
    @Param('id') id: string,
    @Param('page') page: string,
  ) {
    const file = await this.books.getSampleRenderedPage(id, page);
    return new StreamableFile(file.stream, {
      type: 'image/png',
      disposition: 'inline',
      length: file.size,
    });
  }

  @Get('books/:id')
  getBook(@Param('id') id: string) {
    return this.books.getPublishedBook(id);
  }

  @Post('books/:id/purchase')
  purchase(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    return this.books.purchase(userId, id);
  }

  @Get('payments/chapa/return')
  @Redirect()
  async chapaReturn(
    @Query('ref') ref?: string,
    @Query('reference') reference?: string,
    @Query('merchant_reference') merchantReference?: string,
  ) {
    await this.books.completeChapaPayment(reference || ref, merchantReference);
    return {
      url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/library?payment=success`,
      statusCode: 302,
    };
  }

  @Post('payments/chapa/callback')
  async chapaCallback(
    @Body()
    body: {
      ref?: string;
      reference?: string;
      chapa_reference?: string;
      merchant_reference?: string;
    },
  ) {
    return this.books.completeChapaPayment(
      body.reference || body.chapa_reference || body.ref,
      body.merchant_reference,
    );
  }

  @Get('library')
  getLibrary(@Headers('x-user-id') userId?: string) {
    return this.books.listLibrary(userId);
  }

  @Get('library/:bookId/info')
  getReadableBookInfo(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
  ) {
    return this.books.getReadableBookInfo(userId, bookId);
  }

  @Get('library/:bookId/pages/:page')
  @Header('Content-Type', 'image/png')
  @Header('Content-Disposition', 'inline')
  @Header('Cache-Control', 'private, max-age=86400')
  async getRenderedPage(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
    @Param('page') page: string,
  ) {
    const file = await this.books.getRenderedPage(userId, bookId, page);
    return new StreamableFile(file.stream, {
      type: 'image/png',
      disposition: 'inline',
      length: file.size,
    });
  }

  @Get('library/:bookId/progress')
  getProgress(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
  ) {
    return this.books.getProgress(userId, bookId);
  }

  @Post('library/:bookId/progress')
  saveProgress(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
    @Body() body: { pageNumber: number; totalPages?: number },
  ) {
    return this.books.saveProgress(
      userId,
      bookId,
      body.pageNumber,
      body.totalPages,
    );
  }

  @Get('library/:bookId/bookmarks')
  getBookmarks(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
  ) {
    return this.books.getBookmarks(userId, bookId);
  }

  @Post('library/:bookId/bookmarks')
  addBookmark(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
    @Body() body: { pageNumber?: number; label?: string },
  ) {
    return this.books.addBookmark(userId, bookId, body);
  }

  @Delete('library/:bookId/bookmarks/:pageNumber')
  deleteBookmark(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
    @Param('pageNumber') pageNumber: string,
  ) {
    return this.books.deleteBookmark(userId, bookId, pageNumber);
  }

  @Get('favorites')
  getFavorites(@Headers('x-user-id') userId?: string) {
    return this.books.getFavorites(userId);
  }

  @Post('favorites/books/:bookId')
  toggleFavoriteBook(
    @Headers('x-user-id') userId: string | undefined,
    @Param('bookId') bookId: string,
  ) {
    return this.books.toggleFavoriteBook(userId, bookId);
  }

  @Post('favorites/authors/:authorId')
  toggleFavoriteAuthor(
    @Headers('x-user-id') userId: string | undefined,
    @Param('authorId') authorId: string,
  ) {
    return this.books.toggleFavoriteAuthor(userId, authorId);
  }

  @Post('favorites/reviews/:reviewId')
  toggleStarredReview(
    @Headers('x-user-id') userId: string | undefined,
    @Param('reviewId') reviewId: string,
  ) {
    return this.books.toggleStarredReview(userId, reviewId);
  }

  @Post('favorites/books/purchase-all')
  purchaseWishlistBooks(@Headers('x-user-id') userId?: string) {
    return this.books.purchaseWishlistBooks(userId);
  }

  @Get('payouts/mine')
  getMyPayouts(@Headers('x-user-id') userId?: string) {
    return this.books.getMyPayouts(userId);
  }

  @Post('payouts/request')
  requestPayout(
    @Headers('x-user-id') userId: string | undefined,
    @Body() body: { amount?: number; method?: string; accountDetails?: string },
  ) {
    return this.books.requestPayout(userId, body);
  }
}
