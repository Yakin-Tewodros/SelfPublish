import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FILE_STORAGE } from './file-storage.js';
import { LocalFileStorage } from './local-file-storage.js';
import { PostgresFileStorage } from './postgres-file-storage.js';
import { R2FileStorage } from './r2-file-storage.js';

const r2RequiredVariables = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
] as const;

@Module({
  imports: [PrismaModule],
  providers: [
    {
      provide: FILE_STORAGE,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => {
        const values = r2RequiredVariables.map((name) =>
          process.env[name]?.trim(),
        );
        const endpoint = process.env.R2_ENDPOINT?.trim();
        const hasR2Configuration = [...values, endpoint].some(Boolean);
        const selectedBackend =
          process.env.FILE_STORAGE_BACKEND?.trim().toLowerCase() ||
          (process.env.NODE_ENV === 'production'
            ? 'postgres'
            : hasR2Configuration
              ? 'r2'
              : 'local');

        if (selectedBackend === 'local') {
          return new LocalFileStorage(process.env.UPLOAD_DIR || 'uploads');
        }
        if (selectedBackend === 'postgres') {
          return new PostgresFileStorage(prisma);
        }
        if (selectedBackend !== 'r2') {
          throw new Error(
            'FILE_STORAGE_BACKEND must be local, postgres, or r2',
          );
        }
        if (!values.every(Boolean)) {
          throw new Error(
            `Configure all of ${r2RequiredVariables.join(', ')} to enable R2 storage`,
          );
        }

        const [accountId, accessKeyId, secretAccessKey, bucketName] = values;
        if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
          throw new Error('Cloudflare R2 configuration is incomplete');
        }
        return new R2FileStorage({
          accountId,
          accessKeyId,
          secretAccessKey,
          bucketName,
          endpoint,
        });
      },
    },
  ],
  exports: [FILE_STORAGE],
})
export class StorageModule {}
