import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage } from '../services/api';
import { Empty } from '../components/Content';
import { useConfirm } from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import type { User } from '../types';
import { navigate } from '../utils/navigation';

type ReviewReportItem = {
  id: string;
  reason: string;
  createdAt: string;
  reporter: { id: string; name: string; email: string };
  review: {
    id: string;
    rating: number;
    comment?: string | null;
    user: { id: string; name: string; email: string };
    book: { id: string; title: string };
  };
};

export function AdminReports({
  onError,
  onStatsRefresh,
}: {
  user: User;
  onError: (message: string) => void;
  onStatsRefresh: () => void;
}) {
  const { showToast } = useToast();
  const { confirm } = useConfirm();
  const [reports, setReports] = useState<ReviewReportItem[]>([]);

  const load = useCallback(() => {
    return api
      .get<ReviewReportItem[]>('/admin/review-reports')
      .then((response) => setReports(response.data))
      .catch((err) => onError(errorMessage(err)));
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function dismiss(id: string) {
    try {
      await api.patch(
        `/admin/review-reports/${id}/dismiss`,
        {},
      );
      showToast('Report dismissed.', 'info');
      void load();
      onStatsRefresh();
    } catch (err) {
      onError(errorMessage(err));
    }
  }

  async function removeReview(id: string) {
    const ok = await confirm({
      title: 'Delete reported review?',
      message: 'This will permanently delete the flagged review.',
      confirmLabel: 'Delete review',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.patch(`/admin/review-reports/${id}/remove-review`, {});
      showToast('Reported review deleted.', 'success');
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
          <h2>Reported comments</h2>
          <p className="panel-subtitle">
            Reviews flagged by readers for administrator moderation
          </p>
        </div>
        <span className="admin-count-badge">{reports.length}</span>
      </div>

      {reports.length ? (
        <div className="admin-queue-list">
          {reports.map((report) => (
            <div className="admin-queue-item" key={report.id}>
              <div className="admin-queue-row">
                <div className="admin-queue-meta">
                  <h3>{report.review.book.title}</h3>
                  <p>
                    <span>
                      Review by{' '}
                      <strong className="notranslate" translate="no">
                        {report.review.user.name}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="stars">
                      {'★'.repeat(report.review.rating)}
                      {'☆'.repeat(5 - report.review.rating)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Reported by{' '}
                      <strong className="notranslate" translate="no">
                        {report.reporter.name}
                      </strong>
                    </span>
                  </p>
                  <div className="author-rejection-banner">
                    <strong>Report reason:</strong> {report.reason}
                  </div>
                  <p style={{ marginTop: 8 }}>
                    “{report.review.comment || 'No written comment.'}”
                  </p>
                </div>
                <div className="moderation-actions">
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => navigate('detail', report.review.book.id)}
                  >
                    View book
                  </button>
                  <button
                    type="button"
                    className="button ghost small"
                    onClick={() => void dismiss(report.id)}
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    className="button dark small danger-fill"
                    onClick={() => void removeReview(report.id)}
                  >
                    Delete review
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty text="No reported comments right now." />
      )}
    </div>
  );
}
