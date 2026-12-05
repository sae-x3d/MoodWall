import { computed, onUnmounted, ref, watch } from 'vue';
import { suivre, indexOwnPosts } from '../services/moodwall';
import type { Entree } from '../types/moodwall';
import { messageErreur, utilisateurConnecte } from '../services/auth';
import { reportConnectionFailure, useConnectivity } from './useConnectivity';
import { collection, doc, getDocsFromServer, onSnapshot, orderBy, query,
  limit, startAfter, where, waitForPendingWrites, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';

const PAGE_SIZE = 20;
const HORS_LIGNE = 'Tu es hors ligne. Vérifie ta connexion puis réessaie.';
const posts = ref(new Map<string, Entree>());
const timelineIds = ref(new Set<string>());
const comments = ref<Entree[]>([]), hearts = ref<Entree[]>([]);
const commentHeartSources = ref(new Map<string, Entree[]>());
const watchedCommentHearts = new Set<string>();
const { offline: isOffline, setOffline } = useConnectivity();
const loaded = ref(false), loadError = ref(''), refreshing = ref(false);
const loadingMore = ref(false), hasMore = ref(true), loadMoreError = ref('');
let cursor: QueryDocumentSnapshot | undefined;
let cursorReady = false, pagesRequested = false;
const version = ref(0);
let generation = 0, consommateurs = 0;
let stops: Array<() => void> = [];
const watchedPosts = new Set<string>(), watchedAuthors = new Set<string>();
const readyPosts = ref(new Set<string>()), readyAuthors = ref(new Set<string>());
let streamFailed = false;
let pendingRefresh: Promise<void> | undefined;
let pendingPage: Promise<void> | undefined;

function remember(rows: Entree[]) {
  const next = new Map(posts.value);
  for (const row of rows) {
    const previous = next.get(row.id);
    if (!previous || (row.updated_at?.toMillis() || 0) >= (previous.updated_at?.toMillis() || 0)) {
      next.set(row.id, row);
    }
  }
  posts.value = next;
  if (!navigator.onLine && next.size) loadError.value = '';
}
function arreter() {
  generation++;
  version.value = generation;
  stops.forEach(stop => stop());
  stops = [];
  watchedPosts.clear(); watchedAuthors.clear(); watchedCommentHearts.clear();
  commentHeartSources.value = new Map();
  readyPosts.value = new Set(); readyAuthors.value = new Set();
  pendingRefresh = undefined; pendingPage = undefined;
  refreshing.value = false; loadingMore.value = false; loadMoreError.value = '';
}
function fail(error: unknown) {
  const networkUnavailable = reportConnectionFailure(error);
  loadError.value = posts.value.size ? '' : networkUnavailable ? HORS_LIGNE : messageErreur(error);
}
function watchPost(id: string) {
  if (!id || !utilisateurConnecte.value || watchedPosts.has(id)) return;
  watchedPosts.add(id);
  const session = generation;
  stops.push(onSnapshot(doc(db, 'posts', id), snapshot => {
    if (session !== generation) return;
    if (snapshot.exists() || !snapshot.metadata.fromCache || !navigator.onLine) readyPosts.value = new Set([...readyPosts.value, id]);
    if (snapshot.exists()) remember([{ ...snapshot.data(), id: snapshot.id } as Entree]);
    else { const next = new Map(posts.value); next.delete(id); posts.value = next; }
  }, error => {
    if (session === generation) { watchedPosts.delete(id); fail(error); }
  }));
}
function watchCommentHearts(postId: string) {
  if (!postId || watchedCommentHearts.has(postId)) return;
  watchedCommentHearts.add(postId);
  const session = generation;
  stops.push(onSnapshot(query(collection(db, 'commentReactions'), where('post_id', '==', postId)), snapshot => {
    if (session !== generation) return;
    const next = new Map(commentHeartSources.value);
    next.set('post:' + postId, snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree));
    commentHeartSources.value = next;
  }, error => { if (session === generation) { watchedCommentHearts.delete(postId); streamFailed = true; fail(error); } }));
}
function watchAuthor(id: string, firstResponse?: () => void) {
  if (!id || !utilisateurConnecte.value || watchedAuthors.has(id)) return;
  watchedAuthors.add(id);
  const session = generation;
  stops.push(onSnapshot(query(collection(db, 'posts'), where('user_id', '==', id)), snapshot => {
    if (session !== generation) return;
    const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
    remember(rows);
    if (id === utilisateurConnecte.value?.uid) void indexOwnPosts(rows).catch(error => {
      console.warn('Indexation des anciens récits en attente.', (error as { code?: string }).code);
    });
    if (snapshot.size || !snapshot.metadata.fromCache || !navigator.onLine) readyAuthors.value = new Set([...readyAuthors.value, id]);
    firstResponse?.();
  }, error => {
    if (session === generation) { watchedAuthors.delete(id); streamFailed = true; fail(error); }
  }));
}
function demarrer(force = false) {
  if (stops.length && !force) return;
  arreter();
  if (!utilisateurConnecte.value) return;
  const session = generation;
  streamFailed = false;
  cursor = undefined; cursorReady = false; pagesRequested = false;
  hasMore.value = true;
  loadError.value = navigator.onLine ? '' : HORS_LIGNE;
  const received = new Set<string>();
  let initialHeadReady = false;
  let taggedPostIds = new Set<string>(), broadcastPostIds = new Set<string>();
  const done = (name: string) => { received.add(name); if (received.size === 7) loaded.value = true; };
  const error = (e: Error) => { if (session === generation) { streamFailed = true; fail(e); } };
  stops.push(onSnapshot(query(collection(db, 'posts'), orderBy('created_at', 'desc'), limit(PAGE_SIZE)), { includeMetadataChanges: true }, snapshot => {
    if (session !== generation) return;
    const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
    remember(rows);
    const ids = new Set(timelineIds.value);
    // Les récits des autres attendent une actualisation. L’éditeur actualise
    // aussi tout le fil de l’auteur après la réussite de sa publication.
    rows.filter(row => !initialHeadReady || row.user_id === utilisateurConnecte.value?.uid)
      .forEach(row => ids.add(row.id));
    timelineIds.value = ids;
    // Le premier curseur vient du serveur, pour ne pas sauter des documents absents du cache.
    if (!cursorReady && !snapshot.metadata.fromCache) {
      cursor = snapshot.docs.at(-1);
      cursorReady = true;
      hasMore.value = snapshot.size === PAGE_SIZE;
    }
    if (!initialHeadReady && !snapshot.metadata.fromCache) {
      if (!pagesRequested) hasMore.value = snapshot.size === PAGE_SIZE;
      initialHeadReady = true;
    }
    done('posts');
  }, error));
  stops.push(suivre('comments', rows => {
    if (session !== generation) return;
    comments.value = rows;
    const ownCommentIds = new Set(rows.filter(row => row.user_id === utilisateurConnecte.value?.uid).map(row => row.id));
    rows.filter(row => row.mentions?.some(person => person.user_id === utilisateurConnecte.value?.uid)
      || row.mentionEveryone || (row.parent_id && ownCommentIds.has(row.parent_id)))
      .forEach(row => { if (row.post_id) watchPost(row.post_id); });
    done('comments');
  }, error));
  stops.push(suivre('reactions', rows => {
    if (session !== generation) return;
    hearts.value = rows; done('hearts');
  }, error));
  stops.push(onSnapshot(query(collection(db, 'posts'), where('taggedUserIds', 'array-contains', utilisateurConnecte.value.uid)), snapshot => {
    if (session !== generation) return;
    const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
    const nextIds = new Set(rows.map(row => row.id));
    // Une identification retirée doit aussi disparaître des notifications.
    taggedPostIds.forEach(id => { if (!nextIds.has(id)) watchPost(id); });
    taggedPostIds = nextIds;
    remember(rows);
    done('tags');
  }, error));
  stops.push(onSnapshot(query(collection(db, 'commentReactions'), where('comment_author_id', '==', utilisateurConnecte.value.uid)), snapshot => {
    if (session !== generation) return;
    const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
    const next = new Map(commentHeartSources.value); next.set('own', rows); commentHeartSources.value = next;
    rows.forEach(row => { if (row.post_id) watchPost(row.post_id); });
    done('commentHearts');
  }, error));
  stops.push(onSnapshot(query(collection(db, 'posts'), where('mentionEveryone', '==', true)), snapshot => {
    if (session !== generation) return;
    const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
    const ids = new Set(rows.map(row => row.id));
    broadcastPostIds.forEach(id => { if (!ids.has(id)) watchPost(id); });
    broadcastPostIds = ids; remember(rows);
    done('broadcasts');
  }, error));
  watchAuthor(utilisateurConnecte.value.uid, () => done('own'));
}
function retry() { if (!navigator.onLine && posts.value.size) return; loaded.value = false; demarrer(true); }
function loadMore(): Promise<void> {
  if (pendingPage) return pendingPage;
  if (refreshing.value) return Promise.resolve();
  if (!hasMore.value) return Promise.resolve();
  if (!navigator.onLine) {
    loadMoreError.value = HORS_LIGNE;
    return Promise.resolve();
  }
  const session = generation;
  pagesRequested = true;
  loadingMore.value = true;
  loadMoreError.value = '';
  pendingPage = (async () => {
    try {
      // Le cache peut être prêt avant la confirmation du listener serveur.
      // Confirmer le premier lot au besoin, sans paginer depuis un cache incomplet.
      if (!cursorReady) {
        const head = await getDocsFromServer(query(collection(db, 'posts'), orderBy('created_at', 'desc'), limit(PAGE_SIZE)));
        if (session !== generation) return;
        const rows = head.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
        remember(rows);
        timelineIds.value = new Set([...timelineIds.value, ...rows.map(row => row.id)]);
        cursor = head.docs.at(-1);
        cursorReady = true;
        hasMore.value = head.size === PAGE_SIZE;
        if (!hasMore.value) return;
      }
      const constraints = [orderBy('created_at', 'desc'), ...(cursor ? [startAfter(cursor)] : []), limit(PAGE_SIZE)];
      const snapshot = await getDocsFromServer(query(collection(db, 'posts'), ...constraints));
      if (session !== generation) return;
      if (snapshot.metadata.fromCache) throw new Error(HORS_LIGNE);
      const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
      remember(rows);
      const ids = new Set(timelineIds.value);
      rows.forEach(row => ids.add(row.id));
      timelineIds.value = ids;
      cursor = snapshot.docs.at(-1) || cursor;
      hasMore.value = snapshot.size === PAGE_SIZE;
      loadError.value = '';
    } catch (e) { if (session === generation) loadMoreError.value = navigator.onLine ? messageErreur(e) : HORS_LIGNE; }
    finally { if (session === generation) { loadingMore.value = false; pendingPage = undefined; } }
  })();
  return pendingPage;
}
function refresh(): Promise<void> {
  if (!navigator.onLine && posts.value.size) return Promise.resolve();
  if (pendingRefresh) return pendingRefresh;
  const session = generation;
  refreshing.value = true;
  pendingRefresh = (async () => {
    try {
      if (!navigator.onLine) throw new Error(HORS_LIGNE);
      if (streamFailed || !stops.length) { retry(); return; }
      // Terminer la page en cours avant de remplacer le début du fil.
      await pendingPage;
      if (session !== generation) return;
      await waitForPendingWrites(db);
      if (session !== generation) return;
      const snapshot = await getDocsFromServer(query(collection(db, 'posts'), orderBy('created_at', 'desc'), limit(PAGE_SIZE)));
      if (session !== generation) return;
      const rows = snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Entree);
      remember(rows);
      timelineIds.value = new Set(rows.map(row => row.id));
      cursor = snapshot.docs.at(-1);
      cursorReady = true;
      pagesRequested = false;
      hasMore.value = snapshot.size === PAGE_SIZE;
      loadMoreError.value = '';
      loadError.value = '';
    } catch (e) { if (session === generation) fail(e); }
    finally { if (session === generation) { refreshing.value = false; pendingRefresh = undefined; } }
  })();
  return pendingRefresh;
}
watch(() => utilisateurConnecte.value?.uid, uid => {
  arreter();
  posts.value = new Map(); timelineIds.value = new Set();
  comments.value = []; hearts.value = [];
  loaded.value = false; loadError.value = '';
  if (uid && consommateurs) demarrer();
}, { flush: 'sync' });

