import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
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
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState({ sales: 0, earnings: 0 });
  const [bio, setBio] = useState('');
  const [bioSaved, setBioSaved] = useState(false);
  const [savingBio, setSavingBio] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () =>
      Promise.all([
        api.get<Book[]>('/books/mine', { headers: { 'x-user-id': user.id } }),
        api.get<{
          sales: number;
          earnings: number;
          unseenRejections?: number;
        }>('/books/stats', {
          headers: { 'x-user-id': user.id },
        }),
        api.get<{ bio?: string | null }>('/authors/me/profile', {
          headers: { 'x-user-id': user.id },
        }),
      ])
        .then(([bookResponse, statsResponse, profileResponse]) => {
          setBooks(bookResponse.data);
          setStats(statsResponse.data);
          setBio(profileResponse.data.bio || '');
          if ((statsResponse.data.unseenRejections || 0) > 0) {
            void api
              .post(
                '/books/mine/seen-rejections',
                {},
                { headers: { 'x-user-id': user.id } },
              )
              .then(() => onRejectionsSeen?.())
              .catch(() => undefined);
          }
        })
        .catch((e) => onError(errorMessage(e))),
    [user.id, onError, onRejectionsSeen],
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
      const response = await api.patch<Book>(
        `/books/${editing.id}`,
        {
          title: form.get('title'),
          description: form.get('description'),
          price: Number(form.get('price')),
          categoryId: form.get('categoryId') || '',
        },
        { headers: { 'x-user-id': user.id } },
      );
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
      await api.patch(`/books/${bookId}/cover`, data, {
        headers: { 'x-user-id': user.id },
      });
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
        { headers: { 'x-user-id': user.id } },
      );
      setBio(response.data.bio || '');
      setBioSaved(true);
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSavingBio(false);
    }
  }
  async function deleteBook(book: Book) {
    if (!window.confirm(`Delete “${book.title}”?`)) return;
    try {
      await api.delete(`/books/${book.id}`, {
        headers: { 'x-user-id': user.id },
      });
      setBooks((current) => current.filter((item) => item.id !== book.id));
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  return (
    <main className="page">
      <div className="page-intro compact">
        <p className="eyebrow">AUTHOR STUDIO</p>
        <h1>
          Your stories,
          <br />
          <em>in progress.</em>
        </h1>
        <button className="button dark" onClick={() => navigate('upload')}>
          Upload a book +
        </button>
      </div>
      <div className="dashboard-grid">
        <div className="stat-card">
          <span>YOUR BOOKS</span>
          <strong>{books.length}</strong>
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
              Shown on your public author page. Leave blank to use the default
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
            About you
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
      <div className="panel">
        <div className="panel-title">
          <h2>All submissions</h2>
          <span>{books.length} total</span>
        </div>
        {books.length ? (
          books.map((book) =>
            editing?.id === book.id ? (
              <>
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
                  key={book.id}
                >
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
                  <div className="edit-modal-heading">
                    <div>
                      <p className="eyebrow">EDIT SUBMISSION</p>
                      <h2>{book.title}</h2>
                    </div>
                    <div className="edit-cover-preview">
                      <BookCover book={book} />
                    </div>
                  </div>
                  <label className="file-drop">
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
                    <span>Choose a replacement cover</span>
                  </label>
                  <div className="moderation-actions">
                    <button className="button dark small" disabled={saving}>
                      {saving ? 'Saving…' : 'Save changes'}
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setEditing(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="submission author-submission" key={book.id}>
                <div>
                  <h3>{book.title}</h3>
                  <p>
                    {book.category?.name || 'Uncategorized'} ·{' '}
                    {money(book.price)}
                  </p>
                  {book.status === 'REJECTED' && book.rejectionNote && (
                    <p className="rejection-note">
                      Reason: {book.rejectionNote}
                    </p>
                  )}
                </div>
                <span className={`pill ${book.status.toLowerCase()}`}>
                  {statusLabel(book.status)}
                </span>
                <div className="submission-actions">
                  <button
                    className="text-button"
                    onClick={() => setEditing(book)}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button danger"
                    onClick={() => void deleteBook(book)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ),
          )
        ) : (
          <Empty text="Upload your first PDF to get started." />
        )}
      </div>
    </main>
  );
}
