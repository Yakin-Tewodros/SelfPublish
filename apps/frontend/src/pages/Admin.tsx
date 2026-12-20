import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { useToast } from '../components/Toast';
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
  const { showToast } = useToast();
  const [stats, setStats] = useState<Record<string, number>>({});
  const [books, setBooks] = useState<Book[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [applications, setApplications] = useState<User[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [queueSearch, setQueueSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState<
    'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'
  >('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [rejectingBookId, setRejectingBookId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [blockingUserId, setBlockingUserId] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState('');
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
  async function moderate(
    id: string,
    action: 'approve' | 'reject',
    reason?: string,
  ) {
    try {
      await api.patch(
        `/admin/books/${id}/${action}`,
        action === 'reject'
          ? { reason: reason?.trim() || 'Please revise your submission.' }
          : {},
        { headers: { 'x-user-id': user.id } },
      );
      if (action === 'reject') {
        setRejectingBookId(null);
        setRejectReason('');
      }
      showToast(
        action === 'approve' ? 'Book approved.' : 'Book rejected.',
        'success',
      );
      void load();
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  async function toggleFeatured(book: Book) {
    try {
      const next = !book.featured;
      await api.patch(
        `/admin/books/${book.id}/featured`,
        { featured: next },
        { headers: { 'x-user-id': user.id } },
      );
      showToast(
        next ? 'Pinned to Home featured shelf.' : 'Removed from featured shelf.',
        'success',
      );
      void load();
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  async function blockUser(id: string, reason: string) {
    try {
      await api.patch(
        `/admin/users/${id}/block`,
        { reason: reason.trim() },
        { headers: { 'x-user-id': user.id } },
      );
      setBlockingUserId(null);
      setBlockReason('');
      showToast('User blocked.', 'success');
      void load();
    } catch (e) {
      onError(errorMessage(e));
    }
  }
  async function unblockUser(id: string) {
    try {
      await api.patch(
        `/admin/users/${id}/unblock`,
        {},
        { headers: { 'x-user-id': user.id } },
      );
      showToast('User unblocked.', 'success');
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
                  <h3 className="notranslate" translate="no">
                    {application.name}
                  </h3>
                  <p className="notranslate" translate="no">
                    {application.email}
                  </p>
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
          <div className="panel-title admin-users-header">
            <div>
              <h2>Moderation queue</h2>
              <p className="panel-subtitle">
                Review submitted books before they appear in the catalog
              </p>
            </div>
            <input
              className="admin-search-input"
              type="search"
              aria-label="Search submissions"
              placeholder="Search title, author, or category…"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
            />
          </div>
          <div className="admin-role-summary admin-filter-summary">
            {(
              [
                ['All', 'ALL', books.length],
                [
                  'Pending',
                  'PENDING',
                  books.filter((b) => b.status === 'PENDING').length,
                ],
                [
                  'Approved',
                  'APPROVED',
                  books.filter((b) => b.status === 'APPROVED').length,
                ],
                [
                  'Rejected',
                  'REJECTED',
                  books.filter((b) => b.status === 'REJECTED').length,
                ],
              ] as const
            ).map(([label, filter, count]) => (
              <button
                type="button"
                key={filter}
                className={`admin-role-chip admin-filter-chip${queueFilter === filter ? ' active' : ''}`}
                onClick={() => setQueueFilter(filter)}
              >
                <span>{label}</span>
                <strong>{count}</strong>
              </button>
            ))}
          </div>
          {(() => {
            const query = queueSearch.trim().toLowerCase();
            const filteredBooks = books.filter((book) => {
              const matchesStatus =
                queueFilter === 'ALL' || book.status === queueFilter;
              const matchesQuery =
                !query ||
                book.title.toLowerCase().includes(query) ||
                book.author.name.toLowerCase().includes(query) ||
                (book.category?.name || '').toLowerCase().includes(query);
              return matchesStatus && matchesQuery;
            });
            return filteredBooks.length ? (
              <div className="admin-queue-list">
                {filteredBooks.map((book) => (
                  <div className="admin-queue-item" key={book.id}>
                    <div className="admin-queue-row">
                      <div className="admin-queue-meta">
                        <h3>{book.title}</h3>
                        <p>
                          <span className="notranslate" translate="no">
                            {book.author.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{book.category?.name || 'Uncategorized'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="admin-date-cell">
                            {new Date(book.createdAt).toLocaleDateString()}
                          </span>
                        </p>
                        {book.status === 'REJECTED' && book.rejectionNote && (
                          <p className="rejection-note">
                            Reason: {book.rejectionNote}
                          </p>
                        )}
                      </div>
                      <div className="moderation-actions">
                        {book.featured && (
                          <span className="pill approved">Featured</span>
                        )}
                        <span className={`pill ${book.status.toLowerCase()}`}>
                          {statusLabel(book.status)}
                        </span>
                        {book.status === 'APPROVED' && (
                          <button
                            type="button"
                            className="button ghost small"
                            onClick={() => void toggleFeatured(book)}
                          >
                            {book.featured ? 'Unpin' : 'Pin'}
                          </button>
                        )}
                        <button
                          className="button ghost small"
                          onClick={() => navigate('read', book.id)}
                        >
                          Read
                        </button>
                        {book.status === 'PENDING' && (
                          <button
                            className="button dark small"
                            onClick={() => moderate(book.id, 'approve')}
                          >
                            Approve
                          </button>
                        )}
                        {(book.status === 'PENDING' ||
                          book.status === 'APPROVED') && (
                          <button
                            className="button ghost small danger"
                            onClick={() => {
                              if (rejectingBookId === book.id) {
                                setRejectingBookId(null);
                                setRejectReason('');
                              } else {
                                setRejectingBookId(book.id);
                                setRejectReason('');
                              }
                            }}
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                    {rejectingBookId === book.id &&
                      (book.status === 'PENDING' ||
                        book.status === 'APPROVED') && (
                        <form
                          className="admin-reject-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void moderate(book.id, 'reject', rejectReason);
                          }}
                        >
                          <label>
                            Rejection reason (shown to the author)
                            <textarea
                              autoFocus
                              rows={3}
                              maxLength={500}
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Explain what needs to be revised before approval (optional)…"
                            />
                          </label>
                          <div className="admin-reject-actions">
                            <button
                              type="button"
                              className="button ghost small"
                              onClick={() => {
                                setRejectingBookId(null);
                                setRejectReason('');
                              }}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="button dark small danger-fill"
                            >
                              Confirm reject
                            </button>
                          </div>
                        </form>
                      )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="admin-empty-card">
                {query || queueFilter !== 'ALL'
                  ? 'No submissions match your current filter.'
                  : 'No book submissions yet.'}
              </div>
            );
          })()}
        </div>
        <div className="admin-columns admin-data-tables">
          <div className="panel admin-data-panel admin-users-panel">
            <div className="panel-title admin-users-header">
              <div>
                <h2>Users</h2>
                <p className="panel-subtitle">
                  Directory grouped by account role
                </p>
              </div>
              <input
                className="admin-search-input"
                type="search"
                aria-label="Search users"
                placeholder="Search by name or email…"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
            <div className="admin-role-summary">
              {(
                [
                  ['Admins', 'ADMIN'],
                  ['Authors', 'AUTHOR'],
                  ['Readers', 'READER'],
                ] as const
              ).map(([label, role]) => (
                <div className="admin-role-chip" key={role}>
                  <span>{label}</span>
                  <strong>
                    {users.filter((item) => item.role === role).length}
                  </strong>
                </div>
              ))}
            </div>
            {(
              [
                ['Admins', 'ADMIN'],
                ['Authors', 'AUTHOR'],
                ['Readers', 'READER'],
              ] as const
            ).map(([label, role]) => {
              const query = userSearch.trim().toLowerCase();
              const group = users.filter(
                (item) =>
                  item.role === role &&
                  (!query ||
                    item.name.toLowerCase().includes(query) ||
                    item.email.toLowerCase().includes(query)),
              );
              return (
                <div className="admin-user-group" key={role}>
                  <div className="admin-user-group-title">
                    <h3>{label}</h3>
                    <span className="admin-count-badge">{group.length}</span>
                  </div>
                  <div className="admin-table-wrap admin-table-card">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Email</th>
                          <th>Status</th>
                          <th>Joined</th>
                          <th className="align-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.length ? (
                          group.map((item) => {
                            const status = item.accountStatus || 'APPROVED';
                            const isSelf = item.id === user.id;
                            const isBlocking = blockingUserId === item.id;
                            return (
                              <tr key={item.id}>
                                <td>
                                  <div className="admin-user-cell">
                                    <span
                                      className="admin-user-avatar notranslate"
                                      translate="no"
                                      aria-hidden="true"
                                    >
                                      {item.name.slice(0, 1).toUpperCase()}
                                    </span>
                                    <div>
                                      <span
                                        className="admin-user-name notranslate"
                                        translate="no"
                                      >
                                        {item.name}
                                      </span>
                                      {status === 'BLOCKED' &&
                                        item.blockReason && (
                                          <small className="rejection-note">
                                            Reason: {item.blockReason}
                                          </small>
                                        )}
                                    </div>
                                  </div>
                                </td>
                                <td
                                  className="admin-user-email notranslate"
                                  translate="no"
                                >
                                  {item.email}
                                </td>
                                <td>
                                  <span
                                    className={`pill ${status.toLowerCase()}`}
                                  >
                                    {statusLabel(status)}
                                  </span>
                                </td>
                                <td className="admin-date-cell">
                                  {new Date(
                                    item.createdAt,
                                  ).toLocaleDateString()}
                                </td>
                                <td className="align-right">
                                  {isSelf ? (
                                    <span className="admin-self-label">You</span>
                                  ) : status === 'BLOCKED' ? (
                                    <button
                                      type="button"
                                      className="button ghost small"
                                      onClick={() => unblockUser(item.id)}
                                    >
                                      Unblock
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="button ghost small danger"
                                      onClick={() => {
                                        if (isBlocking) {
                                          setBlockingUserId(null);
                                          setBlockReason('');
                                        } else {
                                          setBlockingUserId(item.id);
                                          setBlockReason('');
                                        }
                                      }}
                                    >
                                      Block
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={5} className="admin-table-empty">
                              {query
                                ? `No ${label.toLowerCase()} match "${userSearch.trim()}".`
                                : `No ${label.toLowerCase()} yet.`}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {blockingUserId &&
                    group.some((item) => item.id === blockingUserId) && (
                      <form
                        className="admin-reject-form admin-block-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void blockUser(blockingUserId, blockReason);
                        }}
                      >
                        <label>
                          Reason for blocking{' '}
                          <span className="notranslate" translate="no">
                            {
                              group.find((item) => item.id === blockingUserId)
                                ?.name
                            }
                          </span>{' '}
                          (shown on their blocked page)
                          <textarea
                            autoFocus
                            rows={2}
                            maxLength={500}
                            value={blockReason}
                            onChange={(e) => setBlockReason(e.target.value)}
                            placeholder="Explain why this account is being blocked (optional)…"
                          />
                        </label>
                        <div className="admin-reject-actions">
                          <button
                            type="button"
                            className="button ghost small"
                            onClick={() => {
                              setBlockingUserId(null);
                              setBlockReason('');
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="button dark small danger-fill"
                          >
                            Confirm block
                          </button>
                        </div>
                      </form>
                    )}
                </div>
              );
            })}
          </div>
          <div className="panel admin-data-panel admin-orders-panel">
            <div className="panel-title admin-users-header">
              <div>
                <h2>Orders</h2>
                <p className="panel-subtitle">
                  Reader purchases and transaction totals
                </p>
              </div>
              <input
                className="admin-search-input"
                type="search"
                aria-label="Search orders"
                placeholder="Search customer or book…"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
              />
            </div>
            <div className="admin-role-summary">
              <div className="admin-role-chip">
                <span>Orders</span>
                <strong>{orders.length}</strong>
              </div>
              <div className="admin-role-chip">
                <span>Revenue</span>
                <strong>
                  {money(orders.reduce((sum, order) => sum + order.total, 0))}
                </strong>
              </div>
              <div className="admin-role-chip">
                <span>Books sold</span>
                <strong>
                  {orders.reduce((sum, order) => sum + order.items.length, 0)}
                </strong>
              </div>
            </div>
            <div className="admin-table-wrap admin-table-card">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Books</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th className="align-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const query = orderSearch.trim().toLowerCase();
                    const filteredOrders = orders.filter(
                      (order) =>
                        !query ||
                        order.reader.name.toLowerCase().includes(query) ||
                        order.reader.email.toLowerCase().includes(query) ||
                        order.items.some((item) =>
                          item.book.title.toLowerCase().includes(query),
                        ),
                    );
                    return filteredOrders.length ? (
                      filteredOrders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <div className="admin-user-cell">
                              <span
                                className="admin-user-avatar notranslate"
                                translate="no"
                                aria-hidden="true"
                              >
                                {order.reader.name.slice(0, 1).toUpperCase()}
                              </span>
                              <div>
                                <span
                                  className="admin-user-name notranslate"
                                  translate="no"
                                >
                                  {order.reader.name}
                                </span>
                                <small className="notranslate" translate="no">
                                  {order.reader.email}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>
                            {order.items
                              .map((item) => item.book.title)
                              .join(', ')}
                          </td>
                          <td>
                            <span
                              className={`pill ${order.status === 'COMPLETED' ? 'approved' : order.status.toLowerCase()}`}
                            >
                              {statusLabel(order.status)}
                            </span>
                          </td>
                          <td className="admin-date-cell">
                            {new Date(order.createdAt).toLocaleDateString()}
                          </td>
                          <td className="align-right admin-date-cell">
                            {money(order.total)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="admin-table-empty">
                          {query
                            ? `No orders match "${orderSearch.trim()}".`
                            : 'No orders yet.'}
                        </td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
