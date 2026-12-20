import type { Book } from '../types';
import { coverSource } from '../utils/books';

export function BookCover({ book }: { book: Book }) {
  const src = coverSource(book);
  return src ? (
    <img src={src} alt={`${book.title} cover`} decoding="async" />
  ) : (
    <span className="cover-placeholder">
      {book.category?.name || 'BOOK'}
      <strong>{book.title.slice(0, 1)}</strong>
    </span>
  );
}
