import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent, ReactNode } from 'react';
import { api, errorMessage } from './services/api';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import './App.css';

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

type Role = 'ADMIN' | 'AUTHOR' | 'READER';
type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  accountStatus?: string;
};
type AuthResponse = User & { token?: string; pendingApproval?: boolean };
type AdminOrder = {
  id: string;
  total: number;
  status: string;
  createdAt: string;
  reader: { name: string; email: string };
  items: { book: { title: string } }[];
};
type Review = {
  id: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  user: { name: string };
};
type Category = { id: string; name: string; slug: string };
type Book = {
  id: string;
  title: string;
  description: string;
  price: number;
  status: string;
  createdAt: string;
  author: { id?: string; name: string };
  category?: Category | null;
  originalFilename?: string;
  coverUrl?: string | null;
  rejectionNote?: string | null;
  reviews?: Review[];
};
type LibraryItem = { book: Book; purchasedAt: string };
type View =
  | 'home'
  | 'browse'
  | 'detail'
  | 'login'
  | 'signup'
  | 'library'
  | 'author'
  | 'upload'
  | 'admin'
  | 'read'
  | 'contact'
  | 'tos';

const savedUser = localStorage.getItem('selfpublish-user');
const initialUser: User | null = savedUser ? JSON.parse(savedUser) : null;

