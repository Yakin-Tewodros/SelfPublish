import { createReadStream } from 'node:fs';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FileStorage, StoredFile } from './file-storage.js';

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}

export class LocalFileStorage implements FileStorage {
  private readonly rootDirectory: string;

  constructor(uploadDir: string) {
    this.rootDirectory = path.resolve(uploadDir);
  }

  async put(key: string, contents: Buffer, _bookId: string): Promise<void> {
    const filePath = this.resolveKey(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, contents);
  }

  async get(key: string): Promise<StoredFile | null> {
    const filePath = this.resolveKey(key);
    try {
      const fileStats = await stat(filePath);
      if (!fileStats.isFile()) return null;
      return { stream: createReadStream(filePath), size: fileStats.size };
    } catch (error) {
      if (isMissingFile(error)) return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(this.resolveKey(key));
    } catch (error) {
      if (!isMissingFile(error)) throw error;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      return (await stat(this.resolveKey(key))).isFile();
    } catch (error) {
      if (isMissingFile(error)) return false;
      throw error;
    }
  }

  private resolveKey(key: string): string {
    const filePath = path.resolve(this.rootDirectory, key);
    if (
      filePath !== this.rootDirectory &&
      !filePath.startsWith(`${this.rootDirectory}${path.sep}`)
    ) {
      throw new Error('Storage key must remain within the upload directory');
    }
    return filePath;
  }
}
