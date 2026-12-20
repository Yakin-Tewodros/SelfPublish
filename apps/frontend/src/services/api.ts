import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('selfpublish-token');
  if (token) config.headers.set('x-auth-token', token);
  return config;
});

export function errorMessage(
  error: unknown,
  fallback = 'Something went wrong',
) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;
    if (Array.isArray(message)) return message.join(', ');
    if (typeof message === 'string') return message;
  }
  return fallback;
}

export function blockedReasonFromError(error: unknown): string | null {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (data?.blocked) {
      return (
        (typeof data.blockReason === 'string' && data.blockReason.trim()) ||
        'Your account has been blocked by an administrator.'
      );
    }
  }
  return null;
}
