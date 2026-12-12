import { useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCard } from '../components/BookCard';
import { Empty } from '../components/Content';
import type { Book, Category, User } from '../types';
import { averageRating } from '../utils/format';

export function Home({
  newBooks,
  popularBooks,
  user,
  ownedBookIds,
  onError,
  onBrowse,
}: {
  newBooks: Book[];
  popularBooks: Book[];
  user: User | null;
  ownedBookIds: string[];
  onError: (message: string) => void;
  onBrowse: () => void;
}) {
  return (
    <main>
      <section className="hero">
        <div>
          <p className="eyebrow">THE OPEN SHELF</p>
          <h1>
            Stories worth
            <br />
            <em>staying for.</em>
          </h1>
          <p className="hero-copy">
            Discover new books from independent authors and read them online.
          </p>
          <button className="button dark" onClick={onBrowse}>
            Explore the shelf <span>↗</span>
          </button>
        </div>
        <div className="hero-art">
          <div className="sun" />
          <div className="book-stack">
            <span>
              READ
              <br />
              MORE
            </span>
          </div>
          <div className="spark">✦</div>
        </div>
      </section>
      <section className="section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">JUST ARRIVED</p>
            <h2>New on the shelf</h2>
          </div>
          <button className="text-button" onClick={onBrowse}>
            View all books →
          </button>
        </div>
        {newBooks.length ? (
          <div className="book-grid">
            {newBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                user={user}
                owned={
                  ownedBookIds.includes(book.id) ||
                  (user?.role === 'AUTHOR' && book.author.id === user.id)
                }
                onError={onError}
              />
            ))}
          </div>
        ) : (
          <Empty text="No published books yet." />
        )}
      </section>
      <section className="section home-popular">
        <div className="section-heading">
          <div>
            <p className="eyebrow">READER FAVORITES</p>
            <h2>Popular right now</h2>
          </div>
          <button className="text-button" onClick={onBrowse}>
            Explore the catalog →
          </button>
        </div>
        {popularBooks.length ? (
          <div className="book-grid">
            {popularBooks.slice(0, 3).map((book) => (
              <BookCard
                key={book.id}
                book={book}
                user={user}
                owned={
                  ownedBookIds.includes(book.id) ||
                  (user?.role === 'AUTHOR' && book.author.id === user.id)
                }
                onError={onError}
              />
            ))}
          </div>
        ) : (
          <Empty text="Popular books will appear after readers start discovering them." />
        )}
      </section>
    </main>
  );
}

export function Browse({
  books,
  categories,
  user,
  ownedBookIds,
  onError,
}: {
  books: Book[];
  categories: Category[];
  user: User | null;
  ownedBookIds: string[];
  onError: (message: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('new');
  const [items, setItems] = useState(books);
  useEffect(() => {
    api
      .get<Book[]>('/books', {
        params: {
          search: search || undefined,
          category: category || undefined,
          sort: sort === 'popular' ? 'popular' : undefined,
        },
      })
      .then((r) => setItems(r.data))
      .catch((e) => onError(errorMessage(e)));
  }, [search, category, sort, onError]);
  const sorted = [...items].sort((a, b) =>
    sort === 'rating'
      ? averageRating(b) - averageRating(a)
      : sort === 'popular'
        ? 0
        : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return (
    <main className="page">
      <div className="browse-header">
        <div className="page-intro">
          <p className="eyebrow">THE CATALOG</p>
          <h1>
            {sort === 'rating' ? (
              <>
                Highest
                <br />
                <em>rated books.</em>
              </>
            ) : sort === 'popular' ? (
              <>
                Most
                <br />
                <em>downloaded.</em>
              </>
            ) : (
              <>
                Find your next
                <br />
                <em>favorite book.</em>
              </>
            )}
          </h1>
        </div>
        <div className="filters">
          <input
            aria-label="Search books"
            placeholder="Search by title or author"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort books"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="new">Newest</option>
            <option value="popular">Popular</option>
            <option value="rating">Highest rated</option>
          </select>
        </div>
      </div>
      {sorted.length ? (
        <div className="book-grid browse-grid">
          {sorted.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              user={user}
              owned={
                ownedBookIds.includes(book.id) ||
                (user?.role === 'AUTHOR' && book.author.id === user.id)
              }
              onError={onError}
            />
          ))}
        </div>
      ) : (
        <Empty text="Nothing matches those filters." />
      )}
    </main>
  );
}

