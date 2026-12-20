import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api, blockedReasonFromError, errorMessage } from '../services/api';
import type { AuthResponse, Role, User } from '../types';
import { navigate } from '../utils/navigation';
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validateUsername,
} from '../utils/validation';

export function Login({
  onLogin,
  onBlocked,
}: {
  onLogin: (user: AuthResponse) => void;
  onBlocked?: (reason: string) => void;
}) {
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState('admin@selfpublish.test');
  const [accountEmail, setAccountEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    api
      .get<User[]>('/auth/demo-users')
      .then((r) => {
        setUsers(r.data);
        setSelected(r.data[0]?.email || 'admin@selfpublish.test');
      })
      .catch(() => setUsers([]));
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const registered = Boolean(accountEmail.trim());
      const r = await api.post<AuthResponse>(
        registered ? '/auth/login' : '/auth/demo-login',
        registered
          ? { email: accountEmail.trim(), password }
          : { email: selected },
      );
      onLogin(r.data);
    } catch (err) {
      const reason = blockedReasonFromError(err);
      if (reason && onBlocked) {
        onBlocked(reason);
        return;
      }
      setError(errorMessage(err));
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="eyebrow">WELCOME BACK</p>
        <h1>
          <em>Sign in</em>
          <br />
          to your shelf.
        </h1>
        <p></p>
        {users.length > 0 && (
          <label>
            Demo account
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              {users.map((u) => (
                <option key={u.id} value={u.email} className="notranslate" translate="no">
                  {u.name} · {u.role}
                </option>
              ))}
            </select>
          </label>
        )}
        <form onSubmit={submit}>
          {users.length > 0 && (
            <div className="or-divider">or sign in with your account</div>
          )}
          <label>
            Email
            <input
              type="email"
              value={accountEmail}
              onChange={(e) => setAccountEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                minLength={4}
                required={Boolean(accountEmail.trim())}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 4 characters"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="button dark full">Sign in ↗</button>
        </form>
        <button
          className="text-button auth-switch"
          onClick={() => navigate('signup')}
        >
          Need an account? Sign up →
        </button>
      </div>
    </main>
  );
}

export function Signup({ onLogin }: { onLogin: (user: AuthResponse) => void }) {
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [role, setRole] = useState<Role>('READER');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const nameError = nameTouched ? validateUsername(name) : null;
  const passwordMismatch =
    Boolean(confirmPassword) && password !== confirmPassword;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNameTouched(true);
    const validationError = validateUsername(name);
    if (validationError) {
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      const response = await api.post<AuthResponse>('/auth/signup', {
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      if (response.data.pendingApproval) {
        setMessage(
          'Admin account created. Please wait for approval before signing in.',
        );
        return;
      }
      onLogin(response.data);
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="eyebrow">JOIN THE SHELF</p>
        <h1>
          Make room for
          <br />
          <em>your voice.</em>
        </h1>
        <p>Create a reader, author, or administrator account.</p>
        <form onSubmit={submit}>
          <label>
            Your name
            <input
              required
              minLength={USERNAME_MIN_LENGTH}
              maxLength={USERNAME_MAX_LENGTH}
              value={name}
              aria-invalid={Boolean(nameError)}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              onBlur={() => setNameTouched(true)}
              placeholder="e.g. Jane Doe or John Smith Jr."
            />
            {nameError && <span className="field-error">{nameError}</span>}
          </label>
          <label>
            Email
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Password
            <div className="password-field">
              <input
                required
                type={showPassword ? 'text' : 'password'}
                minLength={4}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="At least 4 characters"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>
          <label>
            Confirm password
            <div className="password-field">
              <input
                required
                type={showConfirmPassword ? 'text' : 'password'}
                minLength={4}
                value={confirmPassword}
                aria-invalid={passwordMismatch}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Re-enter your password"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPassword((value) => !value)}
                aria-label={
                  showConfirmPassword ? 'Hide password' : 'Show password'
                }
              >
                {showConfirmPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {passwordMismatch && (
              <span className="field-error">Passwords do not match.</span>
            )}
          </label>
          <label>
            I want to
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              <option value="READER">Read books</option>
              <option value="AUTHOR">Publish books</option>
              <option value="ADMIN">Administrator</option>
            </select>
          </label>
          {error && <p className="form-error">{error}</p>}
          {message && <p className="form-success">{message}</p>}
          <button className="button dark full" disabled={Boolean(message)}>
            Create account →
          </button>
        </form>
        <button
          className="text-button auth-switch"
          onClick={() => navigate('login')}
        >
          Already have an account? Sign in →
        </button>
      </div>
    </main>
  );
}
