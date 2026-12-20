import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../services/api';
import { Empty } from '../components/Content';
import { useToast } from '../components/Toast';
import type { SupportMessage, User } from '../types';
import { navigate } from '../utils/navigation';

export function Contact({
  user,
  onError,
}: {
  user: User | null;
  onError: (message: string) => void;
}) {
  const { showToast } = useToast();
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const contactDraftKey = 'selfpublish-draft-contact';
  const [body, setBody] = useState(() => {
    try {
      return localStorage.getItem(contactDraftKey) || '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    try {
      if (body) localStorage.setItem(contactDraftKey, body);
      else localStorage.removeItem(contactDraftKey);
    } catch {
      // ignore storage errors
    }
  }, [body]);
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    if (!user || user.role === 'ADMIN') return;
    api
      .get<SupportMessage[]>('/support/messages', {
        headers: { 'x-user-id': user.id },
      })
      .then((response) => setMessages(response.data))
      .catch((err) => onError(errorMessage(err)));
  }, [user, onError]);

  useEffect(() => {
    load();
  }, [load]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!user || !body.trim()) return;
    setSending(true);
    try {
      const response = await api.post<SupportMessage>(
        '/support/messages',
        { body: body.trim() },
        { headers: { 'x-user-id': user.id } },
      );
      setMessages((current) => [...current, response.data]);
      setBody('');
      try {
        localStorage.removeItem(contactDraftKey);
      } catch {
        // ignore storage errors
      }
      showToast('Message sent to admins.', 'success');
    } catch (err) {
      onError(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="page contact-page">
      <div className="page-intro compact">
        <p className="eyebrow">GET IN TOUCH</p>
        <h1>Contact us.</h1>
        <p>
          Send a private message directly to the{' '}
          <span className="notranslate" translate="no">
            SelfPublish
          </span>{' '}
          admin team. Only you and administrators can see this conversation.
        </p>
      </div>

      {!user ? (
        <div className="panel contact-guest-card">
          <p>Sign in to send a private message to an administrator.</p>
          <div className="review-actions-row">
            <button className="button dark" onClick={() => navigate('login')}>
              Sign in →
            </button>
            <a className="button ghost" href="mailto:hello@selfpublish.test">
              Email us instead
            </a>
          </div>
        </div>
      ) : user.role === 'ADMIN' ? (
        <div className="panel contact-guest-card">
          <p>
            You are signed in as an administrator. View and reply to user
            messages in your inbox.
          </p>
          <button
            className="button dark"
            onClick={() => navigate('admin', 'messages')}
          >
            Open admin messages →
          </button>
        </div>
      ) : (
        <section className="panel support-chat-panel">
          <div className="support-chat-log">
            {messages.length ? (
              messages.map((msg) => {
                const isMine = msg.senderId === user.id;
                const isAdmin = msg.sender.role === 'ADMIN';
                return (
                  <div
                    key={msg.id}
                    className={`chat-bubble-row${isMine ? ' is-mine' : ''}`}
                  >
                    <div
                      className={`chat-bubble${isMine ? ' is-mine' : ' is-admin'}`}
                    >
                      <div className="chat-bubble-meta">
                        <strong className="notranslate" translate="no">
                          {isMine ? 'You' : msg.sender.name}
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
              })
            ) : (
              <Empty text="No messages yet. Ask a question about a book, account, or purchase below." />
            )}
          </div>
          <form className="support-chat-form" onSubmit={send}>
            <textarea
              rows={3}
              maxLength={2000}
              required
              placeholder="Write a private message to the admin team…"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="support-chat-actions">
              <span className="author-bio-count">
                Private · Only you and admins
              </span>
              <button type="submit" className="button dark small" disabled={sending}>
                {sending ? 'Sending…' : 'Send message →'}
              </button>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
