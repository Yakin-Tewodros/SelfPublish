import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { Empty } from '../components/Content';
import type { SupportMessage, SupportThreadSummary, User } from '../types';

export function AdminMessages({
  user,
  onError,
  onStatsRefresh,
}: {
  user: User;
  onError: (message: string) => void;
  onStatsRefresh: () => void;
}) {
  const [threads, setThreads] = useState<SupportThreadSummary[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const loadThreads = useCallback(() => {
    return api
      .get<SupportThreadSummary[]>('/admin/messages', {
        headers: { 'x-user-id': user.id },
      })
      .then((response) => {
        setThreads(response.data);
        setSelectedUserId((current) =>
          current && response.data.some((t) => t.user.id === current)
            ? current
            : response.data[0]?.user.id || null,
        );
      })
      .catch((err) => onError(errorMessage(err)));
  }, [user.id, onError]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  useEffect(() => {
    if (!selectedUserId) return;
    api
      .get<SupportMessage[]>(`/admin/messages/${selectedUserId}`, {
        headers: { 'x-user-id': user.id },
      })
      .then((response) => {
        setMessages(response.data);
        setThreads((current) =>
          current.map((thread) =>
            thread.user.id === selectedUserId
              ? { ...thread, unreadCount: 0 }
              : thread,
          ),
        );
        onStatsRefresh();
      })
      .catch((err) => onError(errorMessage(err)));
  }, [selectedUserId, user.id, onError, onStatsRefresh]);

  async function sendReply(e: FormEvent) {
    e.preventDefault();
    if (!selectedUserId || !reply.trim()) return;
    setSending(true);
    try {
      const response = await api.post<SupportMessage>(
        `/admin/messages/${selectedUserId}`,
        { body: reply.trim() },
        { headers: { 'x-user-id': user.id } },
      );
      setMessages((current) => [...current, response.data]);
      setReply('');
      void loadThreads();
      onStatsRefresh();
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  const activeThread = threads.find((t) => t.user.id === selectedUserId);

  return (
    <div className="panel admin-messages-panel">
      <div className="panel-title">
        <div>
          <h2>Private messages</h2>
          <p className="panel-subtitle">
            Conversations from Contact us — visible only to each user and admins
          </p>
        </div>
        <span className="admin-count-badge">{threads.length}</span>
      </div>

      {threads.length ? (
        <div className="admin-messages-grid">
          <div className="admin-thread-list">
            {threads.map((thread) => (
              <button
                type="button"
                key={thread.user.id}
                className={`admin-thread-item${selectedUserId === thread.user.id ? ' active' : ''}`}
                onClick={() => setSelectedUserId(thread.user.id)}
              >
                <div className="admin-thread-top">
                  <strong className="notranslate" translate="no">
                    {thread.user.name}
                  </strong>
                  {thread.unreadCount > 0 && (
                    <span className="admin-unread-pill">
                      {thread.unreadCount}
                    </span>
                  )}
                </div>
                <small className="notranslate" translate="no">
                  {thread.user.email}
                </small>
                <p className="admin-thread-preview">
                  {thread.lastMessage.body}
                </p>
              </button>
            ))}
          </div>

          <div className="admin-thread-view">
            {activeThread && (
              <div className="admin-thread-header">
                <strong className="notranslate" translate="no">
                  {activeThread.user.name}
                </strong>
                <span className="pill approved">{activeThread.user.role}</span>
              </div>
            )}
            <div className="support-chat-log">
              {messages.map((msg) => {
                const isAdmin = msg.sender.role === 'ADMIN';
                return (
                  <div
                    key={msg.id}
                    className={`chat-bubble-row${isAdmin ? ' is-mine' : ''}`}
                  >
                    <div
                      className={`chat-bubble${isAdmin ? ' is-mine' : ' is-user'}`}
                    >
                      <div className="chat-bubble-meta">
                        <strong className="notranslate" translate="no">
                          {msg.sender.name}
                        </strong>
                        {isAdmin && (
                          <span className="reply-role-badge admin">Admin</span>
                        )}
                        <small>
                          {new Date(msg.createdAt).toLocaleString()}
                        </small>
                      </div>
                      <p>{msg.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <form className="support-chat-form" onSubmit={sendReply}>
              <textarea
                rows={3}
                maxLength={2000}
                required
                placeholder="Write a private reply…"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <div className="support-chat-actions">
                <span className="author-bio-count">Private reply</span>
                <button
                  type="submit"
                  className="button dark small"
                  disabled={sending}
                >
                  {sending ? 'Sending…' : 'Send reply →'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <Empty text="No private messages yet." />
      )}
    </div>
  );
}
