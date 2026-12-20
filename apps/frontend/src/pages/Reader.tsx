import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import { api, errorMessage } from '../services/api';
import type { Book, User } from '../types';
import { navigate } from '../utils/navigation';

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

function PdfReaderCanvas({
  url,
  page,
  scale,
  onTotalPages,
  onError,
}: {
  url: string;
  page: number;
  scale: number;
  onTotalPages: (total: number) => void;
  onError: (message: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    const task = getDocument(url);
    task.promise
      .then(async (pdf) => {
        if (cancelled) return;
        onTotalPages(pdf.numPages);
        const pdfPage = await pdf.getPage(page);
        if (cancelled) return;
        const viewport = pdfPage.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        if (!context) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await pdfPage.render({ canvasContext: context, viewport }).promise;
      })
      .catch((error) => {
        if (!cancelled)
          onError(
            error instanceof Error
              ? error.message
              : 'Could not render this PDF',
          );
      });
    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [url, page, scale, onTotalPages, onError]);
  return <canvas className="pdf-reader-canvas" ref={canvasRef} />;
}

export function Reader({
  user,
  bookId,
  onError,
}: {
  user: User;
  bookId: string;
  onError: (message: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1.35);
  const isAdminPreview = user.role === 'ADMIN';

  useEffect(() => {
    let objectUrl = '';
    const progressRequest = isAdminPreview
      ? Promise.resolve({ data: null as { pageNumber?: number } | null })
      : api.get<{ pageNumber?: number } | null>(`/library/${bookId}/progress`, {
          headers: { 'x-user-id': user.id },
        });
    const bookRequest: Promise<{ data: Book }> = isAdminPreview
      ? api
          .get<Book[]>('/admin/books', { headers: { 'x-user-id': user.id } })
          .then((response) => {
            const found = response.data.find((item) => item.id === bookId);
            if (!found) throw new Error('Book not found');
            return { data: found };
          })
      : api.get<Book>(`/books/${bookId}`);
    Promise.all([
      bookRequest,
      api.get(`/library/${bookId}/read`, {
        headers: { 'x-user-id': user.id },
        responseType: 'blob',
      }),
      progressRequest,
    ])
      .then(([book, file, progress]) => {
        objectUrl = URL.createObjectURL(file.data);
        setBookTitle(book.data.title);
        const initialPage = Math.max(1, progress.data?.pageNumber || 1);
        setUrl(objectUrl);
        setPage(initialPage);
        setPageInput(String(initialPage));
      })
      .catch((e) => onError(errorMessage(e, 'This book could not be opened.')));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bookId, user.id, isAdminPreview, onError]);

  const save = useCallback(
    async (nextPage: number, nextTotal?: number) => {
      if (isAdminPreview) return;
      const total = nextTotal ?? totalPages;
      try {
        await api.post(
          `/library/${bookId}/progress`,
          {
            pageNumber: nextPage,
            ...(total > 0 ? { totalPages: total } : {}),
          },
          { headers: { 'x-user-id': user.id } },
        );
      } catch (e) {
        onError(errorMessage(e));
      }
    },
    [bookId, isAdminPreview, onError, totalPages, user.id],
  );

  const handleTotalPages = useCallback(
    (total: number) => {
      setTotalPages(total);
      if (total > 0 && !isAdminPreview) {
        void save(page, total);
      }
    },
    [isAdminPreview, page, save],
  );

  const goTo = useCallback(
    (nextPage: number) => {
      const next = Math.min(
        totalPages || Number.MAX_SAFE_INTEGER,
        Math.max(1, Math.floor(nextPage) || 1),
      );
      setPage(next);
      setPageInput(String(next));
      void save(next);
    },
    [save, totalPages],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      )
        return;
      if (event.key === 'ArrowLeft') goTo(page - 1);
      if (event.key === 'ArrowRight') goTo(page + 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goTo, page]);

  function submitPage(e: FormEvent) {
    e.preventDefault();
    goTo(Number(pageInput));
  }

  function handlePageClick(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < rect.width / 2) {
      if (page > 1) goTo(page - 1);
    } else if (!totalPages || page < totalPages) {
      goTo(page + 1);
    }
  }

  const progressPercent = totalPages
    ? Math.min(100, Math.round((page / totalPages) * 100))
    : 0;

  return (
    <main className="reader-page">
      <header className="reader-header">
        <div className="reader-toolbar">
          <button
            className="reader-back-button"
            onClick={() =>
              isAdminPreview ? navigate('admin', 'queue') : navigate('library')
            }
          >
            <span aria-hidden="true">←</span>{' '}
            <span>{isAdminPreview ? 'Queue' : 'Library'}</span>
          </button>
          <div className="reader-title-group">
            <h1 title={bookTitle}>{bookTitle || 'Loading…'}</h1>
            {totalPages > 0 && (
              <span className="reader-meta">
                {isAdminPreview ? 'Admin preview · ' : ''}
                {progressPercent}% complete
              </span>
            )}
          </div>
          <form className="reader-controls" onSubmit={submitPage}>
            <div className="reader-control-group">
              <button
                type="button"
                className="reader-icon-button reader-nav-desktop"
                disabled={page <= 1}
                onClick={() => goTo(page - 1)}
                aria-label="Previous page"
              >
                ←
              </button>
              <label className="reader-page-field">
                <span className="reader-page-label">Page</span>
                <input
                  type="number"
                  min="1"
                  max={totalPages || undefined}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  aria-label="Go to page"
                />
              </label>
              <span className="reader-page-total">
                {totalPages ? `/ ${totalPages}` : ''}
              </span>
              <button
                type="button"
                className="reader-icon-button reader-nav-desktop"
                disabled={Boolean(totalPages) && page >= totalPages}
                onClick={() => goTo(page + 1)}
                aria-label="Next page"
              >
                →
              </button>
              <button type="submit" className="reader-go-button">
                Go
              </button>
            </div>
            <div
              className="reader-control-group zoom-controls"
              aria-label="Zoom controls"
            >
              <button
                type="button"
                className="reader-icon-button"
                aria-label="Zoom out"
                disabled={zoom <= 0.8}
                onClick={() => setZoom((value) => Math.max(0.8, value - 0.15))}
              >
                −
              </button>
              <span className="zoom-value">
                {Math.round((zoom / 1.35) * 100)}%
              </span>
              <button
                type="button"
                className="reader-icon-button"
                aria-label="Zoom in"
                disabled={zoom >= 2.4}
                onClick={() => setZoom((value) => Math.min(2.4, value + 0.15))}
              >
                +
              </button>
            </div>
          </form>
        </div>
        {totalPages > 0 && (
          <div
            className="reader-progress-track"
            role="progressbar"
            aria-valuenow={page}
            aria-valuemin={1}
            aria-valuemax={totalPages}
            aria-label="Reading progress"
          >
            <div
              className="reader-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </header>
      {url ? (
        <>
          <div className="pdf-reader">
            <div
              className="pdf-page-stage"
              onClick={handlePageClick}
              role="presentation"
            >
              {page > 1 && (
                <span className="page-turn-hint prev" aria-hidden="true">
                  &larr;
                </span>
              )}
              <PdfReaderCanvas
                key={zoom}
                url={url}
                page={page}
                scale={zoom}
                onTotalPages={handleTotalPages}
                onError={onError}
              />
              {(!totalPages || page < totalPages) && (
                <span className="page-turn-hint next" aria-hidden="true">
                  &rarr;
                </span>
              )}
            </div>
          </div>
          <nav className="reader-mobile-nav" aria-label="Page navigation">
            <button
              type="button"
              className="button ghost"
              disabled={page <= 1}
              onClick={() => goTo(page - 1)}
              aria-label="Previous page"
            >
              ←
            </button>
            <span className="reader-mobile-count">
              {totalPages ? `${page} / ${totalPages}` : page}
            </span>
            <button
              type="button"
              className="button ghost"
              disabled={Boolean(totalPages) && page >= totalPages}
              onClick={() => goTo(page + 1)}
              aria-label="Next page"
            >
              →
            </button>
          </nav>
        </>
      ) : (
        <div className="reader-loading">
          <div className="reader-loading-inner">
            <div className="loader" />
            <span>Opening your book…</span>
          </div>
        </div>
      )}
    </main>
  );
}
