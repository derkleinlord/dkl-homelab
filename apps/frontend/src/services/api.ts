export const baseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api';

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  // Ohne Inhalt darf kein JSON-Header mitgehen, sonst lehnt das Backend die Anfrage ab.
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers };
  const response = await fetch(`${baseUrl}${path}`, { credentials: 'include', ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('dkl:unauthorized'));
  if (!response.ok) throw Object.assign(new Error(data.message ?? 'API-Fehler'), { status: response.status });
  return data as T;
}

export async function apiBlob(path: string): Promise<Blob> {
  const response = await fetch(`${baseUrl}${path}`, { credentials: 'include' });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message ?? 'Download fehlgeschlagen.');
  }
  return response.blob();
}
