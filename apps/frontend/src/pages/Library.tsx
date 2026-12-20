import { useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { Empty } from '../components/Content';
import type { LibraryItem, User } from '../types';
import { navigate } from '../utils/navigation';

export function Library({
  user,
  onError,
}: {
  user: User;
  onError: (message: string) => void;
}) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [search, setSearch] = useState('');
  useEffect(() => {
    api
      .get<LibraryItem[]>('/library', { headers: { 'x-user-id': user.id } })
      .then((response) => setItems(response.data))
      .catch((error) => onError(errorMessage(error)));
  }, [user.id, onError]);
  const visible = items.filter((item) =>
    `${item.book.title} ${item.book.author.name}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <main className="page">
      <div className="page-intro compact">
        <p className="eyebrow">YOUR READING ROOM</p>
        <h1>My library.</h1>
        <p>Books you own, ready to read.</p>
      </div>
      <div className="library-search">
        <input
          aria-label="Search purchased books"
          placeholder="Search your purchased books"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {visible.length ? (
        <div className="library-list">
          {visible.map((item) => (
            <div className="library-row" key={item.book.id}>
              <button
                className="library-book-link"
                aria-label={`Read ${item.book.title} online`}
                onClick={() => navigate('read', item.book.id)}
              >
                <span className="mini-cover">
                  {item.book.title.slice(0, 1)}
                </span>
                <span className="library-book-details">
                  <span className="category">
                    {item.book.category?.name || 'Independent'} ·{' '}
                    {item.book.author.name}
                  </span>
                  <strong>{item.book.title}</strong>
                  <small>
                    Purchased {new Date(item.purchasedAt).toLocaleDateString()}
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
                  Read →
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty
          text={
            items.length
              ? 'No purchased books match your search.'
              : 'Your library is waiting for its first story.'
          }
        />
      )}
    </main>
  );
}
