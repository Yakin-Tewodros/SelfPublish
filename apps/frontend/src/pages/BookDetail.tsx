import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
import type { Book, LibraryItem, Review, User } from '../types';
import { navigate } from '../utils/navigation';
import { setPageMetadata } from '../utils/seo';
import { money, averageRating } from '../utils/format';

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
  const [coverExpanded, setCoverExpanded] = useState(false);
  useEffect(() => {
    if (!coverExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCoverExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [coverExpanded]);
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
  const avgRating = averageRating(book);
  const reviewCount = book.reviews?.length || 0;
  return (
    <main className="page detail-page">
      <button className="back-link" onClick={() => navigate('browse')}>
        ← Back to catalog
      </button>
      <div className="detail-grid">
        <button
          type="button"
          className="cover detail-cover detail-cover-button"
          aria-label={`Expand cover for ${book.title}`}
          onClick={() => setCoverExpanded(true)}
        >
          <BookCover book={book} />
          <span className="cover-expand-hint" aria-hidden="true">
            Click to expand
          </span>
        </button>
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
          <div className="detail-meta-row">
            <span className="detail-rating-pill">
              {avgRating ? (
                <>
                  <span className="stars" aria-hidden="true">
                    ★
                  </span>{' '}
                  {avgRating.toFixed(1)} · {reviewCount}{' '}
                  {reviewCount === 1 ? 'review' : 'reviews'}
                </>
              ) : (
                'No reviews yet'
              )}
            </span>
            {owned && <span className="detail-owned-pill">In your library</span>}
          </div>
          <p className="detail-description">{book.description}</p>
          <div className="detail-buy-bar">
            <div className="detail-price-block">
              <span className="detail-price-label">Price</span>
              <strong>{money(book.price)}</strong>
            </div>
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
          <small className="detail-perks">
            Instant access · Read online on desktop &amp; mobile
          </small>
        </div>
      </div>
      {coverExpanded && (
        <div
          className="cover-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${book.title} cover preview`}
          onClick={() => setCoverExpanded(false)}
        >
          <button
            type="button"
            className="cover-lightbox-close"
            aria-label="Close cover preview"
            onClick={() => setCoverExpanded(false)}
          >
            ×
          </button>
          <div
            className="cover-lightbox-frame"
            onClick={(e) => e.stopPropagation()}
          >
            <BookCover book={book} />
          </div>
        </div>
      )}
      <section className="reviews-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">READER NOTES</p>
            <h2>Reviews</h2>
          </div>
          <span className="admin-count-badge">{reviewCount}</span>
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
                <option value="5">★★★★★ (5)</option>
                <option value="4">★★★★☆ (4)</option>
                <option value="3">★★★☆☆ (3)</option>
                <option value="2">★★☆☆☆ (2)</option>
                <option value="1">★☆☆☆☆ (1)</option>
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
              <article className="review" key={review.id}>
                <div className="review-header">
                  <div className="admin-user-cell">
                    <span
                      className="admin-user-avatar notranslate"
                      translate="no"
                      aria-hidden="true"
                    >
                      {review.user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <strong className="notranslate" translate="no">
                        {review.user.name}
                      </strong>
                      <small className="review-date">
                        {new Date(review.createdAt).toLocaleDateString()}
                      </small>
                    </div>
                  </div>
                  <span
                    className="stars"
                    aria-label={`${review.rating} out of 5 stars`}
                  >
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                </div>
                <p>{review.comment || 'No written comment.'}</p>
              </article>
            ))}
          </div>
        ) : (
          <Empty text="No reviews yet." />
        )}
      </section>
    </main>
  );
}
