import { collection, getDocs, query, where, orderBy, limit, startAfter, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase';
import { parseSearch, matchesSearch } from '../utils/searchTokens';
import type { Entree } from '../types/moodwall';

export async function searchPosts(text: string, cursor?: QueryDocumentSnapshot) {
  const terms = parseSearch(text);
  if (!terms.length) throw new Error('Écris au moins deux lettres ou chiffres.');
  if (text.length > 120 || terms.length > 8) throw new Error('Limite ta recherche à huit mots et 120 caractères.');
  const snapshot = await getDocs(query(collection(db, 'posts'),
    where('searchTokens', 'array-contains', terms[0]),
    orderBy('created_at', 'desc'),
    ...(cursor ? [startAfter(cursor)] : []), limit(20)));
  return {
    posts: snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree).filter(post => matchesSearch(post, terms)),
    cursor: snapshot.docs.at(-1),
    hasMore: snapshot.size === 20,
  };
}
