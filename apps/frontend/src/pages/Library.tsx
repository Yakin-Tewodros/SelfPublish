import { useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCover } from '../components/BookCover';
import { Empty } from '../components/Content';
import type { LibraryItem, User } from '../types';
import { navigate } from '../utils/navigation';

type LibraryFilter = 'ALL' | 'READING' | 'FINISHED' | 'UNREAD';

function getReadingStatus(item: LibraryItem): {
  kind: 'FINISHED' | 'READING' | 'UNREAD';
  percent: number | null;
} {
  const progress = item.progress;
  if (!progress) return { kind: 'UNREAD', percent: null };
  const total = progress.totalPages || 0;
  if (total > 0) {
    if (progress.pageNumber >= total) {
      return { kind: 'FINISHED', percent: 100 };
    }
    const percent = Math.min(
      99,
      Math.max(1, Math.round((progress.pageNumber / total) * 100)),
    );
    return { kind: 'READING', percent };
  }
  return { kind: 'READING', percent: null };
}

export function Library({
  user,
  onError,
}: {
  user: User;
  onError: (message: string) => void;
}) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('ALL');

  useEffect(() => {
    api
      .get<LibraryItem[]>('/library', { headers: { 'x-user-id': user.id } })
      .then((response) => setItems(response.data))
      .catch((error) => onError(errorMessage(error)));
  }, [user.id, onError]);

  const enriched = items.map((item) => ({
    item,
    status: getReadingStatus(item),
  }));

  const finishedCount = enriched.filter(
    (entry) => entry.status.kind === 'FINISHED',
  ).length;
  const readingCount = enriched.filter(
    (entry) => entry.status.kind === 'READING',
  ).length;
  const unreadCount = enriched.filter(
    (entry) => entry.status.kind === 'UNREAD',
  ).length;

  const query = search.trim().toLowerCase();
  const visible = enriched
    .filter(({ item, status }) => {
      const matchesFilter = filter === 'ALL' || status.kind === filter;
      const matchesSearch =
        !query ||
        `${item.book.title} ${item.book.author.name}`
          .toLowerCase()
          .includes(query);
      return matchesFilter && matchesSearch;
    })
    .sort((a, b) => {
      const aTime = a.item.progress?.updatedAt
        ? new Date(a.item.progress.updatedAt).getTime()
        : 0;
      const bTime = b.item.progress?.updatedAt
        ? new Date(b.item.progress.updatedAt).getTime()
        : 0;
      if (aTime !== bTime) return bTime - aTime;
      return (
        new Date(b.item.purchasedAt).getTime() -
        new Date(a.item.purchasedAt).getTime()
      );
    });

  return (
    <main className="page library-page">
      <div className="browse-header">
        <div className="page-intro compact">
          <p className="eyebrow">YOUR READING ROOM</p>
          <h1>My library.</h1>
          <p>Your purchased books and reading history, ready to resume.</p>
        </div>
        <div className="library-search">
          <input
            type="search"
            aria-label="Search purchased books"
            placeholder="Search by title or author…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {items.length > 0 && (
        <div className="admin-role-summary admin-filter-summary library-stats">
          {(
            [
              ['All books', 'ALL', items.length],
              ['Reading', 'READING', readingCount],
              ['Finished', 'FINISHED', finishedCount],
              ['Not started', 'UNREAD', unreadCount],
            ] as const
          ).map(([label, key, count]) => (
            <button
              type="button"
              key={key}
              className={`admin-role-chip admin-filter-chip${filter === key ? ' active' : ''}`}
              onClick={() => setFilter(key)}
            >
              <span>{label}</span>
              <strong>{count}</strong>
            </button>
          ))}
        </div>
      )}

      {visible.length ? (
        <div className="library-list">
          {visible.map(({ item, status }) => {
            const actionLabel =
              status.kind === 'FINISHED'
                ? 'Read again →'
                : status.kind === 'READING'
                  ? 'Continue →'
                  : 'Read →';
            return (
              <div className="library-row" key={item.book.id}>
                <button
                  className="library-book-link"
                  aria-label={`Read ${item.book.title} online`}
                  onClick={() => navigate('read', item.book.id)}
                >
                  <span className="mini-cover library-cover-thumb">
                    <BookCover book={item.book} />
                  </span>
                  <span className="library-book-details">
                    <span className="category">
                      {item.book.category?.name || 'Independent'} ·{' '}
                      <span className="notranslate" translate="no">
                        {item.book.author.name}
                      </span>
                    </span>
                    <span className="library-title-row">
                      <strong>{item.book.title}</strong>
                      {status.kind === 'FINISHED' ? (
                        <span
                          className="library-status-badge finished"
                          title="Finished reading"
                        >
                          <span aria-hidden="true">✓</span> Finished
                        </span>
                      ) : status.kind === 'READING' ? (
                        <span className="library-status-badge reading">
                          {status.percent !== null
                            ? `${status.percent}% read`
                            : `Page ${item.progress?.pageNumber}`}
                        </span>
                      ) : (
                        <span className="library-status-badge unread">
                          Not started
                        </span>
                      )}
                    </span>
                    {status.kind === 'READING' && status.percent !== null && (
                      <span
                        className="library-progress-track"
                        role="progressbar"
                        aria-valuenow={status.percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${status.percent}% read`}
                      >
                        <span
                          className="library-progress-fill"
                          style={{ width: `${status.percent}%` }}
                        />
                      </span>
                    )}
                    <small>
                      {item.progress
                        ? `Last read ${new Date(item.progress.updatedAt).toLocaleDateString()} · Purchased ${new Date(item.purchasedAt).toLocaleDateString()}`
                        : `Purchased ${new Date(item.purchasedAt).toLocaleDateString()}`}
                    </small>
                  </span>
                </button>
                <div className="library-actions">
                  <button
                    className="button ghost small"
                    onClick={() => navigate('detail', item.book.id)}
                  >
                    Book page
                  </button>
                  <button
                    className="button dark small"
                    onClick={() => navigate('read', item.book.id)}
                  >
                    {actionLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty
          text={
            items.length
              ? 'No books match your current filter or search.'
              : 'Your library is waiting for its first story.'
          }
        />
      )}
    </main>
  );
}
