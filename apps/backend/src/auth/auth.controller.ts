import { BadRequestException, Body, Controller, Get, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly prisma: PrismaService) {}

  // Assignment demo accounts. This is intentionally a role-switch login, not production auth.
  @Get('demo-users')
  async getDemoUsers() {
    return this.prisma.user.findMany({
      where: { email: { endsWith: '@selfpublish.test' } },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { role: 'asc' },
    });
  }

  @Post('demo-login')
  async demoLogin(@Body('email') email: string) {
    if (!email?.trim()) throw new BadRequestException('Email is required');
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!user || !user.email.endsWith('@selfpublish.test')) {
      throw new BadRequestException('Choose one of the seeded demo accounts');
    }
    return user;
  }
}
