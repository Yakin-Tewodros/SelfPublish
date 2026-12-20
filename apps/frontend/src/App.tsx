import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from './services/api';
import { InfoPage } from './components/Content';
import { Footer } from './components/Footer';
import { Library } from './pages/Library';
import { Upload as UploadPage } from './pages/Upload';
import { Login, Signup } from './pages/Auth';
import { Reader } from './pages/Reader';
import { AdminDashboard, AdminSection } from './pages/AdminShell';
import { AuthorStudio } from './pages/AuthorStudio';
import { Browse, Home } from './pages/Catalog';
import { BookDetail } from './pages/BookDetail';
import type { AuthResponse, Book, Category, LibraryItem, User } from './types';
import { currentRoute, navigate, routePath } from './utils/navigation';
import { setPageMetadata } from './utils/seo';
import './App.css';

function loadSavedUser(): User | null {
  const savedUser = localStorage.getItem('selfpublish-user');
  if (!savedUser) return null;
  try {
    return JSON.parse(savedUser) as User;
  } catch {
    localStorage.removeItem('selfpublish-user');
    localStorage.removeItem('selfpublish-token');
    return null;
  }
}

const initialUser = loadSavedUser();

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
    const onPopState = () => {
      setError('');
      setRoute(currentRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => {
    const routeView = route.view;
    const routeId = route.id;
    const metadata: Record<
      typeof routeView,
      { title: string; description: string }
    > = {
      home: {
        title: 'SelfPublish — Independent books, read online',
        description:
          'Discover books from independent authors and read them online with SelfPublish.',
      },
      browse: {
        title: 'Browse books | SelfPublish',
        description:
          'Browse and discover books from independent authors on SelfPublish.',
      },
      detail: {
        title: 'Book details | SelfPublish',
        description:
          'Discover this independently published book and read it online.',
      },
      login: {
        title: 'Sign in | SelfPublish',
        description: 'Sign in to your SelfPublish account.',
      },
      signup: {
        title: 'Create an account | SelfPublish',
        description: 'Join SelfPublish as a reader or independent author.',
      },
      library: {
        title: 'My library | SelfPublish',
        description: 'Read your purchased books online in your library.',
      },
      author: {
        title: 'Author studio | SelfPublish',
        description: 'Manage your books and publishing submissions.',
      },
      upload: {
        title: 'Submit a book | SelfPublish',
        description: 'Submit a PDF book for review on SelfPublish.',
      },
      admin: {
        title: 'Administration | SelfPublish',
        description: 'Manage the SelfPublish marketplace.',
      },
      read: {
        title: 'Online reader | SelfPublish',
        description: 'Read a book online on SelfPublish.',
      },
      contact: {
        title: 'Contact | SelfPublish',
        description: 'Contact the SelfPublish team.',
      },
      tos: {
        title: 'Terms of service | SelfPublish',
        description: 'Read the SelfPublish terms of service.',
      },
      notFound: {
        title: 'Page not found | SelfPublish',
        description: 'The requested SelfPublish page could not be found.',
      },
    };
    const page = metadata[routeView];
    setPageMetadata(page.title, page.description);
    let canonical = document.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.append(canonical);
    }
    canonical.href = new URL(
      routePath(routeView, routeId),
      window.location.origin,
    ).toString();
  }, [route.view, route.id]);
  useEffect(() => {
    if (!user || (user.role !== 'READER' && user.role !== 'AUTHOR')) return;
    api
      .get<LibraryItem[]>('/library', { headers: { 'x-user-id': user.id } })
      .then((response) =>
        setOwnedBookIds(response.data.map((item) => item.book.id)),
      )
      .catch(() => setOwnedBookIds([]));
  }, [user]);
  useEffect(() => {
    let previousY = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      setTopbarHidden(currentY > 72 && currentY > previousY);
      previousY = currentY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const handleAdminStatsChange = useCallback(
    (stats: Record<string, number>) => {
      setAdminNeedsAttention(
        (stats.pendingBooks || 0) + (stats.pendingAdmins || 0) > 0,
      );
    },
    [],
  );
  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    api
      .get<Record<string, number>>('/admin/stats', {
        headers: { 'x-user-id': user.id },
      })
      .then((response) => handleAdminStatsChange(response.data))
      .catch(() => setAdminNeedsAttention(false));
  }, [user, handleAdminStatsChange]);
  useEffect(() => {
    const sessionRequest = localStorage.getItem('selfpublish-token')
      ? api.get<User>('/auth/me').catch(() => null)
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
          if (sessionResponse) {
            setUser(sessionResponse.data);
            localStorage.setItem(
              'selfpublish-user',
              JSON.stringify(sessionResponse.data),
            );
          } else {
            setUser(null);
            localStorage.removeItem('selfpublish-user');
            localStorage.removeItem('selfpublish-token');
          }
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
    setAdminNeedsAttention(false);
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
          <button
            className={route.view === 'browse' ? 'active' : ''}
            onClick={() => navigate('browse')}
          >
            Browse
          </button>
          {(user?.role === 'READER' || user?.role === 'AUTHOR') && (
            <button
              className={route.view === 'library' ? 'active' : ''}
              onClick={() => navigate('library')}
            >
              My library
            </button>
          )}
          {user?.role === 'AUTHOR' && (
            <button
              className={route.view === 'author' ? 'active' : ''}
              onClick={() => navigate('author')}
            >
              Author studio
            </button>
          )}
          {user?.role === 'ADMIN' && (
            <button
              className={`overview-top-nav${route.view === 'admin' && !route.id ? ' active' : ''}`}
              onClick={() => navigate('admin')}
            >
              Admin overview
              {adminNeedsAttention && (
                <span className="admin-alert-badge">!</span>
              )}
            </button>
          )}
        </nav>
        <div className="account-area">
          {user ? (
            <>
              <span className="user-name">{user.name}</span>
              <span
                className="profile-avatar"
                aria-label={`${user.name} profile`}
              >
                <svg viewBox="0 0 32 32" aria-hidden="true">
                  <circle cx="16" cy="10" r="5" />
                  <path d="M6 28c1.4-6.1 4.8-9 10-9s8.6 2.9 10 9" />
                </svg>
              </span>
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
        <Browse
          books={books}
          categories={categories}
          user={user}
          ownedBookIds={ownedBookIds}
          onError={setError}
        />
      ) : route.view === 'detail' && route.id ? (
        <BookDetail bookId={route.id} user={user} onError={setError} />
      ) : route.view === 'library' && user ? (
        <Library user={user} onError={setError} />
      ) : route.view === 'author' && user ? (
        <AuthorStudio user={user} categories={categories} onError={setError} />
      ) : route.view === 'upload' && user ? (
        <UploadPage user={user} categories={categories} onError={setError} />
      ) : route.view === 'admin' && user ? (
        route.id === 'queue' ||
        route.id === 'users' ||
        route.id === 'orders' ? (
          <AdminSection
            user={user}
            section={route.id}
            onError={setError}
            onStatsChange={handleAdminStatsChange}
          />
        ) : (
          <AdminDashboard
            user={user}
            onError={setError}
            onStatsChange={handleAdminStatsChange}
          />
        )
      ) : route.view === 'read' && user && route.id ? (
        <Reader user={user} bookId={route.id} onError={setError} />
      ) : route.view === 'contact' ? (
        <InfoPage title="Contact us" eyebrow="GET IN TOUCH">
          <p>
            Questions about a book, account, or purchase? Email us at{' '}
            <a href="mailto:hello@selfpublish.test">hello@selfpublish.test</a>.
          </p>
        </InfoPage>
      ) : route.view === 'tos' ? (
        <InfoPage title="Terms of service" eyebrow="THE AGREEMENT">
          <p>
            SelfPublish provides an online marketplace for independent authors
            and readers. By using the service, you agree to use it lawfully,
            respect authors’ rights, and keep your account details secure.
          </p>
          <p>
            Authors retain ownership of their work. Readers receive access to
            purchased books for online reading through their account.
          </p>
        </InfoPage>
      ) : route.view === 'notFound' ? (
        <InfoPage title="Page not found" eyebrow="404">
          <p>We couldn’t find the page you were looking for.</p>
          <button className="button dark" onClick={() => navigate('home')}>
            Return home
          </button>
        </InfoPage>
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
      <Footer user={user} />
    </div>
  );
}

export default App;
