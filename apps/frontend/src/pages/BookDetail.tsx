import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
import type { Book, LibraryItem, Review, User } from '../types';
import { navigate } from '../utils/navigation';
import { setPageMetadata } from '../utils/seo';
import { money } from '../utils/format';

export function BookDetail({
  bookId,
  user,
  onError,
}: {
  bookId: string;
  user: User | null;
  onError: (message: string) => void;
}) {
  const [book, setBook] = useState<Book | null>(null);
  const [buying, setBuying] = useState(false);
  const [owned, setOwned] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => {
    const canOwn = user?.role === 'READER' || user?.role === 'AUTHOR';
    const requests: [
      Promise<{ data: Book }>,
      Promise<{ data: LibraryItem[] }> | null,
    ] = [
      api.get<Book>(`/books/${bookId}`),
      canOwn
        ? api.get<LibraryItem[]>('/library', {
            headers: { 'x-user-id': user.id },
          })
        : null,
    ];
    Promise.all(requests)
      .then(([bookResponse, libraryResponse]) => {
        setBook(bookResponse.data);
        setOwned(
          user?.role === 'ADMIN' ||
            (user?.role === 'AUTHOR' &&
              bookResponse.data.author.id === user.id) ||
            Boolean(
              libraryResponse?.data.some((item) => item.book.id === bookId),
            ),
        );
      })
      .catch((e) => onError(errorMessage(e, 'Book not found.')));
  }, [bookId, user?.id, user?.role, onError]);
  useEffect(() => {
    if (!book || book.id !== bookId) return;
    setPageMetadata(
      `${book.title} by ${book.author.name} | SelfPublish`,
      book.description.slice(0, 160),
    );
  }, [book, bookId]);
  async function purchase() {
    if (!user) {
      navigate('login');
      return;
    }
    if (user.role !== 'READER' && user.role !== 'AUTHOR') {
      onError('Only readers and authors can purchase books.');
      return;
    }
    setBuying(true);
    try {
      const response = await api.post(
        `/books/${bookId}/purchase`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      if (response.data.checkoutUrl) {
        window.location.assign(response.data.checkoutUrl);
        return;
      }
      setOwned(true);
      if (response.data.alreadyOwned)
        onError('This book is already in your library.');
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBuying(false);
    }
  }
  async function submitReview(e: FormEvent) {
    e.preventDefault();
    if (!user || !book) return;
    setReviewing(true);
    try {
      const response = await api.post<Review>(
        `/books/${book.id}/reviews`,
        { rating: reviewRating, comment: reviewComment },
        { headers: { 'x-user-id': user.id } },
      );
      setBook({
        ...book,
        reviews: [
          response.data,
          ...(book.reviews || []).filter(
            (item) => item.user.name !== user.name,
          ),
        ],
      });
      setReviewComment('');
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setReviewing(false);
    }
  }
  if (!book)
    return (
      <main className="page centered">
        <div className="loader" />
        Loading book…
      </main>
    );
  return (
    <main className="page detail-page">
      <button className="back-link" onClick={() => navigate('browse')}>
        ← Back to catalog
      </button>
      <div className="detail-grid">
        <div className="cover detail-cover">
          <BookCover book={book} />
        </div>
        <div className="detail-copy">
          <p className="eyebrow">
            {book.category?.name || 'INDEPENDENT'} · BY{' '}
            {book.author.id ? (
              <button
                type="button"
                className="author-inline-link notranslate"
                translate="no"
                onClick={() => navigate('authorProfile', book.author.id)}
              >
                {book.author.name.toUpperCase()}
              </button>
            ) : (
              <span className="notranslate" translate="no">
                {book.author.name.toUpperCase()}
              </span>
            )}
          </p>
          <h1>{book.title}</h1>
          <p>{book.description}</p>
          <div className="detail-buy">
            <strong>{money(book.price)}</strong>
            <button
              className="button dark"
              disabled={buying}
              onClick={() => (owned ? navigate('read', bookId) : purchase())}
            >
              {owned
                ? 'Read →'
                : buying
                  ? 'Completing purchase…'
                  : 'Purchase →'}
            </button>
          </div>
          <small>Instant access · Read online</small>
        </div>
      </div>
      <section className="reviews-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">READER NOTES</p>
            <h2>Reviews</h2>
          </div>
          <span>{book.reviews?.length || 0} reviews</span>
        </div>
        {owned &&
          (user?.role === 'READER' ||
            (user?.role === 'AUTHOR' && book.author.id !== user.id)) && (
          <form className="review-form" onSubmit={submitReview}>
            <label>
              Rating
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
              >
                <option value="5">★★★★★</option>
                <option value="4">★★★★☆</option>
                <option value="3">★★★☆☆</option>
                <option value="2">★★☆☆☆</option>
                <option value="1">★☆☆☆☆</option>
              </select>
            </label>
            <label>
              Your review
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={3}
                placeholder="Share a thought about this book"
              />
            </label>
            <button className="button dark small" disabled={reviewing}>
              {reviewing ? 'Saving…' : 'Post review'}
            </button>
          </form>
        )}
        {book.reviews?.length ? (
          <div className="review-list">
            {book.reviews.map((review) => (
              <div className="review" key={review.id}>
                <div>
                  <strong className="notranslate" translate="no">
                    {review.user.name}
                  </strong>
                  <span className="stars">
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                </div>
                <p>{review.comment || 'No written comment.'}</p>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No reviews yet." />
        )}
      </section>
    </main>
  );
}
