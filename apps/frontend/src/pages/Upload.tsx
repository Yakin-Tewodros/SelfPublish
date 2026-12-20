import { useEffect, useMemo, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import type { Category, User } from '../types';
import { navigate } from '../utils/navigation';

const UPLOAD_DRAFT_KEY = 'selfpublish-draft-upload';

function loadUploadDraft(): {
  title: string;
  description: string;
  price: string;
  categoryId: string;
} {
  try {
    const raw = localStorage.getItem(UPLOAD_DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{
        title: string;
        description: string;
        price: string;
        categoryId: string;
      }>;
      return {
        title: typeof parsed.title === 'string' ? parsed.title : '',
        description:
          typeof parsed.description === 'string' ? parsed.description : '',
        price: typeof parsed.price === 'string' ? parsed.price : '',
        categoryId:
          typeof parsed.categoryId === 'string' ? parsed.categoryId : '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { title: '', description: '', price: '', categoryId: '' };
}

export function Upload({
  user,
  categories,
  onError,
}: {
  user: User;
  categories: Category[];
  onError: (message: string) => void;
}) {
  const [initialDraft] = useState(loadUploadDraft);
  const [title, setTitle] = useState(initialDraft.title);
  const [description, setDescription] = useState(initialDraft.description);
  const [price, setPrice] = useState(initialDraft.price);
  const [categoryId, setCategoryId] = useState(initialDraft.categoryId);

  useEffect(() => {
    try {
      if (title || description || price || categoryId) {
        localStorage.setItem(
          UPLOAD_DRAFT_KEY,
          JSON.stringify({ title, description, price, categoryId }),
        );
      } else {
        localStorage.removeItem(UPLOAD_DRAFT_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [title, description, price, categoryId]);
  const [file, setFile] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [pdfDragActive, setPdfDragActive] = useState(false);
  const [coverDragActive, setCoverDragActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);

  const coverPreview = useMemo(
    () => (cover ? URL.createObjectURL(cover) : ''),
    [cover],
  );

  useEffect(() => {
    if (!coverPreview) return;
    return () => URL.revokeObjectURL(coverPreview);
  }, [coverPreview]);

  function handlePdfDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setPdfDragActive(false);
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    if (
      dropped.type === 'application/pdf' ||
      dropped.name.toLowerCase().endsWith('.pdf')
    ) {
      setFile(dropped);
    } else {
      onError('Please drop a valid PDF file.');
    }
  }

  function handleCoverDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setCoverDragActive(false);
    const dropped = event.dataTransfer.files?.[0];
    if (!dropped) return;
    if (dropped.type.startsWith('image/')) {
      setCover(dropped);
    } else {
      onError('Please drop a PNG, JPEG, or WebP image.');
    }
  }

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
    setProgress(0);
    try {
      await api.post('/books/upload', data, {
        headers: { 'x-user-id': user.id },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            setProgress(
              Math.min(
                100,
                Math.round((progressEvent.loaded / progressEvent.total) * 100),
              ),
            );
          }
        },
      });
      try {
        localStorage.removeItem(UPLOAD_DRAFT_KEY);
      } catch {
        // ignore storage errors
      }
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

        <label
          className={`file-drop${pdfDragActive ? ' is-drag-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setPdfDragActive(true);
          }}
          onDragLeave={() => setPdfDragActive(false)}
          onDrop={handlePdfDrop}
        >
          PDF manuscript
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <span>
            {file
              ? `${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`
              : 'Drag & drop a PDF here, or click to choose'}
          </span>
        </label>

        <label
          className={`file-drop${coverDragActive ? ' is-drag-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setCoverDragActive(true);
          }}
          onDragLeave={() => setCoverDragActive(false)}
          onDrop={handleCoverDrop}
        >
          Book cover image (optional)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(event) => setCover(event.target.files?.[0] || null)}
          />
          <span>
            {cover
              ? cover.name
              : 'Drag & drop PNG, JPEG, or WebP here, or click to choose'}
          </span>
          {coverPreview && (
            <div className="upload-cover-preview">
              <img src={coverPreview} alt="Selected cover preview" />
              <button
                type="button"
                className="button ghost small"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setCover(null);
                }}
              >
                Remove cover
              </button>
            </div>
          )}
        </label>

        {saving && (
          <div className="upload-progress-wrap" role="status" aria-live="polite">
            <div className="upload-progress-head">
              <span>Uploading submission…</span>
              <span>{progress}%</span>
            </div>
            <div className="upload-progress-track">
              <div
                className="upload-progress-fill"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <button className="button dark full" disabled={saving}>
          {saving ? `Submitting… ${progress}%` : 'Submit for review →'}
        </button>
      </form>
    </main>
  );
}
