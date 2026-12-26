import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { api, baseUrl } from '../services/api';
import type { SshServer } from '../types/domain';

export function SshTerminalDialog({ server, onClose }: { server: SshServer; onClose: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const terminal = new Terminal({ cursorBlink: true, convertEol: true, theme: { background: '#070504', foreground: '#f8efe8', cursor: '#f97316' } });
    const fit = new FitAddon(); terminal.loadAddon(fit);
    let socket: WebSocket | undefined; let cancelled = false;
    async function connect() {
      try {
        if (!container.current) return;
        terminal.open(container.current); fit.fit();
        const session = await api<{ websocketPath: string }>(`/servers/${server.id}/terminal-sessions`, {
          method: 'POST', body: JSON.stringify({ cols: terminal.cols, rows: terminal.rows })
        });
        if (cancelled) return;
        const apiUrl = new URL(baseUrl, location.origin);
        socket = new WebSocket(`${apiUrl.protocol === 'https:' ? 'wss:' : 'ws:'}//${apiUrl.host}${session.websocketPath}`);
        socket.binaryType = 'arraybuffer';
        socket.onmessage = (event) => terminal.write(typeof event.data === 'string' ? event.data : new Uint8Array(event.data));
        socket.onerror = () => setError('Die SSH-Terminalverbindung ist fehlgeschlagen.');
        socket.onclose = (event) => { if (!cancelled && !event.wasClean) setError(event.reason || 'Die SSH-Verbindung wurde getrennt.'); };
        terminal.onData((data) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ type: 'input', data })));
        terminal.onResize(({ cols, rows }) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ type: 'resize', cols, rows })));
      } catch (reason) { setError(reason instanceof Error ? reason.message : 'Terminal konnte nicht geöffnet werden.'); }
    }
    void connect();
    document.body.classList.add('modal-open');
    const resize = () => window.requestAnimationFrame(() => fit.fit());
    const resizeObserver = new ResizeObserver(resize);
    if (container.current) resizeObserver.observe(container.current);
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && onClose(); document.addEventListener('keydown', escape);
    return () => { cancelled = true; socket?.close(); terminal.dispose(); resizeObserver.disconnect(); window.removeEventListener('resize', resize); window.visualViewport?.removeEventListener('resize', resize); document.removeEventListener('keydown', escape); document.body.classList.remove('modal-open'); };
  }, [server, onClose]);
  return <div className="console-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="console-dialog" role="dialog" aria-modal="true" aria-label={`SSH-Terminal ${server.name}`}>
      <header className="console-header"><div><span>SSH-Terminal</span><strong>{server.name} · {server.username}@{server.host}</strong></div><button type="button" title="Terminal schließen" aria-label="Terminal schließen" onClick={onClose}><X size={22}/></button></header>
      {error && <div className="console-error">{error}</div>}<div ref={container} className="console-surface"/>
    </section>
  </div>;
}
