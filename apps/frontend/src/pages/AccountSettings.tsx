import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
import { useToast } from '../components/Toast';
import type { Book, User } from '../types';
import { navigate } from '../utils/navigation';
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validateUsername,
} from '../utils/validation';

type FavoriteAuthorItem = {
  id: string;
  name: string;
  bio?: string | null;
  bookCount: number;
};

type StarredReviewItem = {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user: { id: string; name: string; role: string };
  book: { id: string; title: string };
};

export function AccountSettings({
  user,
  onUserChange,
  onError,
}: {
  user: User;
  onUserChange: (next: User) => void;
  onError: (message: string) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [favoriteBooks, setFavoriteBooks] = useState<Book[]>([]);
  const [favoriteAuthors, setFavoriteAuthors] = useState<FavoriteAuthorItem[]>(
    [],
  );
  const [starredReviews, setStarredReviews] = useState<StarredReviewItem[]>([]);

  const loadFavorites = useCallback(() => {
    api
      .get<{
        books: Book[];
        authors: FavoriteAuthorItem[];
        starredReviews: StarredReviewItem[];
      }>('/favorites', { headers: { 'x-user-id': user.id } })
      .then((response) => {
        setFavoriteBooks(response.data.books);
        setFavoriteAuthors(response.data.authors);
        setStarredReviews(response.data.starredReviews);
      })
      .catch((err) => onError(errorMessage(err)));
  }, [user.id, onError]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    const validationError = validateUsername(name);
    if (validationError) {
      onError(validationError);
      return;
    }
    setSavingName(true);
    try {
      const response = await api.patch<User>('/auth/profile', {
        name: name.trim(),
      });
      onUserChange(response.data);
      setName(response.data.name);
      showToast('Display name updated.', 'success');
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSavingName(false);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword.length < 4) {
      onError('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.patch('/auth/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated.', 'success');
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  }

  async function removeFavoriteBook(bookId: string) {
    try {
      await api.post(
        `/favorites/books/${bookId}`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      setFavoriteBooks((current) => current.filter((b) => b.id !== bookId));
      showToast('Removed from favorite books.', 'info');
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  async function removeFavoriteAuthor(authorId: string) {
    try {
      await api.post(
        `/favorites/authors/${authorId}`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      setFavoriteAuthors((current) => current.filter((a) => a.id !== authorId));
      showToast('Removed from favorite authors.', 'info');
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  async function removeStarredReview(reviewId: string) {
    try {
      await api.post(
        `/favorites/reviews/${reviewId}`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      setStarredReviews((current) => current.filter((r) => r.id !== reviewId));
      showToast('Comment unstarred.', 'info');
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  return (
    <main className="page settings-page">
      <div className="page-intro compact">
        <p className="eyebrow">ACCOUNT</p>
        <h1>Settings &amp; favorites.</h1>
        <p>Manage your profile, password, saved books, authors, and comments.</p>
      </div>

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-title">
            <h2>Display name</h2>
            <span className="pill approved">{user.role}</span>
          </div>
          <form className="settings-form" onSubmit={saveProfile}>
            <label>
              Name
              <input
                required
                minLength={USERNAME_MIN_LENGTH}
                maxLength={USERNAME_MAX_LENGTH}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Email
              <input value={user.email} disabled />
            </label>
            <button
              type="submit"
              className="button dark small"
              disabled={savingName}
            >
              {savingName ? 'Saving…' : 'Save name'}
            </button>
          </form>
        </section>

        <section className="panel">
          <div className="panel-title">
            <h2>Change password</h2>
            <button
              type="button"
              className="text-button"
              onClick={() => setShowPasswords((v) => !v)}
            >
              {showPasswords ? 'Hide' : 'Show'}
            </button>
          </div>
          <form className="settings-form" onSubmit={savePassword}>
            <label>
              Current password
              <input
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Leave blank if account has no password"
              />
            </label>
            <label>
              New password
              <input
                required
                minLength={4}
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 4 characters"
              />
            </label>
            <label>
              Confirm new password
              <input
                required
                minLength={4}
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
              />
            </label>
            <button
              type="submit"
              className="button dark small"
              disabled={savingPassword}
            >
              {savingPassword ? 'Updating…' : 'Update password'}
            </button>
          </form>
        </section>
      </div>

      <section className="panel settings-section">
        <div className="panel-title">
          <h2>Favorite books</h2>
          <span className="admin-count-badge">{favoriteBooks.length}</span>
        </div>
        {favoriteBooks.length ? (
          <div className="author-submissions-list">
            {favoriteBooks.map((book) => (
              <div className="author-submission-card" key={book.id}>
                <span className="mini-cover library-cover-thumb">
                  <BookCover book={book} />
                </span>
                <div className="author-submission-meta">
                  <h3>{book.title}</h3>
                  <p>
                    <span className="notranslate" translate="no">
                      {book.author.name}
                    </span>{' '}
                    · {book.category?.name || 'Uncategorized'}
                  </p>
                </div>
                <div className="submission-actions">
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => navigate('detail', book.id)}
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    className="button ghost small danger"
                    onClick={() => void removeFavoriteBook(book.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No favorite books yet. Tap Save on any book page." />
        )}
      </section>

      <section className="panel settings-section">
        <div className="panel-title">
          <h2>Favorite authors</h2>
          <span className="admin-count-badge">{favoriteAuthors.length}</span>
        </div>
        {favoriteAuthors.length ? (
          <div className="author-submissions-list">
            {favoriteAuthors.map((author) => (
              <div className="author-submission-card" key={author.id}>
                <span
                  className="author-avatar notranslate"
                  translate="no"
                  aria-hidden="true"
                >
                  {author.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="author-submission-meta">
                  <h3 className="notranslate" translate="no">
                    {author.name}
                  </h3>
                  <p>
                    {author.bookCount}{' '}
                    {author.bookCount === 1 ? 'book' : 'books'}
                  </p>
                </div>
                <div className="submission-actions">
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => navigate('authorProfile', author.id)}
                  >
                    View profile
                  </button>
                  <button
                    type="button"
                    className="button ghost small danger"
                    onClick={() => void removeFavoriteAuthor(author.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No favorite authors yet. Tap Favorite on any author profile." />
        )}
      </section>

      <section className="panel settings-section">
        <div className="panel-title">
          <h2>Starred comments</h2>
          <span className="admin-count-badge">{starredReviews.length}</span>
        </div>
        {starredReviews.length ? (
          <div className="review-list">
            {starredReviews.map((review) => (
              <article className="review" key={review.id}>
                <div className="review-header">
                  <div>
                    <strong className="notranslate" translate="no">
                      {review.user.name}
                    </strong>{' '}
                    <small className="review-date">
                      on{' '}
                      <button
                        type="button"
                        className="author-inline-link"
                        onClick={() => navigate('detail', review.book.id)}
                      >
                        {review.book.title}
                      </button>
                    </small>
                  </div>
                  <span className="stars">
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                </div>
                <p>{review.comment || 'No written comment.'}</p>
                <div className="review-footer-actions">
                  <button
                    type="button"
                    className="text-button danger"
                    onClick={() => void removeStarredReview(review.id)}
                  >
                    Unstar
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty text="No starred comments yet. Click Star on any review to save it here." />
        )}
      </section>
    </main>
  );
}
