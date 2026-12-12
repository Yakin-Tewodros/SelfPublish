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
        <p>Books you own, ready to read online.</p>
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
              <div className="mini-cover">{item.book.title.slice(0, 1)}</div>
              <div>
                <p className="category">
                  {item.book.category?.name || 'Independent'} ·{' '}
                  {item.book.author.name}
                </p>
                <h3>{item.book.title}</h3>
                <p>
                  Purchased {new Date(item.purchasedAt).toLocaleDateString()}
                </p>
              </div>
              <button
                className="button dark"
                onClick={() => navigate('read', item.book.id)}
              >
                Read online →
              </button>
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
