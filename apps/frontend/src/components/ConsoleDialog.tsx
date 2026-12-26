import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { api, baseUrl } from '../services/api';

type ConsoleTarget = { title: string; node: string; type: 'node' | 'qemu' | 'lxc'; id?: number };

export function ConsoleDialog({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
  const target = useMemo<ConsoleTarget>(() => {
    const source = new URL(url);
    const consoleType = source.searchParams.get('console');
    return { title, node: source.searchParams.get('node') ?? '', type: consoleType === 'kvm' ? 'qemu' : consoleType === 'lxc' ? 'lxc' : 'node', id: source.searchParams.get('vmid') ? Number(source.searchParams.get('vmid')) : undefined };
  }, [title, url]);
  const container = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const [error, setError] = useState('');
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    let socket: WebSocket | undefined;
    let terminal: Terminal | undefined;
    let fitAddon: FitAddon | undefined;
    let rfb: any;
    let pingTimer: number | undefined;
    let cancelled = false;
    const sendTerminalInput = (data: string) => {
      if (socket?.readyState !== WebSocket.OPEN) return;
      const byteLength = new TextEncoder().encode(data).byteLength;
      socket.send(`0:${byteLength}:${data}`);
    };
    async function connect() {
      try {
        const session = await api<{ websocketPath: string; mode: 'terminal' | 'vnc'; vncPassword?: string }>('/proxmox/console-sessions', { method: 'POST', body: JSON.stringify({ node: target.node, type: target.type, id: target.id }) });
        if (cancelled || !container.current) return;
        const apiUrl = new URL(baseUrl, location.origin);
        const websocketUrl = `${apiUrl.protocol === 'https:' ? 'wss:' : 'ws:'}//${apiUrl.host}${session.websocketPath}`;
        if (session.mode === 'vnc') {
          const { default: RFB } = await import('@novnc/novnc/core/rfb.js');
          if (cancelled || !container.current) return;
          rfb = new RFB(container.current, websocketUrl, { shared: true, credentials: { password: session.vncPassword ?? '' } });
          rfb.scaleViewport = true; rfb.resizeSession = true;
          rfb.addEventListener('credentialsrequired', () => rfb.sendCredentials({ password: session.vncPassword ?? '' }));
          rfb.addEventListener('securityfailure', () => setError('Die VNC-Authentifizierung ist fehlgeschlagen.'));
          rfb.addEventListener('disconnect', (event: any) => { if (!event.detail?.clean) setError('Die VM-Konsole wurde getrennt.'); });
        } else {
          terminal = new Terminal({ cursorBlink: true, convertEol: true, theme: { background: '#070504', foreground: '#f8efe8', cursor: '#f97316' } });
          fitAddon = new FitAddon(); terminal.loadAddon(fitAddon); terminal.open(container.current); fitAddon.fit();
          socket = new WebSocket(websocketUrl, 'binary'); socket.binaryType = 'arraybuffer';
          socket.onopen = () => {
            fitAddon?.fit();
            socket?.send(`1:${terminal!.cols}:${terminal!.rows}:`);
            // Eine LXC-Konsole zeigt den Login-Prompt oft erst nach der ersten Eingabe.
            sendTerminalInput('\r');
            pingTimer = window.setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send('2'), 30_000);
            terminal?.focus();
          };
          socket.onmessage = (event) => terminal?.write(typeof event.data === 'string' ? event.data : new Uint8Array(event.data));
          socket.onerror = () => setError('Die Terminal-Verbindung konnte nicht hergestellt werden.');
          socket.onclose = (event) => { if (!event.wasClean) setError(event.reason || 'Die Terminal-Verbindung wurde getrennt.'); };
          terminal.onData(sendTerminalInput);
          terminal.onResize(({ cols, rows }) => socket?.readyState === WebSocket.OPEN && socket.send(`1:${cols}:${rows}:`));
        }
      } catch (reason) { setError(reason instanceof Error ? reason.message : 'Konsole konnte nicht geöffnet werden.'); }
    }
    void connect();
    document.body.classList.add('modal-open');
    const resize = () => window.requestAnimationFrame(() => fitAddon?.fit());
    const resizeObserver = new ResizeObserver(resize);
    if (container.current) resizeObserver.observe(container.current);
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', closeOnEscape);
    return () => { cancelled = true; if (pingTimer !== undefined) window.clearInterval(pingTimer); socket?.close(); terminal?.dispose(); rfb?.disconnect(); resizeObserver.disconnect(); window.removeEventListener('resize', resize); window.visualViewport?.removeEventListener('resize', resize); document.removeEventListener('keydown', closeOnEscape); document.body.classList.remove('modal-open'); };
  }, [target]);

  return <div className="console-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="console-dialog" role="dialog" aria-modal="true" aria-label={target.title}>
      <header className="console-header"><div><span>Konsole</span><strong>{target.title}</strong></div><div className="console-header-actions"><button type="button" title="Konsole schließen" aria-label="Konsole schließen" onClick={onClose}><X size={22}/></button></div></header>
      {error && <div className="console-error">{error}</div>}<div ref={container} className="console-surface"/>
    </section>
  </div>;
}