function navigate(view: View, id?: string) {
  window.location.hash = id ? `#/${view}/${id}` : `#/${view}`;
}
function currentRoute(): { view: View; id?: string } {
  const [view, id] = window.location.hash.replace('#/', '').split('/');
  return { view: (view || 'home') as View, id };
}
function money(value: number) {
  return `Br ${value.toFixed(2)}`;
}
function averageRating(book: Book) {
  const ratings = book.reviews?.map((review) => review.rating) || [];
  return ratings.length
    ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
    : 0;
}
function statusLabel(status: string) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}
function coverSource(book: Book) {
  return book.coverUrl ? `${api.defaults.baseURL}/books/${book.id}/cover` : '';
}
function BookCover({ book }: { book: Book }) {
  return coverSource(book) ? (
    <img src={coverSource(book)} alt={`${book.title} cover`} />
  ) : (
    <span className="cover-placeholder">
      {book.category?.name || 'BOOK'}
      <strong>{book.title.slice(0, 1)}</strong>
    </span>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(initialUser);
  const [route, setRoute] = useState(currentRoute());
  const [books, setBooks] = useState<Book[]>([]);
  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [ownedBookIds, setOwnedBookIds] = useState<string[]>([]);
  const [adminNeedsAttention, setAdminNeedsAttention] = useState(false);
  const [topbarHidden, setTopbarHidden] = useState(false);

  useEffect(() => {
    const onHash = () => {
      setError('');
      setRoute(currentRoute());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!user || (user.role !== 'READER' && user.role !== 'AUTHOR')) return;
    api.get<LibraryItem[]>('/library', { headers: { 'x-user-id': user.id } }).then((response) => setOwnedBookIds(response.data.map((item) => item.book.id))).catch(() => setOwnedBookIds([]));
  }, [user]);
  useEffect(() => {
    let previousY = window.scrollY;
    const onScroll = () => { const currentY = window.scrollY; setTopbarHidden(currentY > 72 && currentY > previousY); previousY = currentY; };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    api.get<Record<string, number>>('/admin/stats', { headers: { 'x-user-id': user.id } }).then((response) => setAdminNeedsAttention((response.data.pendingBooks || 0) > 0)).catch(() => setAdminNeedsAttention(false));
  }, [user]);
  useEffect(() => {
    const sessionRequest = localStorage.getItem('selfpublish-token')
      ? api.get<User>('/auth/me')
      : Promise.resolve(null);
    Promise.all([
      api.get<Book[]>('/books'),
      api.get<Book[]>('/books/popular'),
      api.get<Category[]>('/categories'),
      sessionRequest,
    ])
      .then(
        ([
          bookResponse,
          popularResponse,
          categoryResponse,
          sessionResponse,
        ]) => {
          setBooks(bookResponse.data);
          setPopularBooks(popularResponse.data);
          setCategories(categoryResponse.data);
          if (sessionResponse) setUser(sessionResponse.data);
        },
      )
      .catch((e) =>
        setError(errorMessage(e, 'The marketplace is unavailable right now.')),
      )
      .finally(() => setLoading(false));
  }, []);

  function login(nextUser: AuthResponse) {
    setUser(nextUser);
    localStorage.setItem('selfpublish-user', JSON.stringify(nextUser));
    if (nextUser.token)
      localStorage.setItem('selfpublish-token', nextUser.token);
    navigate('home');
  }
  function logout() {
    void api.post('/auth/logout').catch(() => undefined);
    setUser(null);
    localStorage.removeItem('selfpublish-user');
    localStorage.removeItem('selfpublish-token');
    navigate('home');
  }
  const visibleBooks = books.slice(0, 3);

  return (
    <div className={`app-shell${route.view === 'read' ? ' reader-shell' : ''}`}>
      <header className={`topbar${topbarHidden ? ' topbar-hidden' : ''}`}>
        <button className="brand" onClick={() => navigate('home')}>
          <span className="brand-mark">SP</span>
          <span>SelfPublish</span>
        </button>
        <nav className="nav-links">
          <button className={route.view === 'browse' ? 'active' : ''} onClick={() => navigate('browse')}>Browse</button>
          {(user?.role === 'READER' || user?.role === 'AUTHOR') && (
            <button className={route.view === 'library' ? 'active' : ''} onClick={() => navigate('library')}>My library</button>
          )}
          {user?.role === 'AUTHOR' && (
            <button className={route.view === 'author' ? 'active' : ''} onClick={() => navigate('author')}>Author studio</button>
          )}
          {user?.role === 'ADMIN' && (
          <button className={`overview-top-nav${route.view === 'admin' && !route.id ? ' active' : ''}`} onClick={() => navigate('admin')}>Admin overview{adminNeedsAttention && <span className="admin-alert-badge">!</span>}</button>
          )}
        </nav>
        <div className="account-area">
          {user ? (
            <>
              <span className="user-name">{user.name}</span><span className="profile-avatar" aria-label={`${user.name} profile`}><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="10" r="5" /><path d="M6 28c1.4-6.1 4.8-9 10-9s8.6 2.9 10 9" /></svg></span>
              <button className="button ghost small" onClick={logout}>
                Sign out
              </button>
            </>
          ) : (
            <button
              className="button dark small"
              onClick={() => navigate('login')}
            >
              Sign in
            </button>
          )}
        </div>
      </header>
      {error && (
        <div className="alert error">
          {error}
          <button onClick={() => setError('')}>×</button>
        </div>
      )}
      {loading && route.view === 'home' ? (
        <main className="page centered">
          <div className="loader" />
          Loading the shelf…
        </main>
      ) : route.view === 'login' ? (
        <Login onLogin={login} />
      ) : route.view === 'signup' ? (
        <Signup onLogin={login} />
      ) : route.view === 'browse' ? (
        <Browse books={books} categories={categories} user={user} ownedBookIds={ownedBookIds} onError={setError} />
      ) : route.view === 'detail' && route.id ? (
        <BookDetail bookId={route.id} user={user} onError={setError} />
      ) : route.view === 'library' && user ? (
        <Library user={user} onError={setError} />
      ) : route.view === 'author' && user ? (
        <AuthorWithCover
          user={user}
          categories={categories}
          onError={setError}
        />
      ) : route.view === 'upload' && user ? (
        <Upload user={user} categories={categories} onError={setError} />
      ) : route.view === 'admin' && user ? (
        route.id === 'queue' ||
        route.id === 'users' ||
        route.id === 'orders' ? (
          <AdminSection user={user} section={route.id} onError={setError} />
        ) : (
          <AdminDashboard user={user} onError={setError} />
        )
      ) : route.view === 'read' && user && route.id ? (
        <Reader user={user} bookId={route.id} onError={setError} />
      ) : route.view === 'contact' ? (
        <InfoPage title="Contact us" eyebrow="GET IN TOUCH"><p>Questions about a book, account, or purchase? Email us at <a href="mailto:hello@selfpublish.test">hello@selfpublish.test</a>.</p></InfoPage>
      ) : route.view === 'tos' ? (
        <InfoPage title="Terms of service" eyebrow="THE AGREEMENT"><p>SelfPublish provides an online marketplace for independent authors and readers. By using the service, you agree to use it lawfully, respect authors’ rights, and keep your account details secure.</p><p>Authors retain ownership of their work. Readers receive access to purchased books for online reading through their account.</p></InfoPage>
      ) : (
        <Home
          newBooks={visibleBooks}
          popularBooks={popularBooks}
          user={user}
          ownedBookIds={ownedBookIds}
          onError={setError}
          onBrowse={() => navigate('browse')}
        />
      )}
      <footer>
        <span>SelfPublish</span>
        <span><button className="text-button" onClick={() => navigate('contact')}>Contact us</button> · <button className="text-button" onClick={() => navigate('tos')}>Terms of service</button></span>
      </footer>
    </div>
  );
}

function Home({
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
              <BookCard key={book.id} book={book} user={user} owned={ownedBookIds.includes(book.id) || (user?.role === 'AUTHOR' && book.author.id === user.id)} onError={onError} />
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
              <BookCard key={book.id} book={book} user={user} owned={ownedBookIds.includes(book.id) || (user?.role === 'AUTHOR' && book.author.id === user.id)} onError={onError} />
            ))}
          </div>
        ) : (
          <Empty text="Popular books will appear after readers start discovering them." />
        )}
      </section>
    </main>
  );
}

