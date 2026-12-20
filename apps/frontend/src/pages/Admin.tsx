import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import type { AdminOrder, Book, User } from '../types';
import { navigate } from '../utils/navigation';
import { money, statusLabel } from '../utils/format';

type AdminUser = User & { createdAt: string };

export function Admin({
  user,
  section,
  onError,
  onStatsChange,
}: {
  user: User;
  section: 'queue' | 'users' | 'orders';
  onError: (message: string) => void;
  onStatsChange?: (stats: Record<string, number>) => void;
}) {
  const [stats, setStats] = useState<Record<string, number>>({});
  const [books, setBooks] = useState<Book[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [applications, setApplications] = useState<User[]>([]);
  const load = useCallback(() => {
    const headers = { headers: { 'x-user-id': user.id } };
    return Promise.all([
      api.get<Record<string, number>>('/admin/stats', headers),
      api.get<Book[]>('/admin/books', headers),
      api.get<AdminUser[]>('/admin/users', headers),
      api.get<AdminOrder[]>('/admin/orders', headers),
      api.get<User[]>('/admin/admin-applications', headers),
    ])
      .then(([s, b, u, o, a]) => {
        setStats(s.data);
        onStatsChange?.(s.data);
        setBooks(b.data);
        setUsers(u.data);
        setOrders(o.data);
        setApplications(a.data);
      })
      .catch((e) => onError(errorMessage(e)));
  }, [user.id, onError, onStatsChange]);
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
        <p className="eyebrow">ADMIN</p>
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
        {/* <div className="page-intro compact">
          <p className="eyebrow">ADMIN</p>
          <h1>
            Keep the shelf
            <br />
            <em>thoughtful.</em>
          </h1>
        </div> */}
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
        <div className="admin-columns admin-data-tables">
          <div className="panel admin-data-panel">
            <div className="panel-title">
              <h2>Users</h2>
              <span>{users.length}</span>
            </div>
            {(
              [
                ['Admins', 'ADMIN'],
                ['Authors', 'AUTHOR'],
                ['Readers', 'READER'],
              ] as const
            ).map(([label, role]) => {
              const group = users.filter((item) => item.role === role);
              return (
                <div className="admin-user-group" key={role}>
                  <div className="admin-user-group-title">
                    <h3>{label}</h3>
                    <span>{group.length}</span>
                  </div>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Email</th>
                          <th>Account status</th>
                          <th>Joined</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.length ? (
                          group.map((item) => (
                            <tr key={item.id}>
                              <td>{item.name}</td>
                              <td>{item.email}</td>
                              <td>
                                {statusLabel(item.accountStatus || 'APPROVED')}
                              </td>
                              <td>
                                {new Date(item.createdAt).toLocaleDateString()}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} className="admin-table-empty">
                              No {label.toLowerCase()} yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="panel admin-data-panel">
            <div className="panel-title">
              <h2>Orders</h2>
              <span>{orders.length}</span>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Books</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        {order.reader.name}
                        <small>{order.reader.email}</small>
                      </td>
                      <td>
                        {order.items.map((item) => item.book.title).join(', ')}
                      </td>
                      <td>{statusLabel(order.status)}</td>
                      <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                      <td>{money(order.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
