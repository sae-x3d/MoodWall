import { doc, getDoc, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';

type Entry = { value: DocumentData | undefined; at: number };
const cache = new Map<string, Entry>();
const pending = new Map<string, Promise<DocumentData | undefined>>();
let generation = 0;

export function rememberProfile(id: string, value: DocumentData | undefined) {
  cache.set(id, { value, at: Date.now() });
}

export function clearProfileCache() {
  generation++;
  cache.clear();
  pending.clear();
}

export function readProfile(id: string): Promise<DocumentData | undefined> {
  const cached = cache.get(id);
  if (cached && Date.now() - cached.at < 60000) return Promise.resolve(cached.value);
  const running = pending.get(id);
  if (running) return running;
  const session = generation;
  const request = getDoc(doc(db, 'users', id)).then(snapshot => {
    if (session === generation) rememberProfile(id, snapshot.data());
    return snapshot.data();
  }).finally(() => {
    if (pending.get(id) === request) pending.delete(id);
  });
  pending.set(id, request);
  return request;
}