function BookCard({ book, user, owned, onError }: { book: Book; user: User | null; owned: boolean; onError: (message: string) => void }) {
  const rating = averageRating(book);
  async function getBook(event: MouseEvent) {
    event.stopPropagation();
    if (!user) { navigate('login'); return; }
    if (user.role === 'ADMIN' || owned) { navigate('read', book.id); return; }
    if (user.role !== 'READER' && user.role !== 'AUTHOR') { onError('Only readers and authors can purchase books.'); return; }
    try { await api.post(`/books/${book.id}/purchase`, {}, { headers: { 'x-user-id': user.id } }); navigate('read', book.id); } catch (e) { onError(errorMessage(e)); }
  }
  return (
    <article className="book-card" onClick={() => navigate('detail', book.id)} onMouseMove={(event) => { const rect = event.currentTarget.getBoundingClientRect(); const x = (event.clientX - rect.left) / rect.width - 0.5; const y = (event.clientY - rect.top) / rect.height - 0.5; event.currentTarget.style.setProperty('--tilt-x', `${-y * 7}deg`); event.currentTarget.style.setProperty('--tilt-y', `${x * 7}deg`); }} onMouseLeave={(event) => { event.currentTarget.style.setProperty('--tilt-x', '0deg'); event.currentTarget.style.setProperty('--tilt-y', '0deg'); }}>
      <div className="cover">
        <BookCover book={book} />
      </div>
      <div className="book-meta">
        <p className="category">
          {book.category?.name || 'Independent'} · {book.author.name}
        </p>
        <h3>{book.title}</h3>
        <p className="book-rating">
          {rating
            ? `★ ${rating.toFixed(1)} · ${book.reviews?.length || 0}`
            : 'No ratings yet'}
        </p>
        <div className="price-row"><button className={`get-button${owned || user?.role === 'ADMIN' ? ' read-button' : ''}`} onClick={getBook}>{owned || user?.role === 'ADMIN' ? 'Read' : 'Get'}</button><p className="price">{money(book.price)}</p></div>
      </div>
    </article>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <span>✧</span>
      <p>{text}</p>
    </div>
  );
}

function InfoPage({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  return <main className="page narrow info-page"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><div className="info-copy">{children}</div></main>;
}

function Browse({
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
            <BookCard key={book.id} book={book} user={user} owned={ownedBookIds.includes(book.id) || (user?.role === 'AUTHOR' && book.author.id === user.id)} onError={onError} />
          ))}
        </div>
      ) : (
        <Empty text="Nothing matches those filters." />
      )}
    </main>
  );
}

