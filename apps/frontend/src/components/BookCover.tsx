import type { Book } from '../types';
import { coverSource } from '../utils/books';

export function BookCover({ book }: { book: Book }) {
  return coverSource(book) ? (
    <img src={coverSource(book)} alt={`${book.title} cover`} />
  ) : (
    <span className="cover-placeholder">
      {book.category?.name || 'BOOK'}
      <strong>{book.title.slice(0, 1)}</strong>
    </span>
  );
}
