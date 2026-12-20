import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { Empty } from '../components/Content';
import { useConfirm } from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import type { User } from '../types';
import { money, statusLabel } from '../utils/format';

type AdminPayoutItem = {
  id: string;
  amount: number;
  method: string;
  accountDetails: string;
  status: string;
  adminNote?: string | null;
  createdAt: string;
  author: { id: string; name: string; email: string };
};

export function AdminPayouts({
  onError,
  onStatsRefresh,
}: {
  user: User;
  onError: (message: string) => void;
  onStatsRefresh: () => void;
}) {
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [payouts, setPayouts] = useState<AdminPayoutItem[]>([]);

  const load = useCallback(() => {
    return api
      .get<AdminPayoutItem[]>('/admin/payouts')
      .then((response) => setPayouts(response.data))
      .catch((err) => onError(errorMessage(err)));
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(id: string, action: 'approve' | 'reject') {
    const ok = await confirm({
      title: action === 'approve' ? 'Mark payout as paid?' : 'Reject payout?',
      message:
        action === 'approve'
          ? 'Confirm that you have transferred this payout to the author.'
          : 'This will reject the request and return the amount to the author’s available balance.',
      confirmLabel: action === 'approve' ? 'Mark paid' : 'Reject',
      danger: action === 'reject',
    });
    if (!ok) return;
    try {
      await api.patch(`/admin/payouts/${id}/${action}`, {});
      showToast(
        action === 'approve' ? 'Payout marked as paid.' : 'Payout rejected.',
        'success',
      );
      void load();
      onStatsRefresh();
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  return (
    <div className="panel admin-data-panel">
      <div className="panel-title">
        <div>
          <h2>Author payouts</h2>
          <p className="panel-subtitle">
            Review and process payout requests from authors
          </p>
        </div>
        <span className="admin-count-badge">{payouts.length}</span>
      </div>

      {payouts.length ? (
        <div className="admin-queue-list">
          {payouts.map((item) => (
            <div className="admin-queue-item" key={item.id}>
              <div className="admin-queue-row">
                <div className="admin-queue-meta">
                  <h3>
                    {money(item.amount)} ·{' '}
                    <span className="notranslate" translate="no">
                      {item.author.name}
                    </span>
                  </h3>
                  <p>
                    <span>{item.method}</span>
                    <span aria-hidden="true">·</span>
                    <span className="admin-date-cell">
                      {item.accountDetails}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="admin-date-cell">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </p>
                </div>
                <div className="moderation-actions">
                  <span
                    className={`pill ${item.status === 'PAID' ? 'approved' : item.status.toLowerCase()}`}
                  >
                    {statusLabel(item.status)}
                  </span>
                  {item.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        className="button dark small"
                        onClick={() => void decide(item.id, 'approve')}
                      >
                        Mark paid
                      </button>
                      <button
                        type="button"
                        className="button ghost small danger"
                        onClick={() => void decide(item.id, 'reject')}
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty text="No payout requests yet." />
      )}
    </div>
  );
}
