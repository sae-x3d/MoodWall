import { computed, ref, watch } from 'vue';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { messageErreur, utilisateurConnecte } from '../services/auth';
import { db } from '../services/firebase';
import { coverThumbnail } from '../utils/cover';
import type { Entree } from '../types/moodwall';

export type HiddenPost = { id: string; title: string; cover: string };
const posts = ref<HiddenPost[]>([]);
const ready = ref(false), error = ref('');
let generation = 0, stop: (() => void) | undefined;
const migrating = new Set<string>();

function legacyPosts(uid: string): HiddenPost[] {
  try {
    const stored = JSON.parse(localStorage.getItem(`moodwall:account:${uid}`) || 'null');
    return Array.isArray(stored?.hiddenPosts) ? stored.hiddenPosts.filter((post: unknown): post is HiddenPost =>
      !!post && typeof post === 'object' && 'id' in post && typeof post.id === 'string'
        && 'title' in post && typeof post.title === 'string' && 'cover' in post && typeof post.cover === 'string')
      .map((post: HiddenPost) => ({ id: post.id, title: post.title.slice(0, 255), cover: post.cover.startsWith('data:image/jpeg;base64,') && post.cover.length <= 30000 ? post.cover : '' }))
    : [];
  } catch {
    return [];
  }
}

function clearLegacyPosts(uid: string) {
  try {
    const key = `moodwall:account:${uid}`;
    const stored = JSON.parse(localStorage.getItem(key) || 'null');
    if (stored && typeof stored === 'object' && Array.isArray(stored.hiddenPosts)) {
      delete stored.hiddenPosts;
      localStorage.setItem(key, JSON.stringify(stored));
    }
  } catch { /* La migration pourra être retentée lors d’une prochaine connexion. */ }
}

watch(() => utilisateurConnecte.value?.uid, uid => {
  const session = ++generation;
  stop?.(); stop = undefined;
  posts.value = []; ready.value = false; error.value = '';
  if (!uid) return;

  const legacy = legacyPosts(uid);
  const hiddenPosts = collection(db, 'users', uid, 'hiddenPosts');
  stop = onSnapshot(query(hiddenPosts, orderBy('created_at', 'desc')), snapshot => {
    if (session !== generation) return;
    const rows = snapshot.docs.map(row => {
      const data = row.data();
      return {
        id: row.id,
        title: typeof data.title === 'string' ? data.title.slice(0, 255) : 'Publication',
        cover: typeof data.cover === 'string' && data.cover.startsWith('data:image/jpeg;base64,') && data.cover.length <= 30000 ? data.cover : '',
      };
    });
    posts.value = rows; ready.value = true; error.value = '';
    const known = new Set(snapshot.docs.map(row => row.id));
    const missing = legacy.filter(post => !known.has(post.id));
    if (!missing.length && legacy.length) clearLegacyPosts(uid);
    else if (missing.length && !migrating.has(uid)) {
      migrating.add(uid);
      void (async () => {
        for (let index = 0; index < missing.length; index += 10) {
          await Promise.all(missing.slice(index, index + 10).map(post => setDoc(doc(hiddenPosts, post.id), {
            post_id: post.id, title: post.title, cover: post.cover, created_at: serverTimestamp(),
          })));
        }
      })().then(() => {
        if (session === generation) clearLegacyPosts(uid);
      }).catch(failure => {
        if (session === generation) error.value = messageErreur(failure);
      }).finally(() => migrating.delete(uid));
    }
  }, failure => {
    if (session !== generation) return;
    ready.value = true; error.value = messageErreur(failure);
  });
}, { immediate: true, flush: 'sync' });

export function useHiddenPosts() {
  return {
    hiddenPosts: computed(() => posts.value),
    hiddenIds: computed(() => new Set(posts.value.map(post => post.id))),
    ready, error,
    async hidePost(post: Pick<Entree, 'id'> & Partial<Entree>) {
      const uid = utilisateurConnecte.value?.uid;
      if (!uid) return false;
      const thumbnail = await coverThumbnail(post.cover || '');
      if (uid !== utilisateurConnecte.value?.uid) return false;
      await setDoc(doc(db, 'users', uid, 'hiddenPosts', post.id), {
        post_id: post.id, title: (post.title || 'Publication').slice(0, 255), cover: thumbnail, created_at: serverTimestamp(),
      });
      return true;
    },
    async restorePost(id: string) {
      const uid = utilisateurConnecte.value?.uid;
      if (!uid) return;
      await deleteDoc(doc(db, 'users', uid, 'hiddenPosts', id));
    },
  };
}
