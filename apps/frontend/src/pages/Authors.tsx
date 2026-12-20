import { useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { BookCard } from '../components/BookCard';
import { Empty } from '../components/Content';
import { useToast } from '../components/Toast';
import type { AuthorProfile, AuthorSummary, User } from '../types';
import { navigate } from '../utils/navigation';
import { setPageMetadata } from '../utils/seo';

const DEFAULT_AUTHOR_BIO =
  'This author is an independent voice on SelfPublish and hasn’t written a bio yet.';

export function AuthorsList({
  onError,
}: {
  onError: (message: string) => void;
}) {
  const [authors, setAuthors] = useState<AuthorSummary[]>([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'popular' | 'new' | 'rated'>('popular');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<AuthorSummary[]>('/authors')
      .then((response) => setAuthors(response.data))
      .catch((err) => onError(errorMessage(err, 'Could not load authors.')))
      .finally(() => setLoading(false));
  }, [onError]);

  const query = search.trim().toLowerCase();
  const visible = authors
    .filter(
      (author) =>
        !query ||
        author.name.toLowerCase().includes(query) ||
        (author.bio || '').toLowerCase().includes(query),
    )
    .sort((a, b) => {
      if (sort === 'popular') {
        const salesDiff = (b.salesCount || 0) - (a.salesCount || 0);
        if (salesDiff !== 0) return salesDiff;
        const booksDiff = b.bookCount - a.bookCount;
        if (booksDiff !== 0) return booksDiff;
        return a.name.localeCompare(b.name);
      }
      if (sort === 'rated') {
        const ratingDiff = (b.averageRating || 0) - (a.averageRating || 0);
        if (ratingDiff !== 0) return ratingDiff;
        const reviewDiff = (b.reviewCount || 0) - (a.reviewCount || 0);
        if (reviewDiff !== 0) return reviewDiff;
        return a.name.localeCompare(b.name);
      }
      const aTime = new Date(a.latestBookAt || a.createdAt).getTime();
      const bTime = new Date(b.latestBookAt || b.createdAt).getTime();
      return bTime - aTime;
    });

  return (
    <main className="page authors-list-page">
      <div className="browse-header authors-header">
        <div className="page-intro compact">
          <p className="eyebrow">THE WRITERS</p>
          <h1>
            Independent <em>authors.</em>
          </h1>
          <p>Browse profiles and explore every book they have published.</p>
        </div>
        <div className="authors-search-wrap">
          <input
            type="search"
            aria-label="Search authors"
            placeholder="Search authors by name or bio…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Sort authors"
            value={sort}
            onChange={(e) =>
              setSort(e.target.value as 'popular' | 'new' | 'rated')
            }
          >
            <option value="popular">Popular</option>
            <option value="new">Newest</option>
            <option value="rated">Highest rated</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="centered">
          <div className="loader" />
          Loading authors…
        </div>
      ) : visible.length ? (
        <div className="authors-grid">
          {visible.map((author) => (
            <button
              type="button"
              className="author-card"
              key={author.id}
              onClick={() => navigate('authorProfile', author.id)}
            >
              <div className="author-card-top">
                <span
                  className="author-avatar notranslate"
                  translate="no"
                  aria-hidden="true"
                >
                  {author.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="author-card-identity">
                  <h2 className="notranslate" translate="no">
                    {author.name}
                  </h2>
                  <span className="author-book-count">
                    {author.bookCount}{' '}
                    {author.bookCount === 1 ? 'book' : 'books'}
                    {author.averageRating
                      ? ` · ★ ${author.averageRating.toFixed(1)}`
                      : ''}
                  </span>
                </div>
                <span className="author-card-chevron" aria-hidden="true">
                  →
                </span>
              </div>
              <p
                className={`author-card-bio${author.bio ? '' : ' is-default'}`}
              >
                {author.bio || DEFAULT_AUTHOR_BIO}
              </p>
              <span className="author-card-link">View profile →</span>
            </button>
          ))}
        </div>
      ) : (
        <Empty
          text={
            authors.length
              ? 'No authors match your search.'
              : 'No authors have published profiles yet.'
          }
        />
      )}
    </main>
  );
}

