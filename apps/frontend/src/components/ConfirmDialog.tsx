import { useEffect } from 'react';
import { TriangleAlert, X } from 'lucide-react';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Bestätigen',
  danger = false,
  onConfirm,
  onCancel
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open, onCancel]);

  if (!open) return null;
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onCancel();
  }}>
    <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
      <button type="button" className="modal-close" title="Dialog schließen" aria-label="Dialog schließen" onClick={onCancel}><X size={20}/></button>
      <div className={danger ? 'dialog-icon danger-icon' : 'dialog-icon'}><TriangleAlert size={24}/></div>
      <div>
        <h3 id="confirm-title">{title}</h3>
        <p id="confirm-message">{message}</p>
      </div>
      <div className="dialog-actions">
        <button type="button" className="ghost" onClick={onCancel}>Abbrechen</button>
        <button type="button" className={danger ? 'danger-button' : ''} autoFocus onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </section>
  </div>;
}
