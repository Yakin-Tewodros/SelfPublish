import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, MouseEvent, TouchEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { useToast } from '../components/Toast';
import type { Bookmark, User } from '../types';
import { navigate } from '../utils/navigation';

const BASE_ZOOM = 100;
const MIN_ZOOM = 60;
const MAX_ZOOM = 200;
const ZOOM_STEP = 15;
const PREFETCH_AHEAD = 3;
type ReaderTheme = 'light' | 'sepia' | 'dark';

function loadReaderTheme(): ReaderTheme {
  try {
    const savedReader = localStorage.getItem('selfpublish-reader-theme');
    if (
      savedReader === 'light' ||
      savedReader === 'sepia' ||
      savedReader === 'dark'
    ) {
      return savedReader;
    }
    const siteTheme = localStorage.getItem('selfpublish-theme');
    if (siteTheme === 'dark' || siteTheme === 'light') {
      return siteTheme;
    }
  } catch {
    // ignore storage errors
  }
  if (
    typeof document !== 'undefined' &&
    document.documentElement.dataset.theme === 'dark'
  ) {
    return 'dark';
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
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
  const { showToast } = useToast();
  const [bookTitle, setBookTitle] = useState('');
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [totalPages, setTotalPages] = useState(0);
  const [pageSrc, setPageSrc] = useState('');
  const [loadedPage, setLoadedPage] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(BASE_ZOOM);
  const [theme, setTheme] = useState<ReaderTheme>(loadReaderTheme);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const readerRef = useRef<HTMLElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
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
    [bookId],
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
          .get<{ pageNumber?: number } | null>(`/library/${bookId}/progress`)
          .catch(() => ({ data: null }));

    Promise.all([
      api.get<{ id: string; title: string; totalPages: number }>(
        `/library/${bookId}/info`,
      ),
      progressRequest,
      api
        .get<Bookmark[]>(`/library/${bookId}/bookmarks`)
        .catch(() => ({ data: [] as Bookmark[] })),
    ])
      .then(([infoResponse, progressResponse, bookmarksResponse]) => {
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
        setBookmarks(bookmarksResponse.data);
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
        if (!cancelled) {
          setPageSrc(objectUrl);
          setLoadedPage(page);
        }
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
        );
      } catch (e) {
        onError(errorMessage(e));
      }
    },
    [bookId, isAdminPreview, onError, totalPages],
  );

  const goTo = useCallback(
    (nextPage: number) => {
      const next = Math.min(
        totalPages || Number.MAX_SAFE_INTEGER,
        Math.max(1, Math.floor(nextPage) || 1),
      );
      setPage(next);
      setPageInput(String(next));
      const cached = pageCacheRef.current.get(next);
      if (cached) {
        setPageSrc(cached);
        setLoadedPage(next);
      }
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

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  function cycleTheme(next: ReaderTheme) {
    setTheme(next);
    try {
      localStorage.setItem('selfpublish-reader-theme', next);
    } catch {
      // ignore storage errors
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else if (readerRef.current?.requestFullscreen) {
      void readerRef.current.requestFullscreen().catch(() => undefined);
    }
  }

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    if (zoomPercent > BASE_ZOOM || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  }

  function handleTouchEnd(e: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || zoomPercent > BASE_ZOOM || e.changedTouches.length !== 1) {
      return;
    }
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0 && (!totalPages || page < totalPages)) {
      goTo(page + 1);
    } else if (dx > 0 && page > 1) {
      goTo(page - 1);
    }
  }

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

  const isBookmarked = bookmarks.some((b) => b.pageNumber === page);

  async function toggleBookmark() {
    try {
      if (isBookmarked) {
        await api.delete(`/library/${bookId}/bookmarks/${page}`);
        setBookmarks((current) => current.filter((b) => b.pageNumber !== page));
        showToast(`Removed bookmark for page ${page}.`, 'info');
      } else {
        const response = await api.post<Bookmark>(
          `/library/${bookId}/bookmarks`,
          { pageNumber: page },
        );
        setBookmarks((current) =>
          [...current, response.data].sort(
            (a, b) => a.pageNumber - b.pageNumber,
          ),
        );
        showToast(`Bookmarked page ${page}.`, 'success');
      }
    } catch (e) {
      onError(errorMessage(e));
    }
  }

  async function removeBookmark(pageNumber: number) {
    try {
      await api.delete(`/library/${bookId}/bookmarks/${pageNumber}`);
      setBookmarks((current) =>
        current.filter((b) => b.pageNumber !== pageNumber),
      );
    } catch (e) {
      onError(errorMessage(e));
    }
  }

  const isZoomed = zoomPercent > BASE_ZOOM;
  const zoomRatio = zoomPercent / BASE_ZOOM;
  const progressPercent = totalPages
    ? Math.min(100, Math.round((page / totalPages) * 100))
    : 0;

  return (
    <main className={`reader-page theme-${theme}`} ref={readerRef}>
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
            <div
              className="reader-control-group reader-theme-group"
              role="group"
              aria-label="Reading theme"
            >
              {(['light', 'sepia', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`reader-theme-dot ${mode}${theme === mode ? ' active' : ''}`}
                  aria-label={`${mode} theme`}
                  title={`${mode[0].toUpperCase()}${mode.slice(1)} theme`}
                  aria-pressed={theme === mode}
                  onClick={() => cycleTheme(mode)}
                />
              ))}
              <button
                type="button"
                className={`reader-icon-button${isBookmarked ? ' active' : ''}`}
                aria-label={
                  isBookmarked ? 'Remove bookmark' : 'Bookmark this page'
                }
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                onClick={() => void toggleBookmark()}
              >
                {isBookmarked ? '★' : '☆'}
              </button>
              <button
                type="button"
                className="reader-icon-button"
                aria-label="Open bookmarks"
                title={`Bookmarks (${bookmarks.length})`}
                onClick={() => setBookmarksOpen((open) => !open)}
              >
                ☰
              </button>
              <button
                type="button"
                className="reader-icon-button"
                aria-label={
                  isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'
                }
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? '⤢' : '⛶'}
              </button>
            </div>
          </form>
        </div>
        {bookmarksOpen && (
          <div className="reader-bookmarks-drawer">
            <div className="reader-bookmarks-head">
              <strong>Bookmarks ({bookmarks.length})</strong>
              <button
                type="button"
                className="text-button"
                onClick={() => setBookmarksOpen(false)}
              >
                Close
              </button>
            </div>
            {bookmarks.length ? (
              <div className="reader-bookmarks-list">
                {bookmarks.map((bm) => (
                  <div className="reader-bookmark-chip" key={bm.id}>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        goTo(bm.pageNumber);
                        setBookmarksOpen(false);
                      }}
                    >
                      Page {bm.pageNumber}
                    </button>
                    <button
                      type="button"
                      className="text-button danger"
                      aria-label={`Delete bookmark page ${bm.pageNumber}`}
                      onClick={() => void removeBookmark(bm.pageNumber)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="reader-bookmarks-empty">
                No bookmarks yet. Click ☆ to save a page.
              </p>
            )}
          </div>
        )}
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
      {ready ? (
        <>
          <div
            className={`pdf-reader${isZoomed ? ' is-zoomed' : ''}`}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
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
              {loadedPage === page && pageSrc ? (
                <img
                  className="pdf-reader-canvas"
                  src={pageSrc}
                  alt={`Page ${page} of ${bookTitle || 'book'}`}
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                  style={{ '--zoom-ratio': zoomRatio } as CSSProperties}
                />
              ) : (
                <div
                  className="pdf-page-loading"
                  role="status"
                  aria-live="polite"
                  style={{ '--zoom-ratio': zoomRatio } as CSSProperties}
                >
                  <div className="loader" />
                  <span>Loading page {page}…</span>
                </div>
              )}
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
