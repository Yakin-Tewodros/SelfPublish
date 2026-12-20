import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  private async ensureAdmin(userId?: string) {
    if (!userId)
      throw new ForbiddenException('Select the admin demo account first');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== 'ADMIN')
      throw new ForbiddenException('Administrator access required');
    return user;
  }

  @Get('stats')
  async stats(@Headers('x-user-id') userId?: string) {
    await this.ensureAdmin(userId);
    const [
      users,
      books,
      pendingBooks,
      pendingAdmins,
      publishedBooks,
      orders,
      revenue,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.book.count(),
      this.prisma.book.count({ where: { status: 'PENDING' } }),
      this.prisma.user.count({
        where: { role: 'ADMIN', accountStatus: 'PENDING' },
      }),
      this.prisma.book.count({ where: { status: 'APPROVED' } }),
      this.prisma.order.count(),
      this.prisma.order.aggregate({ _sum: { total: true } }),
    ]);
    return {
      users,
      books,
      pendingBooks,
      pendingAdmins,
      publishedBooks,
      orders,
      revenue: revenue._sum.total ?? 0,
    };
  }

  @Get('books')
  async books(@Headers('x-user-id') userId: string | undefined) {
    await this.ensureAdmin(userId);
    return this.prisma.book.findMany({
      include: {
        author: { select: { id: true, name: true, email: true } },
        category: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('books/:id/approve')
  async approve(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    await this.ensureAdmin(userId);
    return this.prisma.book.update({
      where: { id },
      data: { status: 'APPROVED', rejectionNote: null, rejectionSeen: true },
      include: { author: { select: { id: true, name: true } }, category: true },
    });
  }

  @Patch('books/:id/reject')
  async reject(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    await this.ensureAdmin(userId);
    // Rejection notes are returned to the UI; the MVP keeps only the status in the database.
    const book = await this.prisma.book.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejectionNote: reason?.trim() || 'Please revise your submission.',
        rejectionSeen: false,
      },
    });
    return book;
  }

  @Get('users')
  async users(@Headers('x-user-id') userId?: string) {
    await this.ensureAdmin(userId);
    return this.prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
        blockReason: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('users/:id/block')
  async blockUser(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ) {
    const admin = await this.ensureAdmin(userId);
    if (id === admin.id) {
      throw new BadRequestException('You cannot block your own account.');
    }
    const blockReason =
      reason?.trim() || 'Your account has been blocked by an administrator.';
    const updated = await this.prisma.user.update({
      where: { id },
      data: { accountStatus: 'BLOCKED', blockReason },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
        blockReason: true,
        createdAt: true,
      },
    });
    await this.prisma.session.deleteMany({ where: { userId: id } });
    return updated;
  }

  @Patch('users/:id/unblock')
  async unblockUser(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    await this.ensureAdmin(userId);
    return this.prisma.user.update({
      where: { id },
      data: { accountStatus: 'APPROVED', blockReason: null },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
        blockReason: true,
        createdAt: true,
      },
    });
  }

  @Get('admin-applications')
  async adminApplications(@Headers('x-user-id') userId?: string) {
    await this.ensureAdmin(userId);
    return this.prisma.user.findMany({
      where: { role: 'ADMIN', accountStatus: 'PENDING' },
      select: { id: true, name: true, email: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Patch('admin-applications/:id/approve')
  async approveAdmin(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    const admin = await this.ensureAdmin(userId);
    return this.prisma.user.update({
      where: { id },
      data: { accountStatus: 'APPROVED', approvedByAdminId: admin.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
      },
    });
  }

  @Patch('admin-applications/:id/reject')
  async rejectAdmin(
    @Headers('x-user-id') userId: string | undefined,
    @Param('id') id: string,
  ) {
    await this.ensureAdmin(userId);
    return this.prisma.user.update({
      where: { id },
      data: { accountStatus: 'REJECTED' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        accountStatus: true,
      },
    });
  }

  @Get('orders')
  async orders(@Headers('x-user-id') userId?: string) {
    await this.ensureAdmin(userId);
    return this.prisma.order.findMany({
      include: {
        reader: { select: { id: true, name: true, email: true } },
        items: { include: { book: { select: { id: true, title: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