function BookDetail({
  bookId,
  user,
  onError,
}: {
  bookId: string;
  user: User | null;
  onError: (message: string) => void;
}) {
  const [book, setBook] = useState<Book | null>(null);
  const [buying, setBuying] = useState(false);
  const [owned, setOwned] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);
  useEffect(() => {
    const canOwn = user?.role === 'READER' || user?.role === 'AUTHOR';
    const requests: [
      Promise<{ data: Book }>,
      Promise<{ data: LibraryItem[] }> | null,
    ] = [
      api.get<Book>(`/books/${bookId}`),
      canOwn
        ? api.get<LibraryItem[]>('/library', {
            headers: { 'x-user-id': user.id },
          })
        : null,
    ];
    Promise.all(requests)
      .then(([bookResponse, libraryResponse]) => {
        setBook(bookResponse.data);
        setOwned(
          user?.role === 'ADMIN' ||
            (user?.role === 'AUTHOR' && bookResponse.data.author.id === user.id) ||
            Boolean(
              libraryResponse?.data.some((item) => item.book.id === bookId),
            ),
        );
      })
      .catch((e) => onError(errorMessage(e, 'Book not found.')));
  }, [bookId, user?.id, user?.role, onError]);
  async function purchase() {
    if (!user) {
      navigate('login');
      return;
    }
    if (user.role !== 'READER' && user.role !== 'AUTHOR') {
      onError('Only readers and authors can purchase books.');
      return;
    }
    setBuying(true);
    try {
      const response = await api.post(
        `/books/${bookId}/purchase`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      setOwned(true);
      if (response.data.alreadyOwned)
        onError('This book is already in your library.');
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBuying(false);
    }
  }
  async function submitReview(e: FormEvent) {
    e.preventDefault();
    if (!user || !book) return;
    setReviewing(true);
    try {
      const response = await api.post<Review>(
        `/books/${book.id}/reviews`,
        { rating: reviewRating, comment: reviewComment },
        { headers: { 'x-user-id': user.id } },
      );
      setBook({
        ...book,
        reviews: [
          response.data,
          ...(book.reviews || []).filter(
            (item) => item.user.name !== user.name,
          ),
        ],
      });
      setReviewComment('');
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setReviewing(false);
    }
  }
  if (!book)
    return (
      <main className="page centered">
        <div className="loader" />
        Loading book…
      </main>
    );
  return (
    <main className="page detail-page">
      <button className="back-link" onClick={() => navigate('browse')}>
        ← Back to catalog
      </button>
      <div className="detail-grid">
        <div className="cover detail-cover">
          <BookCover book={book} />
        </div>
        <div className="detail-copy">
          <p className="eyebrow">
            {book.category?.name || 'INDEPENDENT'} · BY{' '}
            {book.author.name.toUpperCase()}
          </p>
          <h1>{book.title}</h1>
          <p>{book.description}</p>
          <div className="detail-buy">
            <strong>{money(book.price)}</strong>
            <button
              className="button dark"
              disabled={buying}
              onClick={() => (owned ? navigate('read', bookId) : purchase())}
            >
              {owned
                ? 'Read online →'
                : buying
                  ? 'Completing purchase…'
                  : 'Purchase →'}
            </button>
          </div>
          <small>Instant access · Read online only</small>
        </div>
      </div>
      <section className="reviews-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">READER NOTES</p>
            <h2>Reviews</h2>
          </div>
          <span>{book.reviews?.length || 0} reviews</span>
        </div>
        {owned && user?.role === 'READER' && (
          <form className="review-form" onSubmit={submitReview}>
            <label>
              Rating
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
              >
                <option value="5">★★★★★</option>
                <option value="4">★★★★☆</option>
                <option value="3">★★★☆☆</option>
                <option value="2">★★☆☆☆</option>
                <option value="1">★☆☆☆☆</option>
              </select>
            </label>
            <label>
              Your review
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={3}
                placeholder="Share a thought about this book"
              />
            </label>
            <button className="button dark small" disabled={reviewing}>
              {reviewing ? 'Saving…' : 'Post review'}
            </button>
          </form>
        )}
        {book.reviews?.length ? (
          <div className="review-list">
            {book.reviews.map((review) => (
              <div className="review" key={review.id}>
                <div>
                  <strong>{review.user.name}</strong>
                  <span className="stars">
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                </div>
                <p>{review.comment || 'No written comment.'}</p>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No reviews yet." />
        )}
      </section>
    </main>
  );
}

function Login({ onLogin }: { onLogin: (user: AuthResponse) => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState('admin@selfpublish.test');
  const [accountEmail, setAccountEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    api
      .get<User[]>('/auth/demo-users')
      .then((r) => {
        setUsers(r.data);
        setSelected(r.data[0]?.email || 'admin@selfpublish.test');
      })
      .catch(() => setUsers([]));
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const registered = Boolean(accountEmail.trim());
      const r = await api.post<AuthResponse>(
        registered ? '/auth/login' : '/auth/demo-login',
        registered
          ? { email: accountEmail.trim(), password }
          : { email: selected },
      );
      onLogin(r.data);
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="eyebrow">WELCOME BACK</p>
        <h1>
          Sign in to your
          <br />
          <em>shelf.</em>
        </h1>
        <p>
          Registered accounts use email and password. For admin demo access,
          leave both fields blank and click Sign in.
        </p>
        {users.length > 0 && (
          <label>
            Demo account
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              {users.map((u) => (
                <option key={u.id} value={u.email}>
                  {u.name} · {u.role}
                </option>
              ))}
            </select>
          </label>
        )}
        <form onSubmit={submit}>
          {users.length > 0 && (
            <div className="or-divider">or sign in with your account</div>
          )}
          <label>
            Email
            <input
              type="email"
              value={accountEmail}
              onChange={(e) => setAccountEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              minLength={4}
              required={Boolean(accountEmail.trim())}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 4 characters"
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="button dark full">Sign in ↗</button>
        </form>
        <button
          className="text-button auth-switch"
          onClick={() => navigate('signup')}
        >
          Need an account? Sign up →
        </button>
      </div>
    </main>
  );
}

function Signup({ onLogin }: { onLogin: (user: AuthResponse) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('READER');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const response = await api.post<AuthResponse>('/auth/signup', {
        name,
        email,
        password,
        role,
      });
      if (response.data.pendingApproval) {
        setMessage(
          'Your administrator application was submitted. Another administrator must approve it before you can sign in.',
        );
        return;
      }
      onLogin(response.data);
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="eyebrow">JOIN THE SHELF</p>
        <h1>
          Make room for
          <br />
          <em>your voice.</em>
        </h1>
        <p>Create a reader, author, or administrator account.</p>
        <form onSubmit={submit}>
          <label>
            Your name
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Email
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <input
              required
              type="password"
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 4 characters"
            />
          </label>
          <label>
            I want to
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              <option value="READER">Read books</option>
              <option value="AUTHOR">Publish books</option>
              <option value="ADMIN">Manage the platform</option>
            </select>
          </label>
          {error && <p className="form-error">{error}</p>}
          {message && <p className="form-success">{message}</p>}
          <button className="button dark full" disabled={Boolean(message)}>
            Create account →
          </button>
        </form>
        <button
          className="text-button auth-switch"
          onClick={() => navigate('login')}
        >
          Already have an account? Sign in →
        </button>
      </div>
    </main>
  );
}

function Library({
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
      .then((r) => setItems(r.data))
      .catch((e) => onError(errorMessage(e)));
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
          onChange={(e) => setSearch(e.target.value)}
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

function Author({
  user,
  categories,
  onError,
}: {
  user: User;
  categories: Category[];
  onError: (message: string) => void;
}) {
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState({ sales: 0, earnings: 0 });
  const [editing, setEditing] = useState<Book | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    Promise.all([
      api.get<Book[]>('/books/mine', { headers: { 'x-user-id': user.id } }),
      api.get<{ sales: number; earnings: number }>('/books/stats', {
        headers: { 'x-user-id': user.id },
      }),
    ])
      .then(([bookResponse, statsResponse]) => {
        setBooks(bookResponse.data);
        setStats(statsResponse.data);
      })
      .catch((e) => onError(errorMessage(e)));
  }, [user.id, onError]);
  async function saveBook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const response = await api.patch<Book>(
        `/books/${editing.id}`,
        {
          title: form.get('title'),
          description: form.get('description'),
          price: Number(form.get('price')),
          categoryId: form.get('categoryId') || '',
        },
        { headers: { 'x-user-id': user.id } },
      );
      setBooks((current) =>
        current.map((book) =>
          book.id === editing.id ? { ...book, ...response.data } : book,
        ),
      );
      setEditing(null);
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }
  async function deleteBook(book: Book) {
    if (!window.confirm(`Delete “${book.title}”?`)) return;
    try {
      await api.delete(`/books/${book.id}`, {
        headers: { 'x-user-id': user.id },
      });
      setBooks((current) => current.filter((item) => item.id !== book.id));
    } catch (err) {
      onError(errorMessage(err));
    }
  }
  return (
    <main className="page">
      <div className="page-intro compact">
        <p className="eyebrow">AUTHOR STUDIO</p>
        <h1>
          Your stories,
          <br />
          <em>in progress.</em>
        </h1>
        <button className="button dark" onClick={() => navigate('upload')}>
          Upload a book +
        </button>
      </div>
      <div className="dashboard-grid">
        <div className="stat-card">
          <span>YOUR BOOKS</span>
          <strong>{books.length}</strong>
        </div>
        <div className="stat-card">
          <span>SALES</span>
          <strong>{stats.sales}</strong>
        </div>
        <div className="stat-card earnings-card">
          <span>EARNED SO FAR</span>
          <strong>{money(stats.earnings)}</strong>
        </div>
      </div>
      <div className="panel">
        <div className="panel-title">
          <h2>All submissions</h2>
          <span>{books.length} total</span>
        </div>
        {books.length ? (
          books.map((book) =>
            editing?.id === book.id ? (
              <form
                className="edit-book-form legacy-edit-form"
                onSubmit={saveBook}
                key={book.id}
              >
                <div className="edit-modal-heading"><div><p className="eyebrow">EDIT SUBMISSION</p><h2>{book.title}</h2></div><div className="edit-cover-preview"><BookCover book={book} /></div></div>
                <div className="edit-modal-heading"><div><p className="eyebrow">EDIT SUBMISSION</p><h2>{book.title}</h2></div><div className="edit-cover-preview"><BookCover book={book} /></div></div>
                <label>
                  Title
                  <input name="title" defaultValue={book.title} required />
                </label>
                <label>
                  Description
                  <textarea
                    name="description"
                    defaultValue={book.description}
                    minLength={10}
                    required
                    rows={4}
                  />
                </label>
                <div className="form-row">
                  <label>
                    Price (Birr)
                    <input
                      name="price"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={book.price}
                      required
                    />
                  </label>
                  <label>
                    Category
                    <select
                      name="categoryId"
                      defaultValue={book.category?.id || ''}
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((category) => (
                        <option value={category.id} key={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="moderation-actions">
                  <button className="button dark small" disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="submission" key={book.id}>
                <div>
                  <h3>{book.title}</h3>
                  <p>
                    {book.category?.name || 'Uncategorized'} ·{' '}
                    {money(book.price)}
                  </p>
                  {book.status === 'REJECTED' && book.rejectionNote && (
                    <p className="rejection-note">
                      Reason: {book.rejectionNote}
                    </p>
                  )}
                </div>
                <span className={`pill ${book.status.toLowerCase()}`}>
                  {statusLabel(book.status)}
                </span>
                <div className="submission-actions">
                  <button
                    className="text-button"
                    onClick={() => setEditing(book)}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button danger"
                    onClick={() => deleteBook(book)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ),
          )
        ) : (
          <Empty text="Upload your first PDF to get started." />
        )}
      </div>
    </main>
  );
}

function Upload({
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
  async function submit(e: FormEvent) {
    e.preventDefault();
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
    } catch (err) {
      onError(errorMessage(err));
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
            onChange={(e) => setTitle(e.target.value)}
            placeholder="The title of your book"
          />
        </label>
        <label>
          Description
          <textarea
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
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
              onChange={(e) => setPrice(e.target.value)}
              placeholder="850.00"
            />
          </label>
          <label>
            Category
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Choose one</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <span>{file ? file.name : 'Choose a PDF · max 40 MB'}</span>
        </label>
        <label className="file-drop">
          Book cover image (optional)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => setCover(e.target.files?.[0] || null)}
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

function Reader({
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
      ? api.get<Book[]>('/admin/books', { headers: { 'x-user-id': user.id } }).then((response) => { const found = response.data.find((item) => item.id === bookId); if (!found) throw new Error('Book not found'); return { data: found }; })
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

  const save = useCallback(async (nextPage: number) => {
    if (isAdminPreview) return;
    try {
      await api.post(
        `/library/${bookId}/progress`,
        { pageNumber: nextPage },
        { headers: { 'x-user-id': user.id } },
      );
    } catch (e) {
      onError(errorMessage(e));
    }
  }, [bookId, isAdminPreview, onError, user.id]);

  const goTo = useCallback((nextPage: number) => {
    const next = Math.min(
      totalPages || Number.MAX_SAFE_INTEGER,
      Math.max(1, Math.floor(nextPage) || 1),
    );
    setPage(next);
    setPageInput(String(next));
    void save(next);
  }, [save, totalPages]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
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

  return (
    <main className="reader-page">
      <div className="reader-toolbar">
        <button
          className="back-link"
          onClick={() =>
            isAdminPreview ? navigate('admin', 'queue') : navigate('library')
          }
        >
          ← Back to {isAdminPreview ? 'admin queue' : 'library'}
        </button>
        <div>
          <p className="eyebrow">
            {isAdminPreview ? 'ADMIN PREVIEW' : 'NOW READING'}
          </p>
          <h1>{bookTitle}</h1>
        </div>
        <form className="reader-controls" onSubmit={submitPage}>
          <button
            type="button"
            className="button ghost small"
            disabled={page <= 1}
            onClick={() => goTo(page - 1)}
          >
            ←
          </button>
          <label>
            Page{' '}
            <input
              type="number"
              min="1"
              max={totalPages || undefined}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              aria-label="Go to page"
            />
          </label>
          <span>{totalPages ? `of ${totalPages}` : ''}</span>
          <button
            type="button"
            className="button ghost small"
            disabled={Boolean(totalPages) && page >= totalPages}
            onClick={() => goTo(page + 1)}
          >
            →
          </button>
          <button type="submit" className="button dark small">
            Go
          </button>
          <button
            type="button"
            className="button ghost small"
            disabled={zoom <= 0.8}
            onClick={() => setZoom((value) => Math.max(0.8, value - 0.15))}
          >
            −
          </button>
          <span className="zoom-value">{Math.round((zoom / 1.35) * 100)}%</span>
          <button
            type="button"
            className="button ghost small"
            disabled={zoom >= 2.4}
            onClick={() => setZoom((value) => Math.min(2.4, value + 0.15))}
          >
            +
          </button>
        </form>
      </div>
      {url ? (
        <div className="pdf-reader">
          <PdfReaderCanvas
            key={zoom}
            url={url}
            page={page}
            scale={zoom}
            onTotalPages={setTotalPages}
            onError={onError}
          />
        </div>
      ) : (
        <div className="reader-loading">
          <div className="loader" />
          Opening your book…
        </div>
      )}
    </main>
  );
}

function Admin({
  user,
  section,
  onError,
}: {
  user: User;
  section: 'queue' | 'users' | 'orders';
  onError: (message: string) => void;
}) {
  const [stats, setStats] = useState<Record<string, number>>({});
  const [books, setBooks] = useState<Book[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [applications, setApplications] = useState<User[]>([]);
  const load = useCallback(() => {
    const headers = { headers: { 'x-user-id': user.id } };
    return Promise.all([
      api.get<Record<string, number>>('/admin/stats', headers),
      api.get<Book[]>('/admin/books', headers),
      api.get<User[]>('/admin/users', headers),
      api.get<AdminOrder[]>('/admin/orders', headers),
      api.get<User[]>('/admin/admin-applications', headers),
    ])
      .then(([s, b, u, o, a]) => {
        setStats(s.data);
        setBooks(b.data);
        setUsers(u.data);
        setOrders(o.data);
        setApplications(a.data);
      })
      .catch((e) => onError(errorMessage(e)));
  }, [user.id, onError]);
  useEffect(() => {
    void load();
  }, [load]);
  async function moderate(id: string, action: 'approve' | 'reject') {
    try {
      await api.patch(
        `/admin/books/${id}/${action}`,
        action === 'reject' ? { reason: 'Please review your submission.' } : {},
        { headers: { 'x-user-id': user.id } },
      );
      void load();
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  async function decideAdmin(id: string, action: 'approve' | 'reject') {
    try {
      await api.patch(
        `/admin/admin-applications/${id}/${action}`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      void load();
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  return (
    <main className="page admin-layout" data-section={section}>
      <aside className="admin-sidebar">
        <p className="eyebrow">PLATFORM ADMIN</p>
        <h2>Control room</h2>
        <button
          className={section === 'queue' ? 'active' : ''}
          onClick={() => navigate('admin', 'queue')}
        >
          Moderation queue
        </button>
        <button
          className={section === 'users' ? 'active' : ''}
          onClick={() => navigate('admin', 'users')}
        >
          Users
        </button>
        <button
          className={section === 'orders' ? 'active' : ''}
          onClick={() => navigate('admin', 'orders')}
        >
          Orders
        </button>
      </aside>
      <div className="admin-content">
        <div className="page-intro compact">
          <p className="eyebrow">PLATFORM ADMIN</p>
          <h1>
            Keep the shelf
            <br />
            <em>thoughtful.</em>
          </h1>
        </div>
        <div className="dashboard-grid admin-stats">
          {[
            ['USERS', stats.users],
            ['BOOKS', stats.books],
            ['PENDING', stats.pendingBooks],
            ['ORDERS', stats.orders],
            ['REVENUE', money(stats.revenue || 0)],
          ].map(([label, value]) => (
            <div className="stat-card" key={String(label)}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        {applications.length > 0 && (
          <div className="panel admin-applications">
            <div className="panel-title">
              <h2>Admin applications</h2>
              <span>{applications.length} awaiting review</span>
            </div>
            {applications.map((application) => (
              <div className="submission" key={application.id}>
                <div>
                  <h3>{application.name}</h3>
                  <p>{application.email}</p>
                </div>
                <div className="moderation-actions">
                  <button
                    className="text-button"
                    onClick={() => decideAdmin(application.id, 'approve')}
                  >
                    Approve
                  </button>
                  <button
                    className="text-button danger"
                    onClick={() => decideAdmin(application.id, 'reject')}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="panel admin-queue-panel">
          <div className="panel-title">
            <h2>Moderation queue</h2>
            <span>
              {books.filter((b) => b.status === 'PENDING').length} pending
            </span>
          </div>
          {books.map((book) => (
            <div className="submission" key={book.id}>
              <div>
                <h3>{book.title}</h3>
                <p>
                  {book.author.name} · {book.category?.name || 'Uncategorized'}
                </p>
              </div>
              <div className="moderation-actions">
                <button
                  className="text-button"
                  onClick={() => navigate('read', book.id)}
                >
                  Read
                </button>
                <span className={`pill ${book.status.toLowerCase()}`}>
                  {statusLabel(book.status)}
                </span>
                {book.status === 'PENDING' && (
                  <>
                    <button
                      className="text-button"
                      onClick={() => moderate(book.id, 'approve')}
                    >
                      Approve
                    </button>
                    <button
                      className="text-button danger"
                      onClick={() => moderate(book.id, 'reject')}
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="admin-columns">
          <div className="panel">
            <div className="panel-title">
              <h2>Users</h2>
              <span>{users.length}</span>
            </div>
            {users.map((item) => (
              <div className="compact-row" key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>{item.email}</small>
                </div>
                <span className="pill">{item.role}</span>
              </div>
            ))}
          </div>
          <div className="panel">
            <div className="panel-title">
              <h2>Orders</h2>
              <span>{orders.length}</span>
            </div>
            {orders.map((order) => (
              <div className="compact-row" key={order.id}>
                <div>
                  <strong>{order.reader.name}</strong>
                  <small>
                    {order.items.map((item) => item.book.title).join(', ')}
                  </small>
                </div>
                <span>{money(order.total)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

export default App;

function AuthorWithCover({
  user,
  categories,
  onError,
}: {
  user: User;
  categories: Category[];
  onError: (message: string) => void;
}) {
  const [books, setBooks] = useState<Book[]>([]);
  const [stats, setStats] = useState({ sales: 0, earnings: 0 });
  const [editing, setEditing] = useState<Book | null>(null);
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () =>
      Promise.all([
        api.get<Book[]>('/books/mine', { headers: { 'x-user-id': user.id } }),
        api.get<{ sales: number; earnings: number }>('/books/stats', {
          headers: { 'x-user-id': user.id },
        }),
      ])
        .then(([bookResponse, statsResponse]) => {
          setBooks(bookResponse.data);
          setStats(statsResponse.data);
        })
        .catch((e) => onError(errorMessage(e))),
    [user.id, onError],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!editing) return;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setEditing(null); };
    const closeOnOutsideClick = (event: globalThis.MouseEvent) => { const target = event.target as HTMLElement; if (!target.closest('.edit-book-form')) setEditing(null); };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => { document.removeEventListener('keydown', closeOnEscape); document.removeEventListener('mousedown', closeOnOutsideClick); };
  }, [editing]);
  async function saveBook(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = new FormData(e.currentTarget);
    setSaving(true);
    try {
      const response = await api.patch<Book>(
        `/books/${editing.id}`,
        {
          title: form.get('title'),
          description: form.get('description'),
          price: Number(form.get('price')),
          categoryId: form.get('categoryId') || '',
        },
        { headers: { 'x-user-id': user.id } },
      );
      setBooks((current) =>
        current.map((book) =>
          book.id === editing.id ? { ...book, ...response.data } : book,
        ),
      );
      setEditing(null);
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function uploadCover(bookId: string, file: File) {
    const data = new FormData();
    data.append('cover', file);
    setSaving(true);
    try {
      await api.patch(`/books/${bookId}/cover`, data, {
        headers: { 'x-user-id': user.id },
      });
      void load();
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function deleteBook(book: Book) {
    if (!window.confirm(`Delete “${book.title}”?`)) return;
    try {
      await api.delete(`/books/${book.id}`, {
        headers: { 'x-user-id': user.id },
      });
      setBooks((current) => current.filter((item) => item.id !== book.id));
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  return (
    <main className="page">
      <div className="page-intro compact">
        <p className="eyebrow">AUTHOR STUDIO</p>
        <h1>
          Your stories,
          <br />
          <em>in progress.</em>
        </h1>
        <button className="button dark" onClick={() => navigate('upload')}>
          Upload a book +
        </button>
      </div>
      <div className="dashboard-grid">
        <div className="stat-card">
          <span>YOUR BOOKS</span>
          <strong>{books.length}</strong>
        </div>
        <div className="stat-card">
          <span>SALES</span>
          <strong>{stats.sales}</strong>
        </div>
        <div className="stat-card">
          <span>EARNED SO FAR</span>
          <strong>{money(stats.earnings)}</strong>
        </div>
      </div>
      <div className="panel">
        <div className="panel-title">
          <h2>All submissions</h2>
          <span>{books.length} total</span>
        </div>
        {books.length ? (
          books.map((book) =>
            editing?.id === book.id ? (
              <>
              <div className="modal-click-catcher" onMouseDown={() => setEditing(null)} />
              <form
                className="edit-book-form author-edit-modal"
                onSubmit={saveBook}
                onKeyDown={(event) => { if (event.key === 'Escape') setEditing(null); }}
                onMouseDown={(event) => event.stopPropagation()}
                key={book.id}
              >
                <label>
                  Title
                  <input name="title" defaultValue={book.title} required />
                </label>
                <label>
                  Description
                  <textarea
                    name="description"
                    defaultValue={book.description}
                    minLength={10}
                    required
                    rows={4}
                  />
                </label>
                <div className="form-row">
                  <label>
                    Price (Birr)
                    <input
                      name="price"
                      type="number"
                      min="0"
                      step="0.01"
                      defaultValue={book.price}
                      required
                    />
                  </label>
                  <label>
                    Category
                    <select
                      name="categoryId"
                      defaultValue={book.category?.id || ''}
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((category) => (
                        <option value={category.id} key={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="edit-modal-heading"><div><p className="eyebrow">EDIT SUBMISSION</p><h2>{book.title}</h2></div><div className="edit-cover-preview"><BookCover book={book} /></div></div>
                <label className="file-drop">
                  Book cover image (optional)
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={saving}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadCover(book.id, file);
                    }}
                  />
                  <span>Choose a replacement cover</span>
                </label>
                <div className="moderation-actions">
                  <button className="button dark small" disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setEditing(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
              </>
            ) : (
              <div className="submission author-submission" key={book.id}>
                <div>
                  <h3>{book.title}</h3>
                  <p>
                    {book.category?.name || 'Uncategorized'} ·{' '}
                    {money(book.price)}
                  </p>
                  {book.status === 'REJECTED' && book.rejectionNote && (
                    <p className="rejection-note">
                      Reason: {book.rejectionNote}
                    </p>
                  )}
                </div>
                <span className={`pill ${book.status.toLowerCase()}`}>
                  {statusLabel(book.status)}
                </span>
                <div className="submission-actions">
                  <button
                    className="text-button"
                    onClick={() => setEditing(book)}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button danger"
                    onClick={() => void deleteBook(book)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ),
          )
        ) : (
          <Empty text="Upload your first PDF to get started." />
        )}
      </div>
    </main>
  );
}

void Author;

function AdminSection({ user, section, onError }: { user: User; section: 'queue' | 'users' | 'orders'; onError: (message: string) => void }) {
  const [pending, setPending] = useState(false);
  useEffect(() => { api.get<Record<string, number>>('/admin/stats', { headers: { 'x-user-id': user.id } }).then((response) => setPending((response.data.pendingBooks || 0) > 0)).catch(() => setPending(false)); }, [user.id]);
  return <div className="admin-section-shell"><aside className="admin-section-nav"><p className="eyebrow">PLATFORM ADMIN</p><h2>Control room</h2><button className="overview-nav-button" onClick={() => navigate('admin')}>Overview</button><button className={`overview-nav-button${section === 'queue' ? ' active' : ''}`} onClick={() => navigate('admin', 'queue')}>Moderation queue{pending && <span className="admin-alert-badge">!</span>}</button><button className={section === 'users' ? 'active' : ''} onClick={() => navigate('admin', 'users')}>Users</button><button className={section === 'orders' ? 'active' : ''} onClick={() => navigate('admin', 'orders')}>Orders</button></aside><Admin user={user} section={section} onError={onError} /></div>;
}

function AdminDashboard({
  user,
  onError,
}: {
  user: User;
  onError: (message: string) => void;
}) {
  const [stats, setStats] = useState<Record<string, number>>({});
  useEffect(() => {
    api
      .get<Record<string, number>>('/admin/stats', {
        headers: { 'x-user-id': user.id },
      })
      .then((response) => setStats(response.data))
      .catch((e) => onError(errorMessage(e)));
  }, [user.id, onError]);
  return (
    <main className="page admin-layout" data-section="overview">
      <aside className="admin-sidebar">
        <p className="eyebrow">PLATFORM ADMIN</p>
        <h2>Control room</h2>
        <button className="active overview-nav-button" onClick={() => navigate('admin')}>
          Overview
        </button>
        <button className="overview-nav-button" onClick={() => navigate('admin', 'queue')}>
          Moderation queue{(stats.pendingBooks || 0) > 0 && <span className="admin-alert-badge">!</span>}
        </button>
        <button onClick={() => navigate('admin', 'users')}>Users</button>
        <button onClick={() => navigate('admin', 'orders')}>Orders</button>
      </aside>
      <div className="admin-content">
        <div className="page-intro compact">
          <p className="eyebrow">PLATFORM ADMIN</p>
          <h1>Overview.</h1>
          <p>Monitor the marketplace at a glance.</p>
        </div>
        <div className="dashboard-grid admin-stats dashboard-overview">
          {[
            ['USERS', stats.users],
            ['BOOKS', stats.books],
            ['PENDING BOOKS', stats.pendingBooks],
            ['ORDERS', stats.orders],
            ['REVENUE', money(stats.revenue || 0)],
          ].map(([label, value]) => (
            <div className="stat-card" key={String(label)}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
