import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import type { User } from '../types';
import { navigate } from '../utils/navigation';
import { money } from '../utils/format';
import { Admin } from './Admin';
import { AdminCategories } from './AdminCategories';
import { AdminMessages } from './AdminMessages';
import { AdminReports } from './AdminReports';
import { AdminPayouts } from './AdminPayouts';

export function AdminSection({
  user,
  section,
  onError,
  onStatsChange,
  onCategoriesChange,
}: {
  user: User;
  section:
    | 'queue'
    | 'users'
    | 'orders'
    | 'messages'
    | 'categories'
    | 'reports'
    | 'payouts';
  onError: (message: string) => void;
  onStatsChange?: (stats: Record<string, number>) => void;
  onCategoriesChange?: () => void;
}) {
  const [pendingBooks, setPendingBooks] = useState(false);
  const [pendingAdmins, setPendingAdmins] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(false);
  const [openReports, setOpenReports] = useState(false);
  const [pendingPayouts, setPendingPayouts] = useState(false);
  const handleStatsChange = useCallback(
    (stats: Record<string, number>) => {
      setPendingBooks((stats.pendingBooks || 0) > 0);
      setPendingAdmins((stats.pendingAdmins || 0) > 0);
      setUnreadMessages((stats.unreadMessages || 0) > 0);
      setOpenReports((stats.openReports || 0) > 0);
      setPendingPayouts((stats.pendingPayouts || 0) > 0);
      onStatsChange?.(stats);
    },
    [onStatsChange],
  );
  const refreshStats = useCallback(() => {
    api
      .get<Record<string, number>>('/admin/stats')
      .then((response) => handleStatsChange(response.data))
      .catch(() => {
        setPendingBooks(false);
        setPendingAdmins(false);
        setUnreadMessages(false);
        setOpenReports(false);
        setPendingPayouts(false);
      });
  }, [handleStatsChange]);
  useEffect(() => {
    refreshStats();
  }, [refreshStats]);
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
          {pendingBooks && <span className="admin-alert-badge">!</span>}
        </button>
        <button
          className={`overview-nav-button${section === 'users' ? ' active' : ''}`}
          onClick={() => navigate('admin', 'users')}
        >
          Users
          {pendingAdmins && <span className="admin-alert-badge">!</span>}
        </button>
        <button
          className={section === 'orders' ? 'active' : ''}
          onClick={() => navigate('admin', 'orders')}
        >
          Orders
        </button>
        <button
          className={section === 'categories' ? 'active' : ''}
          onClick={() => navigate('admin', 'categories')}
        >
          Categories
        </button>
        <button
          className={`overview-nav-button${section === 'messages' ? ' active' : ''}`}
          onClick={() => navigate('admin', 'messages')}
        >
          Messages
          {unreadMessages && <span className="admin-alert-badge">!</span>}
        </button>
        <button
          className={`overview-nav-button${section === 'reports' ? ' active' : ''}`}
          onClick={() => navigate('admin', 'reports')}
        >
          Reports
          {openReports && <span className="admin-alert-badge">!</span>}
        </button>
        <button
          className={`overview-nav-button${section === 'payouts' ? ' active' : ''}`}
          onClick={() => navigate('admin', 'payouts')}
        >
          Payouts
          {pendingPayouts && <span className="admin-alert-badge">!</span>}
        </button>
      </aside>
      {section === 'messages' ? (
        <AdminMessages
          user={user}
          onError={onError}
          onStatsRefresh={refreshStats}
        />
      ) : section === 'reports' ? (
        <AdminReports
          user={user}
          onError={onError}
          onStatsRefresh={refreshStats}
        />
      ) : section === 'payouts' ? (
        <AdminPayouts
          user={user}
          onError={onError}
          onStatsRefresh={refreshStats}
        />
      ) : section === 'categories' ? (
        <AdminCategories
          user={user}
          onError={onError}
          onCategoriesChange={onCategoriesChange}
        />
      ) : (
        <Admin
          user={user}
          section={section}
          onError={onError}
          onStatsChange={handleStatsChange}
        />
      )}
    </div>
  );
}

export function AdminDashboard({
  user,
  onError,
  onStatsChange,
}: {
  user: User;
  onError: (message: string) => void;
  onStatsChange?: (stats: Record<string, number>) => void;
}) {
  const [stats, setStats] = useState<Record<string, number>>({});
  useEffect(() => {
    api
      .get<Record<string, number>>('/admin/stats')
      .then((response) => {
        setStats(response.data);
        onStatsChange?.(response.data);
      })
      .catch((e) => onError(errorMessage(e)));
  }, [user.id, onError, onStatsChange]);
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
        <button
          className="overview-nav-button"
          onClick={() => navigate('admin', 'users')}
        >
          Users
          {(stats.pendingAdmins || 0) > 0 && (
            <span className="admin-alert-badge">!</span>
          )}
        </button>
        <button onClick={() => navigate('admin', 'orders')}>Orders</button>
        <button onClick={() => navigate('admin', 'categories')}>
          Categories
        </button>
        <button
          className="overview-nav-button"
          onClick={() => navigate('admin', 'messages')}
        >
          Messages
          {(stats.unreadMessages || 0) > 0 && (
            <span className="admin-alert-badge">!</span>
          )}
        </button>
        <button
          className="overview-nav-button"
          onClick={() => navigate('admin', 'reports')}
        >
          Reports
          {(stats.openReports || 0) > 0 && (
            <span className="admin-alert-badge">!</span>
          )}
        </button>
        <button
          className="overview-nav-button"
          onClick={() => navigate('admin', 'payouts')}
        >
          Payouts
          {(stats.pendingPayouts || 0) > 0 && (
            <span className="admin-alert-badge">!</span>
          )}
        </button>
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
