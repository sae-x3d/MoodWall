import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
import { ref, computed, watch, nextTick } from 'vue';

const flush = async () => { await Promise.resolve(); await nextTick(); await Promise.resolve(); };
function fakeModule(values) {
  return new vm.SyntheticModule(Object.keys(values), function () {
    for (const [name, value] of Object.entries(values)) this.setExport(name, value);
  });
}
async function wallFixture({ cachedHead = false, holdServerHead = false, failPage = false, failRefresh = false } = {}) {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
  const events = {};
  globalThis.window = { addEventListener(name, callback) { events[name] = callback; }, removeEventListener() {} };
  const connection = ref(!navigator.onLine);
  const user = ref({ uid: 'alice' });
  const rows = Array.from({ length: 45 }, (_, i) => ({
    id: 'p' + (i + 1), user_id: 'friend', auteur: 'Ami', title: 'Récit',
    created_at: { toMillis: () => i + 1 }, updated_at: { toMillis: () => i + 1 },
  }));
  rows.push({ id: 'own-old', user_id: 'alice', title: 'Mon ancien récit',
    created_at: { toMillis: () => 0 }, updated_at: { toMillis: () => 0 } });
  const listeners = [], pageRequests = [];
  let pageFailed = false;
  const select = q => {
    if (q.id) {
      const value = rows.find(row => row.id === q.id);
      return { exists: () => !!value, data: () => value, id: q.id, metadata: { fromCache: false } };
    }
    let values = q.name === 'posts' ? [...rows] : [];
    for (const clause of q.constraints || []) {
      if (clause.type === 'where') values = values.filter(row => row[clause.field] === clause.value);
      if (clause.type === 'order') values.sort((a, b) => b.created_at.toMillis() - a.created_at.toMillis());
      if (clause.type === 'after') values = values.slice(values.findIndex(row => row.id === clause.cursor.id) + 1);
      if (clause.type === 'limit') values = values.slice(0, clause.count);
    }
    return { docs: values.map(row => ({ id: row.id, data: () => row })),
      size: values.length, metadata: { fromCache: false } };
  };
  const listen = (q, optionsOrCallback, receive) => {
    const options = typeof optionsOrCallback === 'function' ? {} : optionsOrCallback;
    const callback = typeof optionsOrCallback === 'function' ? optionsOrCallback : receive;
    const listener = { q, callback, options, stopped: false };
    listeners.push(listener);
    queueMicrotask(() => {
      if (listener.stopped) return;
      const isHead = q.constraints?.some(clause => clause.type === 'limit');
      const snapshot = select(q);
      callback(cachedHead && isHead ? { ...snapshot, metadata: { fromCache: true } } : snapshot);
      // Firestore n’émet la confirmation sans changement de données que si demandée.
      if (cachedHead && isHead && !holdServerHead && options.includeMetadataChanges) {
        queueMicrotask(() => { if (!listener.stopped) callback(snapshot); });
      }
    });
    return () => { listener.stopped = true; };
  };
  const firestore = fakeModule({
    collection: (_db, name) => ({ name }), doc: (_db, _name, id) => ({ id }),
    query: (source, ...constraints) => ({ ...source, constraints }),
    orderBy: field => ({ type: 'order', field }),
    where: (field, _op, value) => ({ type: 'where', field, value }),
    limit: count => ({ type: 'limit', count }),
    startAfter: cursor => ({ type: 'after', cursor }),
    onSnapshot: listen,
    getDocs: async q => { pageRequests.push(q); await Promise.resolve(); return select(q); },
    getDocsFromServer: async q => {
      pageRequests.push(q);
      await Promise.resolve();
      if (failRefresh && q.constraints.some(clause => clause.type === 'limit') && !q.constraints.some(clause => clause.type === 'after')) {
        throw Object.assign(new Error('Serveur indisponible'), { code: 'unavailable' });
      }
      if (failPage && !pageFailed && q.constraints.some(clause => clause.type === 'after')) {
        pageFailed = true;
        throw new Error('Serveur indisponible');
      }
      return select(q);
    },
    waitForPendingWrites: async () => {},
  });
  const modules = {
    vue: fakeModule({ computed, ref, watch, onUnmounted() {} }),
    './useConnectivity': fakeModule({
      useConnectivity: () => ({ offline: connection, setOffline: value => { connection.value = value; } }),
      reportConnectionFailure: error => {
        const code = error?.code;
        const unavailable = !navigator.onLine || ['unavailable', 'deadline-exceeded', 'network-request-failed'].includes(code || '');
        if (unavailable) connection.value = true;
        return unavailable;
      },
    }),
    '../services/auth': fakeModule({ utilisateurConnecte: user, messageErreur: error => error.message }),
    '../services/firebase': fakeModule({ db: {} }),
    '../services/moodwall': fakeModule({
      indexOwnPosts: async () => {},
      suivre: (name, callback) => listen({ name }, snapshot => callback(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })))),
    }),
    'firebase/firestore': firestore,
  };
  const source = ts.transpileModule(readFileSync(new URL('../src/composables/useWall.ts', import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = new vm.SourceTextModule(source);
  await module.link(name => modules[name]);
  await module.evaluate();
  const wall = module.namespace.useWall();
  await flush();
  return { events, wall, useWall: module.namespace.useWall, rows, listeners, pageRequests, user, select };
}

test('20 publications au départ, curseur stable, requêtes concurrentes mutualisées', async () => {
  const { wall, rows, listeners, pageRequests, select } = await wallFixture();
  assert.equal(wall.loaded.value, true);
  assert.equal(wall.timeline.value.length, 20);
  assert.equal(wall.feed.value.some(row => row.id === 'own-old'), true);
  const postQueries = listeners.filter(listener => listener.q.name === 'posts');
  assert.ok(postQueries.every(listener => listener.q.constraints.some(clause => clause.type === 'limit' || clause.type === 'where')));

  rows.push({ id: 'new', user_id: 'friend', created_at: { toMillis: () => 46 }, updated_at: { toMillis: () => 46 } });
  const head = listeners.find(listener => listener.q.constraints?.some(clause => clause.type === 'limit'));
  head.callback(select(head.q));
  await Promise.all([wall.loadMore(), wall.loadMore()]);
  assert.equal(pageRequests.length, 1);
  assert.equal(wall.timeline.value.length, 40);
  await wall.loadMore();
  assert.equal(wall.timeline.value.length, 46);
  assert.equal(new Set(wall.timeline.value.map(row => row.id)).size, 46);
  assert.equal(wall.hasMore.value, false);
});

test('ancien lien direct et ancienne publication d’un profil restent accessibles', async () => {
  const { wall, useWall, rows } = await wallFixture();
  rows.push({ id: 'old-link', user_id: 'bob', title: 'Ancien récit', created_at: { toMillis: () => -1 }, updated_at: { toMillis: () => -1 } });
  const detail = useWall({ postId: () => 'old-link' });
  assert.equal(detail.loaded.value, false);
  await flush();
  assert.equal(detail.loaded.value, true);
  assert.ok(detail.feed.value.some(row => row.id === 'old-link'));
  assert.equal(wall.timeline.value.some(row => row.id === 'old-link'), false);
  const member = useWall({ authorId: () => 'bob' });
  await flush();
  assert.equal(member.loaded.value, true);
  assert.ok(member.feed.value.some(row => row.user_id === 'bob'));
});

test('une réponse de pagination d’une ancienne session est ignorée', async () => {
  const { wall, user } = await wallFixture();
  const pending = wall.loadMore();
  user.value = null;
  await pending;
  await flush();
  assert.equal(wall.timeline.value.length, 0);
  assert.equal(wall.loaded.value, false);
});

test('filtres combinés, accents et hashtags exacts', async () => {
  const source = ts.transpileModule(readFileSync(new URL('../src/utils/feedFilters.ts', import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = new vm.SourceTextModule(source);
  await module.link(() => { throw new Error('Import inattendu'); });
  await module.evaluate();
  const rows = [
    { id: 'a', title: 'Été', mood: 'Joie', hashtags: ['amis'] },
    { id: 'b', title: 'Été', mood: 'Calme', hashtags: ['amis'] },
    { id: 'c', title: 'Été', mood: 'Joie', hashtags: ['amitié'] },
  ];
  assert.equal(module.namespace.filterFeed(rows, 'ete', 'Joie', '#amis').length, 1);
  assert.equal(module.namespace.filterFeed(rows, '', '', '').length, 3);
  assert.equal(module.namespace.filterFeed(rows, '#amis').length, 2);
  assert.equal(module.namespace.filterFeed(rows, 'ete #amis').length, 2);
});


test('cache initial puis confirmation serveur sans changement : Voir plus fonctionne', async () => {
  const { wall, pageRequests } = await wallFixture({ cachedHead: true });
  assert.equal(wall.timeline.value.length, 20);
  await wall.loadMore();
  assert.equal(wall.loadError.value, '');
  assert.equal(wall.timeline.value.length, 40);
  assert.equal(pageRequests.length, 1);
});

test('si le curseur serveur manque encore, le premier lot est confirmé avant de paginer', async () => {
  const { wall, pageRequests } = await wallFixture({ cachedHead: true, holdServerHead: true });
  await Promise.all([wall.loadMore(), wall.loadMore()]);
  assert.equal(wall.loadError.value, '');
  assert.equal(wall.timeline.value.length, 40);
  assert.equal(pageRequests.length, 2);
  assert.equal(pageRequests[0].constraints.some(clause => clause.type === 'after'), false);
  assert.equal(pageRequests[1].constraints.some(clause => clause.type === 'after'), true);
});

test('une erreur de pagination conserve le fil et autorise un nouvel essai', async () => {
  const { wall } = await wallFixture({ failPage: true });
  await wall.loadMore();
  assert.equal(wall.loadError.value, '');
  assert.equal(wall.loadMoreError.value, 'Serveur indisponible');
  assert.equal(wall.timeline.value.length, 20);
  assert.equal(wall.loadingMore.value, false);
  await wall.loadMore();
  assert.equal(wall.loadMoreError.value, '');
  assert.equal(wall.timeline.value.length, 40);
});

test('hors ligne, Voir plus conserve le fil et ne demande pas de se reconnecter au compte', async () => {
  const { wall, pageRequests } = await wallFixture();
  navigator.onLine = false;
  await wall.loadMore();
  assert.equal(wall.loadError.value, '');
  assert.match(wall.loadMoreError.value, /hors ligne/);
  assert.equal(wall.timeline.value.length, 20);
  assert.equal(pageRequests.length, 0);
});


test('une nouvelle publication d’un autre membre attend l’actualisation du fil', async () => {
  const { wall, rows, listeners, select, pageRequests } = await wallFixture();
  const initialIds = wall.timeline.value.map(post => post.id);
  rows.push({ id: 'friend-new', user_id: 'friend', title: 'Nouveau récit', created_at: { toMillis: () => 46 }, updated_at: { toMillis: () => 46 } });
  const head = listeners.find(listener => listener.q.constraints?.some(clause => clause.type === 'limit'));
  head.callback(select(head.q));
  assert.deepEqual(wall.timeline.value.map(post => post.id), initialIds);
  await Promise.all([wall.refresh(), wall.refresh()]);
  assert.equal(wall.timeline.value[0].id, 'friend-new');
  assert.equal(wall.timeline.value.length, 20);
  assert.equal(pageRequests.length, 1);
  assert.ok(pageRequests[0].constraints.some(clause => clause.type === 'limit' && clause.count === 20));
  await wall.loadMore();
  assert.equal(wall.timeline.value.length, 40);
  assert.equal(new Set(wall.timeline.value.map(post => post.id)).size, 40);
});

test('après publication, l’actualisation du fil de l’auteur récupère aussi les récits des autres', async () => {
  const { wall, rows, listeners, select, pageRequests } = await wallFixture();
  rows.push({ id: 'friend-new', user_id: 'friend', created_at: { toMillis: () => 46 }, updated_at: { toMillis: () => 46 } });
  rows.push({ id: 'own-new', user_id: 'alice', created_at: { toMillis: () => 47 }, updated_at: { toMillis: () => 47 } });
  const head = listeners.find(listener => listener.q.constraints?.some(clause => clause.type === 'limit'));
  head.callback(select(head.q));
  assert.equal(wall.timeline.value[0].id, 'own-new');
  assert.equal(wall.timeline.value.some(post => post.id === 'friend-new'), false);
  assert.equal(wall.timeline.value.length, 21);
  assert.equal(pageRequests.length, 0);
  await wall.refresh();
  assert.equal(wall.timeline.value[0].id, 'own-new');
  assert.equal(wall.timeline.value.some(post => post.id === 'friend-new'), true);
  assert.equal(wall.timeline.value.length, 20);
  assert.equal(pageRequests.length, 1);
});


test('perdre le réseau conserve le contenu, bloque les actualisations inutiles et rétablit la connexion', async () => {
  const { wall, events, pageRequests } = await wallFixture();
  const ids = wall.timeline.value.map(row => row.id);
  navigator.onLine = false; events.offline();
  assert.equal(wall.isOffline.value, true); assert.equal(wall.loaded.value, true); assert.equal(wall.loadError.value, '');
  await wall.refresh(); wall.retry();
  assert.equal(pageRequests.length, 0); assert.equal(wall.loaded.value, true);
  assert.deepEqual(wall.timeline.value.map(row => row.id), ids);
  await wall.loadMore(); assert.match(wall.loadMoreError.value, /hors ligne/);
  navigator.onLine = true; events.online();
  assert.equal(wall.isOffline.value, false); assert.equal(wall.loadMoreError.value, '');
  await wall.refresh();
  assert.deepEqual(wall.timeline.value.map(row => row.id), ids);
  assert.equal(pageRequests.length, 1);
});

test('une erreur réseau avec navigator.onLine actif conserve le cache et affiche le statut hors connexion', async () => {
  const { wall } = await wallFixture({ failRefresh: true });
  const cachedIds = wall.timeline.value.map(row => row.id);
  await wall.refresh();
  assert.equal(wall.isOffline.value, true);
  assert.equal(wall.loadError.value, '');
  assert.deepEqual(wall.timeline.value.map(row => row.id), cachedIds);
});
