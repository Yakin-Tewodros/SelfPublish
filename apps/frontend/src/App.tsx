
import { useEffect, useState } from 'react';
import { api } from './services/api';
import './App.css';

interface HealthResponse {
  status: string;
  message: string;
  timestamp: string;
}

function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get<HealthResponse>('/health')
      .then((response) => setHealth(response.data))
      .catch(() => setError('Could not connect to backend'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main style={{ padding: '40px', fontFamily: 'sans-serif' }}>
      <h1>SelfPublish</h1>
      <h2>React + NestJS Integration</h2>

      {loading && <p>Connecting to backend...</p>}

      {error && <p style={{ color: 'red' }}>{error}</p>}

      {health && (
        <div>
          <p>Backend status: {health.status}</p>
          <p>{health.message}</p>
          <p>Last checked: {health.timestamp}</p>
        </div>
      )}
    </main>
  );
}

export default App;

