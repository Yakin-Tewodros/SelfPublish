import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
import { useConfirm } from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import type { Book, User } from '../types';
import { navigate } from '../utils/navigation';
import { money } from '../utils/format';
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

type SettingsTab = 'profile' | 'wishlist' | 'authors' | 'starred';

export function AccountSettings({
  user,
  ownedBookIds,
  onUserChange,
  onLogout,
  onError,
}: {
  user: User;
  ownedBookIds: string[];
  onUserChange: (next: User) => void;
  onLogout: () => void;
  onError: (message: string) => void;
}) {
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [tab, setTab] = useState<SettingsTab>('profile');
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
  const [buyingAll, setBuyingAll] = useState(false);
  const [localOwnedIds, setLocalOwnedIds] = useState<string[]>(ownedBookIds);

  const loadFavorites = useCallback(() => {
    api
      .get<{
        books: Book[];
        authors: FavoriteAuthorItem[];
        starredReviews: StarredReviewItem[];
      }>('/favorites')
      .then((response) => {
        setFavoriteBooks(response.data.books);
        setFavoriteAuthors(response.data.authors);
        setStarredReviews(response.data.starredReviews);
      })
      .catch((err) => onError(errorMessage(err)));
  }, [onError]);

  useEffect(() => {
    loadFavorites();
  }, [loadFavorites]);

  const ownedSet = new Set([...ownedBookIds, ...localOwnedIds]);
  const unownedWishlistBooks = favoriteBooks.filter(
    (book) => book.author.id !== user.id && !ownedSet.has(book.id),
  );
  const wishlistTotal = unownedWishlistBooks.reduce(
    (sum, book) => sum + book.price,
    0,
  );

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

  async function buyAllWishlist() {
    if (!unownedWishlistBooks.length) return;
    const ok = await confirm({
      title: 'Purchase all wishlist books?',
      message: `Buy ${unownedWishlistBooks.length} ${unownedWishlistBooks.length === 1 ? 'book' : 'books'} for a total of ${money(wishlistTotal)}? They will be added directly to your library.`,
      confirmLabel: `Buy all · ${money(wishlistTotal)}`,
    });
    if (!ok) return;
    setBuyingAll(true);
    try {
      const response = await api.post<{
        purchasedCount: number;
        total: number;
        bookIds: string[];
      }>('/favorites/books/purchase-all');
      setLocalOwnedIds((current) => [...current, ...response.data.bookIds]);
      showToast(
        `Purchased ${response.data.purchasedCount} book(s) for ${money(response.data.total)}!`,
        'success',
      );
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setBuyingAll(false);
    }
  }

  async function removeFavoriteBook(bookId: string) {
    try {
      await api.post(`/favorites/books/${bookId}`);
      setFavoriteBooks((current) => current.filter((b) => b.id !== bookId));
      showToast('Removed from wishlist.', 'info');
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  async function removeFavoriteAuthor(authorId: string) {
    try {
      await api.post(`/favorites/authors/${authorId}`);
      setFavoriteAuthors((current) => current.filter((a) => a.id !== authorId));
      showToast('Removed from favorite authors.', 'info');
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  async function removeStarredReview(reviewId: string) {
    try {
      await api.post(`/favorites/reviews/${reviewId}`);
      setStarredReviews((current) => current.filter((r) => r.id !== reviewId));
      showToast('Comment unstarred.', 'info');
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  return (
    <main className="page settings-page">
      <section className="settings-hero">
        <span
          className="author-avatar author-avatar-lg notranslate"
          translate="no"
          aria-hidden="true"
        >
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="settings-hero-copy">
          <div className="settings-hero-title">
            <h1 className="notranslate" translate="no">
              {user.name}
            </h1>
            <span className="pill approved">{user.role}</span>
          </div>
          <p className="notranslate" translate="no">
            {user.email}
          </p>
          <div className="settings-hero-stats">
            <span>
              <strong>{favoriteBooks.length}</strong> wishlist
            </span>
            <span>
              <strong>{favoriteAuthors.length}</strong> authors
            </span>
            <span>
              <strong>{starredReviews.length}</strong> starred
            </span>
          </div>
        </div>
        <button
          type="button"
          className="button ghost small danger settings-signout"
          onClick={onLogout}
        >
          Sign out
        </button>
      </section>

      <div className="settings-tabs" role="tablist" aria-label="Settings tabs">
        {(
          [
            ['profile', 'Profile & security'],
            ['wishlist', `Wishlist (${favoriteBooks.length})`],
            ['authors', `Authors (${favoriteAuthors.length})`],
            ['starred', `Starred (${starredReviews.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            type="button"
            role="tab"
            key={id}
            aria-selected={tab === id}
            className={`settings-tab${tab === id ? ' active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="settings-grid">
          <section className="panel">
            <div className="panel-title">
              <div>
                <h2>Display name</h2>
                <p className="panel-subtitle">
                  How your name appears on reviews, profiles, and messages
                </p>
              </div>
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
              <div>
                <h2>Change password</h2>
                <p className="panel-subtitle">
                  Keep your account protected with a strong password
                </p>
              </div>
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
      )}

      {tab === 'wishlist' && (
        <section className="panel settings-section">
          <div className="panel-title admin-users-header">
            <div>
              <h2>Wishlist &amp; favorites</h2>
              <p className="panel-subtitle">
                Books you saved — purchase them individually or all at once
              </p>
            </div>
            {unownedWishlistBooks.length > 0 &&
              (user.role === 'READER' || user.role === 'AUTHOR') && (
                <button
                  type="button"
                  className="button dark small"
                  disabled={buyingAll}
                  onClick={() => void buyAllWishlist()}
                >
                  {buyingAll
                    ? 'Purchasing…'
                    : `Buy all (${unownedWishlistBooks.length}) · ${money(wishlistTotal)}`}
                </button>
              )}
          </div>
          {favoriteBooks.length ? (
            <div className="author-submissions-list">
              {favoriteBooks.map((book) => {
                const isOwned =
                  ownedSet.has(book.id) || book.author.id === user.id;
                return (
                  <div className="author-submission-card" key={book.id}>
                    <span className="mini-cover library-cover-thumb">
                      <BookCover book={book} />
                    </span>
                    <div className="author-submission-meta">
                      <div className="author-submission-title-row">
                        <h3>{book.title}</h3>
                        {isOwned && (
                          <span className="detail-owned-pill">Owned</span>
                        )}
                      </div>
                      <p>
                        <span className="notranslate" translate="no">
                          {book.author.name}
                        </span>{' '}
                        · {book.category?.name || 'Uncategorized'} ·{' '}
                        {money(book.price)}
                      </p>
                    </div>
                    <div className="submission-actions">
                      <button
                        type="button"
                        className="button ghost small"
                        onClick={() =>
                          navigate(isOwned ? 'read' : 'detail', book.id)
                        }
                      >
                        {isOwned ? 'Read →' : 'Open'}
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
                );
              })}
            </div>
          ) : (
            <Empty text="No wishlist books yet. Tap ♡ Favorite on any book page." />
          )}
        </section>
      )}

      {tab === 'authors' && (
        <section className="panel settings-section">
          <div className="panel-title">
            <div>
              <h2>Favorite authors</h2>
              <p className="panel-subtitle">
                Independent writers you follow on SelfPublish
              </p>
            </div>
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
            <Empty text="No favorite authors yet. Tap ♡ Favorite author on any profile." />
          )}
        </section>
      )}

      {tab === 'starred' && (
        <section className="panel settings-section">
          <div className="panel-title">
            <div>
              <h2>Starred comments</h2>
              <p className="panel-subtitle">
                Helpful reviews you saved from across the catalog
              </p>
            </div>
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
            <Empty text="No starred comments yet. Click ☆ Star on any review to save it here." />
          )}
        </section>
      )}
    </main>
  );
}
