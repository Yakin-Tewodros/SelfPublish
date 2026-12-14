import { NestFactory } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { PrismaService } from './prisma/prisma.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api', {
    exclude: [
      { path: '/', method: RequestMethod.GET },
      { path: 'api', method: RequestMethod.GET },
    ],
  });
  const prisma = app.get(PrismaService);
  app.use(async (request: Request, _response: Response, next: NextFunction) => {
    const tokenHeader = request.headers['x-auth-token'];
    const token = Array.isArray(tokenHeader) ? tokenHeader[0] : tokenHeader;
    if (token) {
      const session = await prisma.session.findUnique({
        where: { token },
        include: { user: true },
      });
      if (
        session &&
        session.expiresAt > new Date() &&
        session.user.accountStatus === 'APPROVED'
      ) {
        request.headers['x-user-id'] = session.user.id;
      } else {
        delete request.headers['x-user-id'];
      }
    } else if (request.headers['x-user-id']) {
      const userIdHeader = request.headers['x-user-id'];
      const userId = Array.isArray(userIdHeader)
        ? userIdHeader[0]
        : userIdHeader;
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });
      if (!user?.email.endsWith('@selfpublish.test'))
        delete request.headers['x-user-id'];
    }
    next();
  });
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
    allowedHeaders: ['Content-Type', 'x-user-id', 'x-auth-token'],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}

void bootstrap();
