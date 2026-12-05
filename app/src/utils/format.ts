import type { Timestamp } from 'firebase/firestore';

const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

export function formatDate(timestamp?: Timestamp): string {
  return timestamp?.toDate().toLocaleDateString('fr-FR', DATE) ?? '';
}

export function formatDateTime(timestamp?: Timestamp): string {
  if (!timestamp) return '';
  const date = timestamp.toDate();
  return `${date.toLocaleDateString('fr-FR', DATE)} à ${date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** Format relatif compact, adapté aux petits écrans : « il y a 2 h ». */
export function formatRelative(timestamp?: Timestamp, maintenant = Date.now()): string {
  if (!timestamp) return '';
  const ecart = Math.abs(Math.round((timestamp.toDate().getTime() - maintenant) / 1000));
  if (ecart < 60) return 'à l’instant';
  if (ecart < 3600) return `il y a ${Math.round(ecart / 60)} min`;
  if (ecart < 86400) return `il y a ${Math.round(ecart / 3600)} h`;
  if (ecart < 172800) return 'hier';
  if (ecart < 604800) return `il y a ${Math.round(ecart / 86400)} j`;
  return formatDate(timestamp);
}

/** N'affiche une mention de modification que si elle est réelle et lisible. */
export function formatModification(created?: Timestamp, updated?: Timestamp): string {
  if (!created || !updated) return '';
  const delta = updated.toDate().getTime() - created.toDate().getTime();
  return delta > 60_000 ? `Modifié ${formatRelative(updated)}` : '';
}
