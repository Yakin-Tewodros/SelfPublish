import { Module } from '@nestjs/common';
import { FILE_STORAGE } from './file-storage.js';
import { LocalFileStorage } from './local-file-storage.js';
import { R2FileStorage } from './r2-file-storage.js';

const r2RequiredVariables = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
] as const;

@Module({
  providers: [
    {
      provide: FILE_STORAGE,
      useFactory: () => {
        const values = r2RequiredVariables.map((name) =>
          process.env[name]?.trim(),
        );
        const endpoint = process.env.R2_ENDPOINT?.trim();
        const anyR2Configuration = [...values, endpoint].some(Boolean);
        const completeR2Configuration = values.every(Boolean);

        if (!anyR2Configuration) {
          return new LocalFileStorage(process.env.UPLOAD_DIR || 'uploads');
        }
        if (!completeR2Configuration) {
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
