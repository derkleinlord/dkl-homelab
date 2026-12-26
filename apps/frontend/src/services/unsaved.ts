let unsaved = false;

window.addEventListener('beforeunload', (event) => { if (unsaved) event.preventDefault(); });

export function setUnsaved(value: boolean) { unsaved = value; }
export function hasUnsaved() { return unsaved; }

/** Fragt vor dem Verlassen nach, falls noch ungespeicherter Text offen ist. */
export function confirmLeave() {
  if (!unsaved) return true;
  if (!window.confirm('Die Änderungen sind noch nicht gespeichert. Trotzdem verlassen?')) return false;
  unsaved = false;
  return true;
}
