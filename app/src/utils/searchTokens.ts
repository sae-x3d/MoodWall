import type { Entree } from '../types/moodwall';

export const normalizeSearch = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');

export function parseSearch(value: string): string[] {
  return [...new Set((normalizeSearch(value).match(/#[\p{L}\p{N}_]+|[\p{L}\p{N}_]+/gu) || [])
    .filter(word => word.replace(/^#/, '').length >= 2))];
}

export function buildSearchTokens(post: Pick<Entree, 'title' | 'content' | 'auteur' | 'hashtags'>): string[] {
  const tokens = new Set<string>();
  const words = parseSearch([post.title, post.auteur, ...(post.hashtags || []), post.content].filter(Boolean).join(' ')).slice(0, 300);
  for (const word of words) {
    tokens.add(word.slice(0, 80));
    for (let length = 2; length <= Math.min(12, word.length); length++) tokens.add(word.slice(0, length));
  }
  for (const tag of post.hashtags || []) tokens.add('#' + normalizeSearch(tag));
  return [...tokens].slice(0, 4000);
}

export function matchesSearch(post: Entree, terms: string[]) {
  if (post.supprime) return false;
  const tokens = new Set(buildSearchTokens(post));
  return terms.every(term => tokens.has(term));
}
