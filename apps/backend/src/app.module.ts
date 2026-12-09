import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BooksModule } from './books/books.module.js';
import { AdminModule } from './admin/admin.module.js';

@Module({
  imports: [PrismaModule, AuthModule, BooksModule, AdminModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
