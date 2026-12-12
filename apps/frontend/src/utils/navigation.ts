import type { View } from '../types';

export function navigate(view: View, id?: string) {
  window.location.hash = id ? `#/${view}/${id}` : `#/${view}`;
}

export function currentRoute(): { view: View; id?: string } {
  const [path] = window.location.hash.replace('#/', '').split('?');
  const [view, id] = path.split('/');
  return { view: (view || 'home') as View, id };
}
