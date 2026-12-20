import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Patch,
  Post,
} from '@nestjs/common';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

type AccountRole = 'ADMIN' | 'AUTHOR' | 'READER';

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'moderator',
  'root',
  'system',
  'support',
  'selfpublish',
  'staff',
  'official',
]);

const USERNAME_PATTERN =
  /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .,'_-]*[\p{L}\p{N}\p{M}.]$/u;

export function validateUsername(raw?: string): string | null {
  const name = raw?.trim() ?? '';
  if (name.length < 2) return 'Name must be at least 2 characters.';
  if (name.length > 40) return 'Name must be 40 characters or fewer.';
  if (/\s{2,}/.test(name)) return 'Name cannot contain consecutive spaces.';
  if (!USERNAME_PATTERN.test(name)) {
    return 'Please enter a valid name';
  }
  if (RESERVED_USERNAMES.has(name.toLowerCase())) {
    return 'This name is reserved. Please choose another.';
  }
  return null;
}

function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

@Controller('auth')
export class AuthController {
  constructor(private readonly prisma: PrismaService) {}

  private async createSession(userId: string) {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    await this.prisma.session.create({ data: { token, userId, expiresAt } });
    return token;
  }

  private async requireAdminSession(token?: string) {
    if (!token)
      throw new ForbiddenException('Administrator demo access required');
    const session = await this.prisma.session.findUnique({
      where: { token },
      include: { user: true },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      session.user.role !== 'ADMIN' ||
      session.user.accountStatus !== 'APPROVED'
    ) {
      throw new ForbiddenException('Administrator demo access required');
    }
    return session.user;
  }

  private userResponse(
    user: {
      id: string;
      name: string;
      email: string;
      role: AccountRole;
      accountStatus: string;
    },
    token?: string,
  ) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus,
      ...(token ? { token } : {}),
    };
  }

  @Get('demo-users')
  async getDemoUsers(@Headers('x-auth-token') token?: string) {
    await this.requireAdminSession(token);
    return this.prisma.user.findMany({
      where: { email: { endsWith: '@selfpublish.test' } },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { role: 'asc' },
    });
  }

  @Post('demo-login')
  async demoLogin(
    @Body('email') email: string,
    @Headers('x-auth-token') token?: string,
  ) {
    if (!email?.trim()) throw new BadRequestException('Email is required');
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user || !user.email.endsWith('@selfpublish.test'))
      throw new BadRequestException('Choose one of the seeded demo accounts');
    if (user.role !== 'ADMIN') await this.requireAdminSession(token);
    return this.userResponse(user, await this.createSession(user.id));
  }

  @Post('signup')
  async signup(
    @Body()
    body: {
      name?: string;
      email?: string;
      password?: string;
      role?: string;
    },
  ) {
    const name = body.name?.trim() ?? '';
    const email = body.email?.trim().toLowerCase();
    const password = body.password;
    const role: AccountRole =
      body.role === 'AUTHOR' || body.role === 'ADMIN' ? body.role : 'READER';
    const usernameError = validateUsername(name);
    if (usernameError) throw new BadRequestException(usernameError);
    if (!email || !email.includes('@'))
      throw new BadRequestException('A valid email is required');
    if (!password || password.length < 4)
      throw new BadRequestException('Password must be at least 4 characters');
    if (email.endsWith('@selfpublish.test'))
      throw new BadRequestException('Use a different email for a new account');
    if (await this.prisma.user.findUnique({ where: { email } }))
      throw new BadRequestException(
        'An account with this email already exists',
      );
    const pending = role === 'ADMIN';
    const user = await this.prisma.user.create({
      data: {
        name,
        email,
        role,
        passwordHash: hashPassword(password),
        accountStatus: pending ? 'PENDING' : 'APPROVED',
      },
    });
    if (pending) return { ...this.userResponse(user), pendingApproval: true };
    const token = await this.createSession(user.id);
    return { ...this.userResponse(user, token), pendingApproval: false };
  }

  @Post('login')
  async login(@Body() body: { email?: string; password?: string }) {
    const email = body.email?.trim().toLowerCase();
    if (!email || !body.password)
      throw new BadRequestException('Email and password are required');
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (
      !user ||
      !user.passwordHash ||
      !verifyPassword(body.password, user.passwordHash)
    )
      throw new BadRequestException('Invalid email or password');
    if (user.accountStatus === 'BLOCKED') {
      throw new ForbiddenException({
        message: 'Your account has been blocked.',
        blocked: true,
        blockReason:
          user.blockReason ||
          'Your account has been blocked by an administrator.',
      });
    }
    if (user.accountStatus !== 'APPROVED')
      throw new BadRequestException(
        'This account is awaiting administrator approval',
      );
    const token = await this.createSession(user.id);
    return this.userResponse(user, token);
  }

  @Get('me')
  async me(@Headers('x-auth-token') token?: string) {
    if (!token)
      throw new BadRequestException('Authentication token is required');
    const session = await this.prisma.session.findUnique({
      where: { token },
      include: { user: true },
    });
    if (!session || session.expiresAt <= new Date())
      throw new BadRequestException('Session is invalid or expired');
    if (session.user.accountStatus === 'BLOCKED') {
      throw new ForbiddenException({
        message: 'Your account has been blocked.',
        blocked: true,
        blockReason:
          session.user.blockReason ||
          'Your account has been blocked by an administrator.',
      });
    }
    if (session.user.accountStatus !== 'APPROVED')
      throw new BadRequestException('Session is invalid or expired');
    return this.userResponse(session.user, token);
  }

  @Patch('profile')
  async updateProfile(
    @Headers('x-auth-token') token: string | undefined,
    @Body('name') nameInput?: string,
  ) {
    if (!token)
      throw new BadRequestException('Authentication token is required');
    const session = await this.prisma.session.findUnique({
      where: { token },
      include: { user: true },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      session.user.accountStatus !== 'APPROVED'
    ) {
      throw new BadRequestException('Session is invalid or expired');
    }
    const name = nameInput?.trim() ?? '';
    const nameError = validateUsername(name);
    if (nameError) throw new BadRequestException(nameError);
    const updated = await this.prisma.user.update({
      where: { id: session.user.id },
      data: { name },
    });
    return this.userResponse(updated, token);
  }

  @Patch('password')
  async updatePassword(
    @Headers('x-auth-token') token: string | undefined,
    @Body() body: { currentPassword?: string; newPassword?: string },
  ) {
    if (!token)
      throw new BadRequestException('Authentication token is required');
    const session = await this.prisma.session.findUnique({
      where: { token },
      include: { user: true },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      session.user.accountStatus !== 'APPROVED'
    ) {
      throw new BadRequestException('Session is invalid or expired');
    }
    const newPassword = body.newPassword ?? '';
    if (newPassword.length < 4) {
      throw new BadRequestException(
        'New password must be at least 4 characters',
      );
    }
    if (session.user.passwordHash) {
      if (
        !body.currentPassword ||
        !verifyPassword(body.currentPassword, session.user.passwordHash)
      ) {
        throw new BadRequestException('Current password is incorrect');
      }
    }
    await this.prisma.user.update({
      where: { id: session.user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });
    return { success: true };
  }

  @Post('logout')
  async logout(@Headers('x-auth-token') token?: string) {
    if (token) await this.prisma.session.deleteMany({ where: { token } });
    return { success: true };
  }
}
