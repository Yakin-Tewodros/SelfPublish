import type { Book } from '../types';

export function money(value: number) {
  return `Br ${value.toFixed(2)}`;
}
export function averageRating(book: Book) {
  const ratings = book.reviews?.map((review) => review.rating) || [];
  return ratings.length
    ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
    : 0;
}
export function statusLabel(status: string) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}
