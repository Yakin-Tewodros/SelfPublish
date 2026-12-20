import type { Book } from '../types';
import { api } from '../services/api';

export function coverSource(book: Book) {
  if (!book.coverUrl) return '';
  return `${api.defaults.baseURL}/books/${book.id}/cover?v=${encodeURIComponent(book.coverUrl)}`;
}
