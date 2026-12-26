import { z, type ZodError } from 'zod';

export const usernameSchema = z.string().trim().min(2).max(64);
export const passwordSchema = z.string().min(8).max(200);

const fieldNames: Record<string, string> = {
  username: 'Benutzername', password: 'Passwort', newPassword: 'Neues Passwort', currentPassword: 'Aktuelles Passwort',
  name: 'Name', title: 'Titel', content: 'Text', q: 'Suchbegriff', description: 'Beschreibung', dueDate: 'Fälligkeit', apiUrl: 'Adresse', host: 'Host', port: 'Port', id: 'ID'
};

export function validationMessage(error: ZodError): string {
  const issue = error.issues[0];
  const field = String(issue.path[0] ?? '');
  const label = fieldNames[field] ?? (field || 'Eingabe');
  // Eigene Prüfungen bringen ihren Text schon mit.
  if (issue.code === 'custom' && issue.message) return issue.message;
  if (issue.code === 'too_small') return `${label}: mindestens ${issue.minimum}${issue.type === 'string' ? ' Zeichen' : ''}.`;
  if (issue.code === 'too_big') return `${label}: höchstens ${issue.maximum}${issue.type === 'string' ? ' Zeichen' : ''}.`;
  return `${label}: ungültige Eingabe.`;
}
