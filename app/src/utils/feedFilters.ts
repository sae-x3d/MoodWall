import type { Entree } from '../types/moodwall';
const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr');
export function filterFeed(rows: Entree[], text: string, mood = '', tag = '') {
  const hashtags = [...text.matchAll(/(?:^|\s)#([\p{L}\p{N}_]+)/gu)].map(match => normalize(match[1]!));
  const search = normalize(text.replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ').trim());
  const hashtag = normalize(tag.trim().replace(/^#/, ''));
  return rows.filter(post => hashtags.every(value => post.hashtags?.some(hashtag => normalize(hashtag) === value))
    && (!mood || post.mood === mood)
    && (!hashtag || post.hashtags?.some(value => normalize(value) === hashtag))
    && (!search || normalize([post.title, post.content, post.auteur, ...(post.hashtags || [])].join(' ')).includes(search)));
}