function offline() { setOffline(true); loadError.value = posts.value.size ? '' : HORS_LIGNE; }
function online() {
  setOffline(false); loadMoreError.value = '';
  if (streamFailed || !stops.length) demarrer(true);
  else { loadError.value = ''; void refresh(); }
}
const feed = computed(() => [...posts.value.values()].filter(row => !row.supprime)
  .sort((a, b) => (b.created_at?.toMillis() || 0) - (a.created_at?.toMillis() || 0) || b.id.localeCompare(a.id)));
const timeline = computed(() => feed.value.filter(row => timelineIds.value.has(row.id)));
function indexByPost(rows: Entree[], key: 'post_id' | 'comment_id' = 'post_id') {
  const index = new Map<string, Entree[]>();
  for (const row of rows) {
    const id = row[key];
    if (!id) continue;
    const list = index.get(id) || [];
    list.push(row); index.set(id, list);
  }
  return index;
}
const reactions = computed(() => indexByPost(hearts.value));
const replies = computed(() => indexByPost(comments.value));
const commentHearts = computed(() => [...new Map([...commentHeartSources.value.values()].flat().map(row => [row.id, row])).values()]);
const commentHeartsByPost = computed(() => indexByPost(commentHearts.value));
const commentHeartsByComment = computed(() => indexByPost(commentHearts.value, 'comment_id'));
const EMPTY: Entree[] = [];
type Options = { postId?: () => string; authorId?: () => string; extraIds?: () => string[] };
export function useWall(options: Options = {}) {
  consommateurs++;
  demarrer();
  watch(() => [version.value, utilisateurConnecte.value?.uid, options.postId?.(), options.authorId?.(), options.extraIds?.()] as const,
    () => {
      if (options.postId) { watchPost(options.postId()); watchCommentHearts(options.postId()); }
      if (options.authorId) watchAuthor(options.authorId());
      options.extraIds?.().forEach(watchPost);
    }, { immediate: true });
  if (consommateurs === 1) { window.addEventListener('offline', offline); window.addEventListener('online', online); }
  onUnmounted(() => {
    consommateurs--;
    if (consommateurs) return;
    if (!utilisateurConnecte.value) arreter();
    window.removeEventListener('offline', offline); window.removeEventListener('online', online);
  });
  return {
    members: computed(() => [...new Map([...feed.value, ...comments.value].filter(row => row.auteur)
      .map(row => [row.user_id, { user_id: row.user_id, name: row.auteur! }])).values()]),
    feed, timeline,
    loaded: computed(() => (loaded.value || (isOffline.value && posts.value.size > 0))
      && (!options.postId || readyPosts.value.has(options.postId()))
      && (!options.authorId || readyAuthors.value.has(options.authorId()))
      && (!options.extraIds || options.extraIds().every(id => readyPosts.value.has(id)))),
    isOffline, loadError, retry, refresh, refreshing, loadMore, hasMore, loadingMore, loadMoreError,
    reactionsDuPost: (id: string) => reactions.value.get(id) ?? EMPTY,
    commentairesDuPost: (id: string) => replies.value.get(id) ?? EMPTY,
    nbCommentaires: (id: string) => replies.value.get(id)?.filter(row => !row.supprime).length ?? 0,
    reactionsCommentairesDuPost: (id: string) => commentHeartsByPost.value.get(id) ?? EMPTY,
    reactionsDuCommentaire: (id: string) => commentHeartsByComment.value.get(id) ?? EMPTY,
  };
}
