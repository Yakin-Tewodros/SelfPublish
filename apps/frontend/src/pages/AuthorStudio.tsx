import { Fragment, useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
import { useConfirm } from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import type { Book, Category, User } from '../types';
import { navigate } from '../utils/navigation';
import { money, statusLabel } from '../utils/format';

export function AuthorStudio({
  user,
  categories,
  onError,
  onRejectionsSeen,
}: {
  user: User;
  categories: Category[];
  onError: (message: string) => void;
  onRejectionsSeen?: () => void;
}) {
  const { confirm } = useConfirm();
  const { showToast } = useToast();
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState({ sales: 0, earnings: 0 });
  const [payouts, setPayouts] = useState<{
    totalEarned: number;
    paidOut: number;
    pendingPayout: number;
    availableBalance: number;
    requests: {
      id: string;
      amount: number;
      method: string;
      accountDetails: string;
      status: string;
      adminNote?: string | null;
      createdAt: string;
    }[];
  } | null>(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('Telebirr');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [requestingPayout, setRequestingPayout] = useState(false);
  const [bio, setBio] = useState('');
  const [bioSaved, setBioSaved] = useState(false);
  const [savingBio, setSavingBio] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'APPROVED' | 'PENDING' | 'REJECTED'
  >('ALL');
  const [coverDragActive, setCoverDragActive] = useState(false);
  const load = useCallback(
    () =>
      Promise.all([
        api.get<Book[]>('/books/mine'),
        api.get<{
          sales: number;
          earnings: number;
          unseenRejections?: number;
        }>('/books/stats'),
        api.get<{ bio?: string | null }>('/authors/me/profile'),
        api.get<{
          totalEarned: number;
          paidOut: number;
          pendingPayout: number;
          availableBalance: number;
          requests: {
            id: string;
            amount: number;
            method: string;
            accountDetails: string;
            status: string;
            adminNote?: string | null;
            createdAt: string;
          }[];
        }>('/payouts/mine'),
      ])
        .then(
          ([bookResponse, statsResponse, profileResponse, payoutResponse]) => {
            setBooks(bookResponse.data);
            setStats(statsResponse.data);
            setBio(profileResponse.data.bio || '');
            setPayouts(payoutResponse.data);
            if ((statsResponse.data.unseenRejections || 0) > 0) {
              void api
                .post('/books/mine/seen-rejections', {})
                .then(() => onRejectionsSeen?.())
                .catch(() => undefined);
            }
          },
        )
        .catch((e) => onError(errorMessage(e))),
    [onError, onRejectionsSeen],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!editing) return;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setEditing(null);
    };
    const closeOnOutsideClick = (event: globalThis.MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.edit-book-form')) setEditing(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('mousedown', closeOnOutsideClick);
    };
  }, [editing]);
  async function saveBook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const response = await api.patch<Book>(`/books/${editing.id}`, {
        title: form.get('title'),
        description: form.get('description'),
        price: Number(form.get('price')),
        categoryId: form.get('categoryId') || '',
      });
      setBooks((current) =>
        current.map((book) =>
          book.id === editing.id ? { ...book, ...response.data } : book,
        ),
      );
      setEditing(null);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function uploadCover(bookId: string, file: File) {
    const data = new FormData();
    data.append('cover', file);
    setSaving(true);
    try {
      await api.patch(`/books/${bookId}/cover`, data);
      void load();
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function saveBio(e: FormEvent) {
    e.preventDefault();
    setSavingBio(true);
    setBioSaved(false);
    try {
      const response = await api.patch<{ bio?: string | null }>(
        '/authors/me/bio',
        { bio },
      );
      setBio(response.data.bio || '');
      setBioSaved(true);
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSavingBio(false);
    }
  }
  async function submitPayoutRequest(e: FormEvent) {
    e.preventDefault();
    const amount = Number(payoutAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      onError('Enter a valid payout amount.');
      return;
    }
    setRequestingPayout(true);
    try {
      await api.post('/payouts/request', {
        amount,
        method: payoutMethod,
        accountDetails: payoutAccount.trim(),
      });
      setPayoutAmount('');
      setPayoutAccount('');
      showToast('Payout request submitted.', 'success');
      void load();
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setRequestingPayout(false);
    }
  }
  async function deleteBook(book: Book) {
    const ok = await confirm({
      title: 'Delete submission?',
      message: `Delete “${book.title}”? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/books/${book.id}`);
      setBooks((current) => current.filter((item) => item.id !== book.id));
      showToast('Book deleted.', 'success');
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  const approvedCount = books.filter((b) => b.status === 'APPROVED').length;
  const pendingCount = books.filter((b) => b.status === 'PENDING').length;
  const rejectedCount = books.filter((b) => b.status === 'REJECTED').length;
  const query = search.trim().toLowerCase();
  const visibleBooks = books.filter((book) => {
    const matchesStatus =
      statusFilter === 'ALL' || book.status === statusFilter;
    const matchesQuery =
      !query ||
      book.title.toLowerCase().includes(query) ||
      (book.category?.name || '').toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });

  return (
    <main className="page author-studio-page">
      <div className="page-intro compact author-studio-header">
        <div>
          <p className="eyebrow">AUTHOR STUDIO</p>
          <h1>
            Your stories,
            <br />
            <em>in progress.</em>
          </h1>
        </div>
        <div className="author-studio-cta">
          <button
            type="button"
            className="button ghost"
            onClick={() => navigate('authorProfile', user.id)}
          >
            Public profile →
          </button>
          <button className="button dark" onClick={() => navigate('upload')}>
            Upload a book +
          </button>
        </div>
      </div>
      <div className="dashboard-grid author-studio-stats">
        <div className="stat-card">
          <span>YOUR BOOKS</span>
          <strong>{books.length}</strong>
        </div>
        <div className="stat-card">
          <span>PUBLISHED</span>
          <strong>{approvedCount}</strong>
        </div>
        <div className="stat-card">
          <span>SALES</span>
          <strong>{stats.sales}</strong>
        </div>
        <div className="stat-card">
          <span>EARNED SO FAR</span>
          <strong>{money(stats.earnings)}</strong>
        </div>
      </div>
      <div className="panel author-bio-panel">
        <div className="panel-title">
          <div>
            <h2>Author profile</h2>
            <p className="panel-subtitle">
              Shown on your public author page. Leave blank for the default
              intro.
            </p>
          </div>
          <button
            type="button"
            className="button ghost small"
            onClick={() => navigate('authorProfile', user.id)}
          >
            View public profile →
          </button>
        </div>
        <form className="author-bio-form" onSubmit={saveBio}>
          <label>
            <textarea
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => {
                setBio(e.target.value);
                if (bioSaved) setBioSaved(false);
              }}
              placeholder="Write a short note about yourself and what you write…"
            />
          </label>
          <div className="author-bio-actions">
            <span className="author-bio-count">{bio.length} / 500</span>
            <div className="author-bio-buttons">
              {bioSaved && <span className="author-bio-saved">Saved</span>}
              <button
                type="submit"
                className="button dark small"
                disabled={savingBio}
              >
                {savingBio ? 'Saving…' : 'Save bio'}
              </button>
            </div>
          </div>
        </form>
      </div>
      {payouts && (
        <div className="panel author-bio-panel">
          <div className="panel-title">
            <div>
              <h2>Earnings &amp; payouts</h2>
              <p className="panel-subtitle">
                Request a payout from your available book sales balance
              </p>
            </div>
            <span className="pill approved">
              Available: {money(payouts.availableBalance)}
            </span>
          </div>
          <div className="admin-role-summary" style={{ marginTop: 18 }}>
            <div className="admin-role-chip">
              <span>Available</span>
              <strong>{money(payouts.availableBalance)}</strong>
            </div>
            <div className="admin-role-chip">
              <span>Pending</span>
              <strong>{money(payouts.pendingPayout)}</strong>
            </div>
            <div className="admin-role-chip">
              <span>Paid out</span>
              <strong>{money(payouts.paidOut)}</strong>
            </div>
          </div>
          <form className="author-payout-form" onSubmit={submitPayoutRequest}>
            <div className="form-row">
              <label>
                Amount (Birr)
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  max={payouts.availableBalance || undefined}
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="e.g. 500"
                />
              </label>
              <label>
                Payout method
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                >
                  <option value="Telebirr">Chapa</option>
                  <option value="Telebirr">Telebirr</option>
                  <option value="CBE Birr">CBE Birr</option>
                  <option value="Bank transfer">Bank transfer</option>
                </select>
              </label>
            </div>
            <label>
              Account details (phone number or bank account)
              <input
                type="text"
                required
                minLength={4}
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(e.target.value)}
                placeholder="e.g. 09XXXXXXXX or bank account number"
              />
            </label>
            <button
              type="submit"
              className="button dark small"
              disabled={requestingPayout || payouts.availableBalance <= 0}
            >
              {requestingPayout ? 'Submitting…' : 'Request payout'}
            </button>
          </form>
          {payouts.requests.length > 0 && (
            <div className="admin-queue-list" style={{ marginTop: 18 }}>
              {payouts.requests.map((req) => (
                <div className="admin-queue-item" key={req.id}>
                  <div className="admin-queue-row">
                    <div className="admin-queue-meta">
                      <h3>{money(req.amount)}</h3>
                      <p>
                        <span>{req.method}</span>
                        <span aria-hidden="true">·</span>
                        <span>{req.accountDetails}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(req.createdAt).toLocaleDateString()}
                        </span>
                      </p>
                      {req.adminNote && (
                        <p className="rejection-note">Note: {req.adminNote}</p>
                      )}
                    </div>
                    <span
                      className={`pill ${req.status === 'PAID' ? 'approved' : req.status.toLowerCase()}`}
                    >
                      {statusLabel(req.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="panel author-submissions-panel">
        <div className="panel-title admin-users-header">
          <div>
            <h2>All submissions</h2>
            <p className="panel-subtitle">
              Manage your manuscripts, covers, and review feedback
            </p>
          </div>
          <input
            className="admin-search-input"
            type="search"
            aria-label="Search submissions"
            placeholder="Search by title or category…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {books.length > 0 && (
          <div className="admin-role-summary admin-filter-summary">
            {(
              [
                ['All', 'ALL', books.length],
                ['Approved', 'APPROVED', approvedCount],
                ['Pending', 'PENDING', pendingCount],
                ['Rejected', 'REJECTED', rejectedCount],
              ] as const
            ).map(([label, key, count]) => (
              <button
                type="button"
                key={key}
                className={`admin-role-chip admin-filter-chip${statusFilter === key ? ' active' : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                <span>{label}</span>
                <strong>{count}</strong>
              </button>
            ))}
          </div>
        )}
        {visibleBooks.length ? (
          <div className="author-submissions-list">
            {visibleBooks.map((book) =>
              editing?.id === book.id ? (
                <Fragment key={book.id}>
                  <div
                    className="modal-click-catcher"
                    onMouseDown={() => setEditing(null)}
                  />
                  <form
                    className="edit-book-form author-edit-modal"
                    onSubmit={saveBook}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') setEditing(null);
                    }}
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    <div className="edit-modal-heading">
                      <div>
                        <p className="eyebrow">EDIT SUBMISSION</p>
                        <h2>{book.title}</h2>
                      </div>
                      <button
                        type="button"
                        className="text-button"
                        aria-label="Close edit modal"
                        onClick={() => setEditing(null)}
                      >
                        ×
                      </button>
                    </div>
                    <label>
                      Title
                      <input name="title" defaultValue={book.title} required />
                    </label>
                    <label>
                      Description
                      <textarea
                        name="description"
                        defaultValue={book.description}
                        minLength={10}
                        required
                        rows={4}
                      />
                    </label>
                    <div className="form-row">
                      <label>
                        Price (Birr)
                        <input
                          name="price"
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={book.price}
                          required
                        />
                      </label>
                      <label>
                        Category
                        <select
                          name="categoryId"
                          defaultValue={book.category?.id || ''}
                        >
                          <option value="">Uncategorized</option>
                          {categories.map((category) => (
                            <option value={category.id} key={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label
                      className={`file-drop${coverDragActive ? ' is-drag-active' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setCoverDragActive(true);
                      }}
                      onDragLeave={() => setCoverDragActive(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setCoverDragActive(false);
                        const file = e.dataTransfer.files?.[0];
                        if (!file) return;
                        if (file.type.startsWith('image/')) {
                          void uploadCover(book.id, file);
                        } else {
                          onError('Please drop a PNG, JPEG, or WebP image.');
                        }
                      }}
                    >
                      Book cover image (optional)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={saving}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadCover(book.id, file);
                        }}
                      />
                      <span>
                        Drag &amp; drop a cover image here, or click to choose
                      </span>
                      <div className="upload-cover-preview">
                        <BookCover book={book} />
                      </div>
                    </label>
                    <div className="moderation-actions">
                      <button className="button dark small" disabled={saving}>
                        {saving ? 'Saving…' : 'Save changes'}
                      </button>
                      <button
                        type="button"
                        className="button ghost small"
                        onClick={() => setEditing(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </Fragment>
              ) : (
                <div className="author-submission-card" key={book.id}>
                  <span className="mini-cover library-cover-thumb">
                    <BookCover book={book} />
                  </span>
                  <div className="author-submission-meta">
                    <div className="author-submission-title-row">
                      <h3>{book.title}</h3>
                      <span className={`pill ${book.status.toLowerCase()}`}>
                        {statusLabel(book.status)}
                      </span>
                    </div>
                    <p>
                      {book.category?.name || 'Uncategorized'} ·{' '}
                      {money(book.price)} ·{' '}
                      {new Date(book.createdAt).toLocaleDateString()}
                    </p>
                    <div className="author-book-metrics">
                      <span>
                        <strong>{book.salesCount || 0}</strong>{' '}
                        {book.salesCount === 1 ? 'sale' : 'sales'}
                      </span>
                      <span>
                        <strong>{money(book.revenue || 0)}</strong> earned
                      </span>
                      <span>
                        {book.averageRating ? (
                          <>
                            <span className="stars" aria-hidden="true">
                              ★
                            </span>{' '}
                            <strong>{book.averageRating.toFixed(1)}</strong> (
                            {book.reviewCount || 0})
                          </>
                        ) : (
                          'No reviews yet'
                        )}
                      </span>
                    </div>
                    {book.status === 'REJECTED' && book.rejectionNote && (
                      <div className="author-rejection-banner">
                        <strong>Feedback:</strong> {book.rejectionNote}
                      </div>
                    )}
                  </div>
                  <div className="submission-actions">
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => navigate('read', book.id)}
                    >
                      Read
                    </button>
                    {book.status === 'APPROVED' && (
                      <button
                        type="button"
                        className="button ghost small"
                        onClick={() => navigate('detail', book.id)}
                      >
                        View
                      </button>
                    )}
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => setEditing(book)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="button ghost small danger"
                      onClick={() => void deleteBook(book)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ),
            )}
          </div>
        ) : (
          <Empty
            text={
              books.length
                ? 'No submissions match your current filter or search.'
                : 'Upload your first PDF to get started.'
            }
          />
        )}
      </div>
    </main>
  );
}
