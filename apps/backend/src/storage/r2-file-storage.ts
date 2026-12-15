import { OnModuleDestroy } from '@nestjs/common';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import type { FileStorage, StoredFile } from './file-storage.js';

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint?: string;
}

function isMissingObject(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const serviceError = error as {
    name?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  return (
    serviceError.name === 'NotFound' ||
    serviceError.name === 'NoSuchKey' ||
    serviceError.$metadata?.httpStatusCode === 404
  );
}

export class R2FileStorage implements FileStorage, OnModuleDestroy {
  private readonly client: S3Client;

  constructor(private readonly config: R2StorageConfig) {
    this.client = new S3Client({
      region: 'auto',
      endpoint:
        config.endpoint ||
        `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  async put(
    key: string,
    contents: Buffer,
    _bookId: string,
  ): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucketName,
        Key: key,
        Body: contents,
      }),
    );
  }

  async get(key: string): Promise<StoredFile | null> {
    try {
      const response = await this.client.send(
        new GetObjectCommand({ Bucket: this.config.bucketName, Key: key }),
      );
      if (!response.Body) return null;
      if (!(response.Body instanceof Readable)) {
        throw new Error('R2 returned a non-Node.js readable response body');
      }
      return { stream: response.Body, size: response.ContentLength };
    } catch (error) {
      if (isMissingObject(error)) return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.config.bucketName, Key: key }),
    );
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.config.bucketName, Key: key }),
      );
      return true;
    } catch (error) {
      if (isMissingObject(error)) return false;
      throw error;
    }
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }
}
