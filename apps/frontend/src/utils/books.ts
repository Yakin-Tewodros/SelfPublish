import type { Book } from '../types';
import { api } from '../services/api';

export function coverSource(book: Book) {
  return book.coverUrl ? `${api.defaults.baseURL}/books/${book.id}/cover` : '';
}
