import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, MouseEvent } from 'react';
import { api, errorMessage } from '../services/api';
import type { User } from '../types';
import { navigate } from '../utils/navigation';

const BASE_ZOOM = 100;
const MIN_ZOOM = 60;
const MAX_ZOOM = 200;
const ZOOM_STEP = 15;
const PREFETCH_AHEAD = 3;

export function Reader({
  user,
  bookId,
  onError,
}: {
  user: User;
  bookId: string;
  onError: (message: string) => void;
}) {
  const [bookTitle, setBookTitle] = useState('');
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [totalPages, setTotalPages] = useState(0);
  const [pageSrc, setPageSrc] = useState('');
  const [ready, setReady] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(BASE_ZOOM);
  const pageCacheRef = useRef<Map<number, string>>(new Map());
  const inFlightRef = useRef<Map<number, Promise<string>>>(new Map());
  const isAdminPreview = user.role === 'ADMIN';

  const fetchPageImage = useCallback(
    async (pageNumber: number): Promise<string> => {
      const cached = pageCacheRef.current.get(pageNumber);
      if (cached) return cached;
      const existing = inFlightRef.current.get(pageNumber);
      if (existing) return existing;
      const promise = api
        .get<Blob>(`/library/${bookId}/pages/${pageNumber}`, {
          headers: { 'x-user-id': user.id },
          responseType: 'blob',
        })
        .then((response) => {
          const objectUrl = URL.createObjectURL(response.data);
          pageCacheRef.current.set(pageNumber, objectUrl);
          return objectUrl;
        })
        .finally(() => {
          inFlightRef.current.delete(pageNumber);
        });
      inFlightRef.current.set(pageNumber, promise);
      return promise;
    },
    [bookId, user.id],
  );

  useEffect(() => {
    const cache = pageCacheRef.current;
    const inFlight = inFlightRef.current;
    return () => {
      for (const objectUrl of cache.values()) {
        URL.revokeObjectURL(objectUrl);
      }
      cache.clear();
      inFlight.clear();
    };
  }, [bookId]);

  useEffect(() => {
    let cancelled = false;
    const progressRequest = isAdminPreview
      ? Promise.resolve({ data: null as { pageNumber?: number } | null })
      : api
          .get<{ pageNumber?: number } | null>(`/library/${bookId}/progress`, {
            headers: { 'x-user-id': user.id },
          })
          .catch(() => ({ data: null }));

    Promise.all([
      api.get<{ id: string; title: string; totalPages: number }>(
        `/library/${bookId}/info`,
        { headers: { 'x-user-id': user.id } },
      ),
      progressRequest,
    ])
      .then(([infoResponse, progressResponse]) => {
        if (cancelled) return;
        const total = Math.max(1, infoResponse.data.totalPages || 1);
        const initialPage = Math.min(
          total,
          Math.max(1, progressResponse.data?.pageNumber || 1),
        );
        setBookTitle(infoResponse.data.title);
        setTotalPages(total);
        setPage(initialPage);
        setPageInput(String(initialPage));
        setReady(true);
      })
      .catch((e) => {
        if (!cancelled) {
          onError(errorMessage(e, 'This book could not be opened.'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, user.id, isAdminPreview, onError]);

  useEffect(() => {
    if (!ready || !totalPages) return;
    let cancelled = false;

    void fetchPageImage(page)
      .then((objectUrl) => {
        if (!cancelled) setPageSrc(objectUrl);
      })
      .catch((e) => {
        if (!cancelled) onError(errorMessage(e, 'Could not load this page.'));
      });

    if (page + 1 <= totalPages) {
      const targets: number[] = [];
      for (let offset = 1; offset <= PREFETCH_AHEAD; offset += 1) {
        const nextPage = page + offset;
        if (nextPage <= totalPages && !pageCacheRef.current.has(nextPage)) {
          targets.push(nextPage);
        }
      }
      void (async () => {
        for (const nextPage of targets) {
          if (cancelled) break;
          await fetchPageImage(nextPage).catch(() => undefined);
        }
      })();
    }
    if (page - 1 >= 1 && !pageCacheRef.current.has(page - 1)) {
      void fetchPageImage(page - 1).catch(() => undefined);
    }

    return () => {
      cancelled = true;
    };
  }, [ready, page, totalPages, fetchPageImage, onError]);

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
      if (event.key === 'ArrowLeft' && page > 1) goTo(page - 1);
      if (event.key === 'ArrowRight' && (!totalPages || page < totalPages)) {
        goTo(page + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goTo, page, totalPages]);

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

  const isZoomed = zoomPercent > BASE_ZOOM;
  const zoomRatio = zoomPercent / BASE_ZOOM;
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
            <button
              type="button"
              className="reader-title-button"
              title={bookTitle ? `View ${bookTitle}` : undefined}
              onClick={() => navigate('detail', bookId)}
            >
              {bookTitle || 'Loading…'}
            </button>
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
                disabled={zoomPercent <= MIN_ZOOM}
                onClick={() =>
                  setZoomPercent((value) => Math.max(MIN_ZOOM, value - ZOOM_STEP))
                }
              >
                −
              </button>
              <button
                type="button"
                className={`zoom-value${zoomPercent !== BASE_ZOOM ? ' zoom-reset' : ''}`}
                disabled={zoomPercent === BASE_ZOOM}
                onClick={() => setZoomPercent(BASE_ZOOM)}
                aria-label="Reset zoom to 100%"
                title="Reset zoom to 100%"
              >
                {zoomPercent}%
              </button>
              {zoomPercent !== BASE_ZOOM && (
                <button
                  type="button"
                  className="reader-fit-button"
                  onClick={() => setZoomPercent(BASE_ZOOM)}
                  aria-label="Fit to page (100%)"
                >
                  100%
                </button>
              )}
              <button
                type="button"
                className="reader-icon-button"
                aria-label="Zoom in"
                disabled={zoomPercent >= MAX_ZOOM}
                onClick={() =>
                  setZoomPercent((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP))
                }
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
      {pageSrc ? (
        <>
          <div className={`pdf-reader${isZoomed ? ' is-zoomed' : ''}`}>
            <div
              className="pdf-page-stage"
              onClick={handlePageClick}
              onContextMenu={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
              role="presentation"
            >
              {page > 1 && (
                <span className="page-turn-hint prev" aria-hidden="true">
                  &larr;
                </span>
              )}
              <img
                className="pdf-reader-canvas"
                src={pageSrc}
                alt={`Page ${page} of ${bookTitle || 'book'}`}
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onDragStart={(e) => e.preventDefault()}
                style={{ '--zoom-ratio': zoomRatio } as CSSProperties}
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
