import type { View } from '../types';

const adminSections = new Set([
  'queue',
  'users',
  'orders',
  'messages',
  'categories',
  'reports',
  'payouts',
]);

export function routePath(view: View, id?: string): string {
  switch (view) {
    case 'home':
      return '/';
    case 'authors':
      return '/authors';
    case 'authorProfile':
      return id ? `/authors/${encodeURIComponent(id)}` : '/authors';
    case 'browse':
    case 'login':
    case 'signup':
    case 'library':
    case 'author':
    case 'upload':
    case 'contact':
    case 'settings':
    case 'blocked':
      return `/${view}`;
    case 'detail':
      return id ? `/books/${encodeURIComponent(id)}` : '/books';
    case 'read':
      return id ? `/read/${encodeURIComponent(id)}` : '/read';
    case 'admin':
      return id && adminSections.has(id) ? `/admin/${id}` : '/admin';
    case 'tos':
      return '/terms';
    case 'privacy':
      return '/privacy';
    case 'notFound':
      return '/404';
  }
}

export function navigate(view: View, id?: string) {
  window.history.pushState(null, '', routePath(view, id));
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}

export function currentRoute(): { view: View; id?: string } {
  const segments = window.location.pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return '';
      }
    });
  const [first, second, ...rest] = segments;
  if (!first) return { view: 'home' };
  if (rest.length) return { view: 'notFound' };

  switch (first) {
    case 'browse':
    case 'login':
    case 'signup':
    case 'library':
    case 'author':
    case 'upload':
    case 'contact':
    case 'settings':
    case 'blocked':
      return second ? { view: 'notFound' } : { view: first };
    case 'authors':
      return second
        ? { view: 'authorProfile', id: second }
        : { view: 'authors' };
    case 'books':
      return second ? { view: 'detail', id: second } : { view: 'notFound' };
    case 'read':
      return second ? { view: 'read', id: second } : { view: 'notFound' };
    case 'admin':
      if (!second) return { view: 'admin' };
      return adminSections.has(second)
        ? { view: 'admin', id: second }
        : { view: 'notFound' };
    case 'terms':
      return second ? { view: 'notFound' } : { view: 'tos' };
    case 'privacy':
      return second ? { view: 'notFound' } : { view: 'privacy' };
    default:
      return { view: 'notFound' };
  }
}
