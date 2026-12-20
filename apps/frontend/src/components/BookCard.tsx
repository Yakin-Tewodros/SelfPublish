import type { MouseEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from './BookCover';
import type { Book, User } from '../types';
import { navigate, routePath } from '../utils/navigation';
import { averageRating, money } from '../utils/format';

export function BookCard({
  book,
  user,
  owned,
  onError,
}: {
  book: Book;
  user: User | null;
  owned: boolean;
  onError: (message: string) => void;
}) {
  const rating = averageRating(book);
  async function getBook(event: MouseEvent) {
    event.stopPropagation();
    if (!user) {
      navigate('login');
      return;
    }
    if (user.role === 'ADMIN' || owned) {
      navigate('read', book.id);
      return;
    }
    if (user.role !== 'READER' && user.role !== 'AUTHOR') {
      onError('Only readers and authors can purchase books.');
      return;
    }
    try {
      const response = await api.post(
        `/books/${book.id}/purchase`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      if (response.data.checkoutUrl) {
        window.location.assign(response.data.checkoutUrl);
        return;
      }
      navigate('read', book.id);
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  return (
    <article
      className="book-card"
      onClick={() => navigate('detail', book.id)}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        event.currentTarget.style.setProperty('--tilt-x', `${-y * 7}deg`);
        event.currentTarget.style.setProperty('--tilt-y', `${x * 7}deg`);
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.setProperty('--tilt-x', '0deg');
        event.currentTarget.style.setProperty('--tilt-y', '0deg');
      }}
    >
      <div className="cover">
        <BookCover book={book} />
      </div>
      <div className="book-meta">
        <p className="category">
          {book.category?.name || 'Independent'} ·{' '}
          <span className="notranslate" translate="no">
            {book.author.name}
          </span>
        </p>
        <h3>
          <a
            href={routePath('detail', book.id)}
            onClick={(event) => {
              event.stopPropagation();
              if (
                event.button === 0 &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                !event.altKey
              ) {
                event.preventDefault();
                navigate('detail', book.id);
              }
            }}
          >
            {book.title}
          </a>
        </h3>
        <p className="book-rating">
          {rating
            ? `★ ${rating.toFixed(1)} · ${book.reviews?.length || 0}`
            : 'No ratings yet'}
        </p>
        <div className="price-row">
          <button
            className={`get-button${owned || user?.role === 'ADMIN' ? ' read-button' : ''}`}
            onClick={getBook}
          >
            {owned || user?.role === 'ADMIN' ? 'Read' : 'Get'}
          </button>
          <p className="price">{money(book.price)}</p>
        </div>
      </div>
    </article>
  );
}
