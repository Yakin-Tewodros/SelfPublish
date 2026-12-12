import { useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import type { User } from '../types';
import { navigate } from '../utils/navigation';
import { money } from '../utils/format';
import { Admin } from './Admin';

export function AdminSection({
  user,
  section,
  onError,
}: {
  user: User;
  section: 'queue' | 'users' | 'orders';
  onError: (message: string) => void;
}) {
  const [pending, setPending] = useState(false);
  useEffect(() => {
    api
      .get<Record<string, number>>('/admin/stats', {
        headers: { 'x-user-id': user.id },
      })
      .then((response) => setPending((response.data.pendingBooks || 0) > 0))
      .catch(() => setPending(false));
  }, [user.id]);
  return (
    <div className="admin-section-shell">
      <aside className="admin-section-nav">
        <p className="eyebrow">ADMIN</p>
        <h2>Control room</h2>
        <button
          className="overview-nav-button"
          onClick={() => navigate('admin')}
        >
          Overview
        </button>
        <button
          className={`overview-nav-button${section === 'queue' ? ' active' : ''}`}
          onClick={() => navigate('admin', 'queue')}
        >
          Moderation queue
          {pending && <span className="admin-alert-badge">!</span>}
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
      <Admin user={user} section={section} onError={onError} />
    </div>
  );
}

export function AdminDashboard({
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
        <p className="eyebrow">ADMIN</p>
        <h2>Control room</h2>
        <button
          className="active overview-nav-button"
          onClick={() => navigate('admin')}
        >
          Overview
        </button>
        <button
          className="overview-nav-button"
          onClick={() => navigate('admin', 'queue')}
        >
          Moderation queue
          {(stats.pendingBooks || 0) > 0 && (
            <span className="admin-alert-badge">!</span>
          )}
        </button>
        <button onClick={() => navigate('admin', 'users')}>Users</button>
        <button onClick={() => navigate('admin', 'orders')}>Orders</button>
      </aside>
      <div className="admin-content">
        <div className="page-intro compact">
          <p className="eyebrow">ADMIN</p>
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
