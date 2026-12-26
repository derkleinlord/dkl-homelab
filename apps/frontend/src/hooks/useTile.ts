import { useState } from 'react';
import { api } from '../services/api';
import { useResponsiveRefresh } from './useResponsiveRefresh';

/** Lädt eine Dashboard-Kachel regelmäßig. Schlägt das fehl, bleiben die alten Daten stehen. */
export function useTile<T>(path: string, failure: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useResponsiveRefresh(() => api<T>(path)
    .then((result) => { setData(result); setError(''); })
    .catch(() => setError(failure)));
  return { data, error };
}
