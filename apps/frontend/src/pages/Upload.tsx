import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import type { Category, User } from '../types';
import { navigate } from '../utils/navigation';

export function Upload({
  user,
  categories,
  onError,
}: {
  user: User;
  categories: Category[];
  onError: (message: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return onError('Choose a PDF file first.');
    const data = new FormData();
    data.append('title', title);
    data.append('description', description);
    data.append('price', price);
    data.append('categoryId', categoryId);
    data.append('file', file);
    if (cover) data.append('cover', cover);
    setSaving(true);
    try {
      await api.post('/books/upload', data, {
        headers: { 'x-user-id': user.id },
      });
      navigate('author');
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="page narrow">
      <button className="back-link" onClick={() => navigate('author')}>
        ← Back to studio
      </button>
      <div className="page-intro compact">
        <p className="eyebrow">NEW SUBMISSION</p>
        <h1>
          Put it out
          <br />
          <em>into the world.</em>
        </h1>
      </div>
      <form className="form-card" onSubmit={submit}>
        <label>
          Book title
          <input
            required
            minLength={2}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="The title of your book"
          />
        </label>
        <label>
          Description
          <textarea
            required
            minLength={10}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What will readers find inside?"
            rows={5}
          />
        </label>
        <div className="form-row">
          <label>
            Price (Birr)
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              placeholder="850.00"
            />
          </label>
          <label>
            Category
            <select
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">Choose one</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="file-drop">
          PDF manuscript
          <input
            required
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <span>{file ? file.name : 'Choose a PDF · max 40 MB'}</span>
        </label>
        <label className="file-drop">
          Book cover image (optional)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => setCover(event.target.files?.[0] || null)}
          />
          <span>
            {cover
              ? cover.name
              : 'If omitted, page 1 of the PDF is used · max 5 MB'}
          </span>
        </label>
        <button disabled={saving} className="button dark full">
          {saving ? 'Uploading…' : 'Submit for review →'}
        </button>
      </form>
    </main>
  );
}
