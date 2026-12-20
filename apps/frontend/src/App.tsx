import { useCallback, useEffect, useState } from 'react';
import { api, blockedReasonFromError, errorMessage } from './services/api';
import { InfoPage } from './components/Content';
import { Footer } from './components/Footer';
import { useToast } from './components/Toast';
import {
  GoogleTranslateMount,
  LanguageSelect,
} from './components/LanguageSelect';
import { ThemeToggle } from './components/ThemeToggle';
import { Library } from './pages/Library';
import { Upload as UploadPage } from './pages/Upload';
import { Login, Signup } from './pages/Auth';
import { Reader } from './pages/Reader';
import { AdminDashboard, AdminSection } from './pages/AdminShell';
import { AuthorStudio } from './pages/AuthorStudio';
import { AuthorProfilePage, AuthorsList } from './pages/Authors';
import { Contact } from './pages/Contact';
import { AccountSettings } from './pages/AccountSettings';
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
  const { showToast } = useToast();
  const [user, setUser] = useState<User | null>(initialUser);
  const [route, setRoute] = useState(currentRoute());
  const [books, setBooks] = useState<Book[]>([]);
  const [popularBooks, setPopularBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const setError = useCallback(
    (message: string) => {
      if (message) showToast(message, 'error');
    },
    [showToast],
  );
  const [ownedBookIds, setOwnedBookIds] = useState<string[]>([]);
  const [adminNeedsAttention, setAdminNeedsAttention] = useState(false);
  const [authorHasAlerts, setAuthorHasAlerts] = useState(false);
  const [blockedReason, setBlockedReason] = useState('');
  const [topbarHidden, setTopbarHidden] = useState(false);

  useEffect(() => {
    const onPopState = () => {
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
      authors: {
        title: 'Authors | SelfPublish',
        description:
          'Browse independent author profiles and discover their published books.',
      },
      authorProfile: {
        title: 'Author profile | SelfPublish',
        description: 'Explore this author’s biography and published books.',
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
      settings: {
        title: 'Account settings | SelfPublish',
        description: 'Manage your SelfPublish account and favorites.',
      },
      tos: {
        title: 'Terms of service | SelfPublish',
        description: 'Read the SelfPublish terms of service.',
      },
      privacy: {
        title: 'Privacy policy | SelfPublish',
        description: 'Learn how SelfPublish collects, uses, and protects your data.',
      },
      blocked: {
        title: 'Account blocked | SelfPublish',
        description: 'This account has been blocked by an administrator.',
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
      .get<LibraryItem[]>('/library')
      .then((response) =>
        setOwnedBookIds(response.data.map((item) => item.book.id)),
      )
      .catch(() => setOwnedBookIds([]));
  }, [user]);
  useEffect(() => {
    if (!loading) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);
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
        (stats.pendingBooks || 0) +
          (stats.pendingAdmins || 0) +
          (stats.unreadMessages || 0) +
          (stats.openReports || 0) +
          (stats.pendingPayouts || 0) >
          0,
      );
    },
    [],
  );
  const handleAuthorRejectionsSeen = useCallback(() => {
    setAuthorHasAlerts(false);
  }, []);
  const handleBlocked = useCallback((reason: string) => {
    setBlockedReason(reason);
    setUser(null);
    setAdminNeedsAttention(false);
    setAuthorHasAlerts(false);
    localStorage.removeItem('selfpublish-user');
    localStorage.removeItem('selfpublish-token');
    navigate('blocked');
  }, []);
  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    api
      .get<Record<string, number>>('/admin/stats')
      .then((response) => handleAdminStatsChange(response.data))
      .catch(() => setAdminNeedsAttention(false));
  }, [user, handleAdminStatsChange]);
  useEffect(() => {
    if (user?.role !== 'AUTHOR') return;
    api
      .get<{ unseenRejections?: number }>('/books/stats')
      .then((response) =>
        setAuthorHasAlerts((response.data.unseenRejections || 0) > 0),
      )
      .catch(() => setAuthorHasAlerts(false));
  }, [user]);
  useEffect(() => {
    const sessionRequest = localStorage.getItem('selfpublish-token')
      ? api.get<User>('/auth/me').catch((err) => {
          const reason = blockedReasonFromError(err);
          if (reason) return { blocked: true as const, reason };
          return null;
        })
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
          if (
            sessionResponse &&
            'blocked' in sessionResponse &&
            sessionResponse.blocked
          ) {
            handleBlocked(sessionResponse.reason);
          } else if (sessionResponse && 'data' in sessionResponse) {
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
  }, [handleBlocked, setError]);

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
    setAuthorHasAlerts(false);
    localStorage.removeItem('selfpublish-user');
    localStorage.removeItem('selfpublish-token');
    navigate('home');
  }
  const refreshCategories = useCallback(() => {
    api
      .get<Category[]>('/categories')
      .then((response) => setCategories(response.data))
      .catch(() => undefined);
    api
      .get<Book[]>('/books')
      .then((response) => setBooks(response.data))
      .catch(() => undefined);
  }, []);
  const visibleBooks = books.slice(0, 3);
  const featuredBooks = books.filter((book) => book.featured);
  const isWakingUp = loading && elapsedSeconds >= 2;
  const remainingSeconds = Math.max(0, 60 - elapsedSeconds);
  const formattedCountdown = `${Math.floor(remainingSeconds / 60)}:${String(
    remainingSeconds % 60,
  ).padStart(2, '0')}`;
  const wakeupProgress = Math.min(100, Math.round((elapsedSeconds / 60) * 100));

  return (
    <div className={`app-shell${route.view === 'read' ? ' reader-shell' : ''}`}>
      <header className={`topbar${topbarHidden ? ' topbar-hidden' : ''}`}>
        <button
          className="brand notranslate"
          translate="no"
          aria-label="SelfPublish home"
          onClick={() => navigate('home')}
        >
          <span className="brand-mark">
            <img src="/favicon.svg" alt="" />
          </span>
          <span className="brand-name">SelfPublish</span>
        </button>
        <nav className="nav-links">
          <button
            className={route.view === 'browse' ? 'active' : ''}
            onClick={() => navigate('browse')}
          >
            Browse
          </button>
          <button
            className={
              route.view === 'authors' || route.view === 'authorProfile'
                ? 'active'
                : ''
            }
            onClick={() => navigate('authors')}
          >
            Authors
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
              className={`overview-top-nav${route.view === 'author' ? ' active' : ''}`}
              onClick={() => navigate('author')}
            >
              Author studio
              {authorHasAlerts && <span className="admin-alert-badge">!</span>}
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
          <ThemeToggle />
          <LanguageSelect />
          {user ? (
            <>
              <button
                type="button"
                className="account-profile-button"
                onClick={() => navigate('settings')}
                title="Account settings & favorites"
              >
                <span className="user-name notranslate" translate="no">
                  {user.name}
                </span>
                <span
                  className="profile-avatar"
                  aria-label={`${user.name} profile`}
                >
                  <svg viewBox="0 0 32 32" aria-hidden="true">
                    <circle cx="16" cy="10" r="5" />
                    <path d="M6 28c1.4-6.1 4.8-9 10-9s8.6 2.9 10 9" />
                  </svg>
                </span>
              </button>
              <button
                className="button ghost small topbar-signout"
                onClick={logout}
              >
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
      {isWakingUp && route.view !== 'home' && (
        <div className="wakeup-banner" role="status" aria-live="polite">
          <div className="loader" />
          <span>
            Waking up the server…{' '}
            {remainingSeconds > 0
              ? `~${formattedCountdown} left`
              : 'almost there!'}
          </span>
        </div>
      )}
      {loading && route.view === 'home' ? (
        <main className="page centered">
          {isWakingUp ? (
            <div className="wakeup-card" role="status" aria-live="polite">
              <div className="loader" />
              <p className="eyebrow">STARTING UP</p>
              <h2>Waking up the server…</h2>
              <p className="wakeup-copy">
                Our backend sleeps when idle and can take up to a minute to
                start back up. Thanks for waiting!
              </p>
              <div className="wakeup-countdown">
                {remainingSeconds > 0 ? formattedCountdown : 'Almost there…'}
              </div>
              <div className="wakeup-progress-track">
                <div
                  className="wakeup-progress-fill"
                  style={{ width: `${wakeupProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="loader" />
              Loading the shelf…
            </>
          )}
        </main>
      ) : route.view === 'login' ? (
        <Login onLogin={login} onBlocked={handleBlocked} />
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
      ) : route.view === 'authors' ? (
        <AuthorsList onError={setError} />
      ) : route.view === 'authorProfile' && route.id ? (
        <AuthorProfilePage
          authorId={route.id}
          user={user}
          ownedBookIds={ownedBookIds}
          onError={setError}
        />
      ) : route.view === 'detail' && route.id ? (
        <BookDetail bookId={route.id} user={user} onError={setError} />
      ) : route.view === 'library' && user ? (
        <Library user={user} onError={setError} />
      ) : route.view === 'author' && user ? (
        <AuthorStudio
          user={user}
          categories={categories}
          onError={setError}
          onRejectionsSeen={handleAuthorRejectionsSeen}
        />
      ) : route.view === 'upload' && user ? (
        <UploadPage categories={categories} onError={setError} />
      ) : route.view === 'admin' && user ? (
        route.id === 'queue' ||
        route.id === 'users' ||
        route.id === 'orders' ||
        route.id === 'messages' ||
        route.id === 'categories' ||
        route.id === 'reports' ||
        route.id === 'payouts' ? (
          <AdminSection
            user={user}
            section={route.id}
            onError={setError}
            onStatsChange={handleAdminStatsChange}
            onCategoriesChange={refreshCategories}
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
        <Contact user={user} onError={setError} />
      ) : route.view === 'settings' && user ? (
        <AccountSettings
          user={user}
          ownedBookIds={ownedBookIds}
          onUserChange={(nextUser) => {
            setUser(nextUser);
            localStorage.setItem('selfpublish-user', JSON.stringify(nextUser));
          }}
          onLogout={logout}
          onError={setError}
        />
      ) : route.view === 'privacy' ? (
        <InfoPage title="Privacy policy" eyebrow="YOUR PRIVACY">
          <p>
            SelfPublish collects only the information needed to run your
            account, deliver books you purchase, process author payouts, and
            provide customer support.
          </p>
          <p>
            <strong>What we store:</strong> your name, email address, securely
            hashed password, reading progress, bookmarks, reviews, wishlist, and
            private support messages sent to administrators.
          </p>
          <p>
            <strong>How it is used:</strong> we never sell your personal data.
            Private messages are visible only to you and platform
            administrators. Session tokens are used solely to keep you signed in
            securely.
          </p>
          <p>
            Questions or data requests? Contact us via the{' '}
            <button
              type="button"
              className="author-inline-link"
              onClick={() => navigate('contact')}
            >
              Contact us
            </button>{' '}
            page or email{' '}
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
      ) : route.view === 'blocked' ? (
        <InfoPage title="Account blocked" eyebrow="ACCESS RESTRICTED">
          <div className="blocked-reason-card">
            <strong>Reason</strong>
            <p>
              {blockedReason ||
                'Your account has been blocked by an administrator.'}
            </p>
          </div>
          <p>
            If you believe this was a mistake, please reach out to us at{' '}
            <a href="mailto:hello@selfpublish.test">hello@selfpublish.test</a>.
          </p>
          <button className="button dark" onClick={() => navigate('home')}>
            Return home
          </button>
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
          featuredBooks={featuredBooks}
          newBooks={visibleBooks}
          popularBooks={popularBooks}
          user={user}
          ownedBookIds={ownedBookIds}
          onError={setError}
          onBrowse={() => navigate('browse')}
        />
      )}
      <GoogleTranslateMount />
      <Footer user={user} />
    </div>
  );
}

export default App;
