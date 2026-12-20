import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { Empty } from '../components/Content';
import { useConfirm } from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import type { Category, User } from '../types';

type AdminCategory = Category & { _count?: { books: number } };

export function AdminCategories({
  onError,
  onCategoriesChange,
}: {
  user: User;
  onError: (message: string) => void;
  onCategoriesChange?: () => void;
}) {
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    return api
      .get<AdminCategory[]>('/admin/categories')
      .then((response) => setCategories(response.data))
      .catch((err) => onError(errorMessage(err)));
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createCategory(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setSaving(true);
    try {
      await api.post(
        '/admin/categories',
        { name },
      );
      setNewName('');
      showToast('Category created.', 'success');
      void load();
      onCategoriesChange?.();
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveEdit(e: FormEvent, id: string) {
    e.preventDefault();
    const name = editingName.trim();
    if (!name) return;
    setSaving(true);
    try {
      await api.patch(
        `/admin/categories/${id}`,
        { name },
      );
      setEditingId(null);
      setEditingName('');
      showToast('Category updated.', 'success');
      void load();
      onCategoriesChange?.();
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function removeCategory(cat: AdminCategory) {
    const count = cat._count?.books || 0;
    const ok = await confirm({
      title: `Delete “${cat.name}”?`,
      message: count
        ? `${count} book(s) in this category will become uncategorized.`
        : 'This category will be removed from the catalog.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/admin/categories/${cat.id}`);
      showToast('Category deleted.', 'success');
      void load();
      onCategoriesChange?.();
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  return (
    <div className="panel admin-data-panel">
      <div className="panel-title">
        <div>
          <h2>Categories</h2>
          <p className="panel-subtitle">
            Create, rename, or remove catalog genres
          </p>
        </div>
        <span className="admin-count-badge">{categories.length}</span>
      </div>

      <form className="admin-category-create" onSubmit={createCategory}>
        <input
          type="text"
          maxLength={60}
          required
          aria-label="New category name"
          placeholder="New category name (e.g. Poetry)…"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="button dark small" disabled={saving}>
          Add category
        </button>
      </form>

      {categories.length ? (
        <div className="admin-queue-list">
          {categories.map((cat) => (
            <div className="admin-queue-item" key={cat.id}>
              {editingId === cat.id ? (
                <form
                  className="admin-category-edit"
                  onSubmit={(e) => void saveEdit(e, cat.id)}
                >
                  <input
                    type="text"
                    required
                    autoFocus
                    maxLength={60}
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                  />
                  <div className="moderation-actions">
                    <button
                      type="submit"
                      className="button dark small"
                      disabled={saving}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="admin-queue-row">
                  <div className="admin-queue-meta">
                    <h3>{cat.name}</h3>
                    <p>
                      <span className="admin-date-cell">{cat.slug}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {cat._count?.books || 0}{' '}
                        {(cat._count?.books || 0) === 1 ? 'book' : 'books'}
                      </span>
                    </p>
                  </div>
                  <div className="moderation-actions">
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditingName(cat.name);
                      }}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className="button ghost small danger"
                      onClick={() => void removeCategory(cat)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty text="No categories yet. Add your first category above." />
      )}
    </div>
  );
}
