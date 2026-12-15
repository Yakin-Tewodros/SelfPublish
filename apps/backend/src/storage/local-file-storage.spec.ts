import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LocalFileStorage } from './local-file-storage.js';

describe('LocalFileStorage', () => {
  it('stores, reads, checks, and deletes files under its upload directory', async () => {
    const uploadDir = await mkdtemp(path.join(tmpdir(), 'selfpublish-storage-'));
    const storage = new LocalFileStorage(uploadDir);
    const contents = Buffer.from('local file storage');

    try {
      await storage.put('books/example.pdf', contents, 'book-1');

      expect(await storage.exists('books/example.pdf')).toBe(true);
      const storedFile = await storage.get('books/example.pdf');
      expect(storedFile).not.toBeNull();
      const chunks: Buffer[] = [];
      for await (const chunk of storedFile!.stream) {
        chunks.push(Buffer.from(chunk));
      }
      expect(Buffer.concat(chunks)).toEqual(contents);
      expect(storedFile?.size).toBe(contents.length);

      await storage.delete('books/example.pdf');
      expect(await storage.exists('books/example.pdf')).toBe(false);
      expect(await storage.get('books/example.pdf')).toBeNull();
    } finally {
      await rm(uploadDir, { recursive: true, force: true });
    }
  });
});
