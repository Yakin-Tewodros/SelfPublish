import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // API prefix
  app.setGlobalPrefix('api');

  // Allow React frontend to access the backend
  app.enableCors({
    origin: 'http://localhost:5173',
    credentials: true,
  });

  // Start server
  await app.listen(process.env.PORT ?? 3000);
}

bootstrap();