export function AuthorProfilePage({
  authorId,
  user,
  ownedBookIds,
  onError,
}: {
  authorId: string;
  user: User | null;
  ownedBookIds: string[];
  onError: (message: string) => void;
}) {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<AuthorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFavoriteAuthor, setIsFavoriteAuthor] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .get<{ authors: { id: string }[] }>('/favorites', {
        headers: { 'x-user-id': user.id },
      })
      .then((response) =>
        setIsFavoriteAuthor(
          response.data.authors.some((a) => a.id === authorId),
        ),
      )
      .catch(() => undefined);
  }, [user, authorId]);

  async function toggleFavoriteAuthor() {
    if (!user) {
      navigate('login');
      return;
    }
    try {
      const response = await api.post<{ favorited: boolean }>(
        `/favorites/authors/${authorId}`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      setIsFavoriteAuthor(response.data.favorited);
      showToast(
        response.data.favorited
          ? 'Added to favorite authors.'
          : 'Removed from favorite authors.',
        'success',
      );
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  useEffect(() => {
    api
      .get<AuthorProfile>(`/authors/${authorId}`)
      .then((response) => setProfile(response.data))
      .catch((err) => onError(errorMessage(err, 'Author not found.')))
      .finally(() => setLoading(false));
  }, [authorId, onError]);

  useEffect(() => {
    if (!profile) return;
    setPageMetadata(
      `${profile.name} | Authors | SelfPublish`,
      (profile.bio || DEFAULT_AUTHOR_BIO).slice(0, 160),
    );
  }, [profile]);

  if (loading) {
    return (
      <main className="page centered">
        <div className="loader" />
        Loading author…
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="page">
        <Empty text="We couldn't find this author profile." />
        <button className="button dark" onClick={() => navigate('authors')}>
          Browse authors
        </button>
      </main>
    );
  }

  const isSelf = user?.id === profile.id;

  return (
    <main className="page">
      <button className="back-link" onClick={() => navigate('authors')}>
        ← Back to authors
      </button>

      <section className="author-profile-hero">
        <span className="author-avatar author-avatar-lg notranslate" translate="no" aria-hidden="true">
          {profile.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="author-profile-copy">
          <p className="eyebrow">
            AUTHOR · {profile.books.length}{' '}
            {profile.books.length === 1 ? 'BOOK' : 'BOOKS'} · JOINED{' '}
            {new Date(profile.createdAt).toLocaleDateString()}
          </p>
          <h1 className="notranslate" translate="no">
            {profile.name}
          </h1>
          <p
            className={`author-profile-bio${profile.bio ? '' : ' is-default'}`}
          >
            {profile.bio || DEFAULT_AUTHOR_BIO}
          </p>
          {isSelf ? (
            <button
              type="button"
              className="button ghost small"
              onClick={() => navigate('author')}
            >
              Edit bio in Author studio
            </button>
          ) : (
            <button
              type="button"
              className={`button ghost small favorite-toggle${isFavoriteAuthor ? ' active' : ''}`}
              onClick={() => void toggleFavoriteAuthor()}
            >
              {isFavoriteAuthor ? '♥ Favorite author' : '♡ Favorite author'}
            </button>
          )}
        </div>
      </section>

      <section className="author-books-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">PUBLISHED SHELF</p>
            <h2>
              Books by{' '}
              <span className="notranslate" translate="no">
                {profile.name}
              </span>
            </h2>
          </div>
        </div>
        {profile.books.length ? (
          <div className="book-grid browse-grid">
            {profile.books.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                user={user}
                owned={
                  user?.role === 'ADMIN' ||
                  ownedBookIds.includes(book.id) ||
                  (user?.role === 'AUTHOR' && book.author.id === user.id)
                }
                onError={onError}
              />
            ))}
          </div>
        ) : (
          <Empty text="This author hasn't published any books yet." />
        )}
      </section>
    </main>
  );
}
