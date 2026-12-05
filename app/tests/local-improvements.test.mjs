import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
import { ref, computed, watch } from 'vue';
const fake = values => new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); });
async function load(path, modules = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = new vm.SourceTextModule(source); await module.link(name => modules[name]); await module.evaluate(); return module.namespace;
}
test('le cadrage 4:3 reste dans la photo en portrait, paysage et aux limites de déplacement', async () => {
  const { coverCrop } = await load('../src/utils/crop.ts');
  for (const [width, height] of [[4000, 3000], [3000, 4000], [8000, 1000], [20, 30]]) {
    for (const zoom of [1, 1.5, 4]) for (const x of [-2, 0, 2]) for (const y of [-2, 0, 2]) {
      const c = coverCrop(width, height, zoom, x, y);
      assert.ok(c.x >= 0 && c.y >= 0 && c.width > 0 && c.height > 0);
      assert.ok(c.x + c.width <= width + 1e-8 && c.y + c.height <= height + 1e-8);
      assert.ok(Math.abs(c.width / c.height - 4 / 3) < 1e-8);
    }
  }
  assert.equal(coverCrop(4000, 3000, 2).width, 2000);
});
async function hiddenPostsFixture(thumbnail = async () => 'data:image/jpeg;base64,small', initial = {}) {
  const storage = new Map(Object.entries(initial)), records = new Map(), listeners = new Set(), user = ref({ uid: 'alice' });
  globalThis.localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  const path = (...parts) => parts.join('/');
  function emit(listener) {
    const prefix = listener.path + '/';
    const docs = [...records].filter(([key]) => key.startsWith(prefix) && !key.slice(prefix.length).includes('/'))
      .map(([key, data]) => ({ id: key.slice(prefix.length), data: () => data }));
    listener.next({ docs });
  }
  const firestore = {
    collection: (_db, ...parts) => path(...parts),
    query: reference => reference,
    orderBy: () => ({}),
    onSnapshot: (reference, next) => {
      const listener = { path: reference, next }; listeners.add(listener); emit(listener);
      return () => listeners.delete(listener);
    },
    doc: (base, ...parts) => path(...(typeof base === 'string' ? [base, ...parts] : parts)),
    setDoc: async (reference, data) => {
      records.set(reference, data);
      listeners.forEach(listener => emit(listener));
    },
    deleteDoc: async reference => {
      records.delete(reference);
      listeners.forEach(listener => emit(listener));
    },
    serverTimestamp: () => Date.now(),
  };
  const module = await load('../src/composables/useHiddenPosts.ts', {
    vue: fake({ computed, ref, watch }),
    'firebase/firestore': fake(firestore),
    '../services/auth': fake({ utilisateurConnecte: user, messageErreur: error => String(error) }),
    '../services/firebase': fake({ db: {} }),
    '../utils/cover': fake({ coverThumbnail: thumbnail }),
  });
  return { hidden: module.useHiddenPosts(), user, storage, records };
}
test('masquer persiste le titre et la miniature dans le document Firestore du compte puis restaure', async () => {
  const { hidden, records } = await hiddenPostsFixture();
  await hidden.hidePost({ id: 'p', user_id: 'alice', title: 'Un moment', cover: 'original', content: 'Texte privé inutile ici' });
  assert.equal(hidden.hiddenIds.value.has('p'), true); assert.equal(hidden.hiddenPosts.value.length, 1);
  assert.deepEqual(Object.keys(hidden.hiddenPosts.value[0]).sort(), ['cover', 'id', 'title']);
  const [key, data] = [...records][0];
  assert.equal(key, 'users/alice/hiddenPosts/p'); assert.ok(!JSON.stringify(data).includes('Texte privé'));
  await hidden.restorePost('p'); assert.equal(hidden.hiddenIds.value.has('p'), false);
});
test('les publications masquées Firestore sont séparées par compte et survivent à la reconnexion', async () => {
  const { hidden, user } = await hiddenPostsFixture();
  await hidden.hidePost({ id: 'p', user_id: 'alice', title: 'Un moment' });
  user.value = { uid: 'bob' }; assert.equal(hidden.hiddenPosts.value.length, 0);
  user.value = { uid: 'alice' }; assert.equal(hidden.hiddenIds.value.has('p'), true);
  user.value = null; assert.equal(hidden.hiddenPosts.value.length, 0);
});
test('les anciens masquages locaux sont migrés vers Firestore sans toucher aux autres données', async () => {
  const localKey = 'moodwall:account:alice';
  const { hidden, storage, records } = await hiddenPostsFixture(undefined, { [localKey]: JSON.stringify({
    bookmarks: ['saved'], hiddenPosts: [{ id: 'old', title: 'Ancien', cover: '' }],
  }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(records.has('users/alice/hiddenPosts/old'), true);
  assert.deepEqual(JSON.parse(storage.get(localKey)), { bookmarks: ['saved'] });
  assert.equal(hidden.hiddenIds.value.has('old'), true);
});
test('une miniature en préparation ne peut pas passer au compte suivant', async () => {
  let release; const { hidden, user, records } = await hiddenPostsFixture(() => new Promise(resolve => { release = resolve; }));
  const pending = hidden.hidePost({ id: 'p', user_id: 'alice', title: 'Un moment' });
  user.value = { uid: 'bob' }; release('data:image/jpeg;base64,small');
  assert.equal(await pending, false); assert.equal(records.size, 0);
});

async function hiddenActionsFixture() {
  const user = ref({ uid: 'alice' }), offline = ref(false), calls = [], prompts = [], statusCalls = []; let decide;
  const module = await load('../src/composables/useHiddenPostActions.ts', {
    vue: fake({ ref }), '../services/auth': fake({ utilisateurConnecte: user, messageErreur: error => String(error) }),
    './useFeedback': fake({ useFeedback: () => ({ confirmer: (...args) => { prompts.push(args); return new Promise(resolve => { decide = resolve; }); }, toast: async () => {} }) }),
    './useHiddenPosts': fake({ useHiddenPosts: () => ({ hidePost: async post => { calls.push(['hide', post.id]); return true; }, restorePost: id => { calls.push(['restore', id]); } }) }),
    './useConnectivity': fake({ useConnectivity: () => ({ offline }), reportConnectionFailure: () => false }),
    './useOperationStatus': fake({
      startOperation: label => statusCalls.push(['start', label]),
      completeOperation: async label => statusCalls.push(['complete', label]),
      cancelOperation: () => statusCalls.push(['cancel']),
    }),
  });
  return { actions: module.useHiddenPostActions(), user, offline, calls, prompts, statusCalls, decide: value => decide(value) };
}
test('masquer et réafficher attendent la confirmation et Annuler ne change rien', async () => {
  const f = await hiddenActionsFixture();
  const hide = f.actions.hideWithConfirmation({ id: 'p', user_id: 'alice' });
  assert.equal(f.actions.pending.value, true); assert.equal(f.calls.length, 0);
  f.decide(false); await hide; assert.equal(f.calls.length, 0); assert.equal(f.actions.pending.value, false);
  const approved = f.actions.hideWithConfirmation({ id: 'p', user_id: 'alice' }); f.decide(true); await approved;
  assert.deepEqual(f.calls, [['hide', 'p']]);
  assert.deepEqual(f.statusCalls, [['start', 'Masquage de la publication…'], ['complete', 'Publication masquée.']]);
  const restore = f.actions.restoreHidden('p'); assert.deepEqual(f.calls, [['hide', 'p']]); f.decide(false); await restore;
  assert.deepEqual(f.calls, [['hide', 'p']]);
  const restored = f.actions.restoreHidden('p'); f.decide(true); await restored;
  assert.deepEqual(f.calls, [['hide', 'p'], ['restore', 'p']]);
  assert.deepEqual(f.statusCalls.slice(2), [['start', 'Réaffichage de la publication…'], ['complete', 'Publication réaffichée.']]);
  assert.equal(f.prompts[0][2], 'Masquer'); assert.equal(f.prompts[2][2], 'Réafficher');
});
test('une confirmation ne passe pas au compte suivant et les doubles appuis sont ignorés', async () => {
  const f = await hiddenActionsFixture();
  const pending = f.actions.restoreHidden('p'); await f.actions.restoreHidden('p');
  assert.equal(f.prompts.length, 1);
  f.user.value = { uid: 'bob' }; f.decide(true); await pending;
  assert.equal(f.calls.length, 0); assert.equal(f.actions.pending.value, false);
});
test('les masquages Firestore sont refusés quand le réseau est hors connexion', async () => {
  const f = await hiddenActionsFixture(); f.offline.value = true;
  const pending = f.actions.hideWithConfirmation({ id: 'p', user_id: 'alice' });
  f.decide(true); await pending;
  assert.equal(f.calls.length, 0); assert.equal(f.actions.pending.value, false);
});

test('les actions réseau sont refusées hors ligne, mais les lectures en cache restent permises', async () => {
  const notices = [], offline = ref(true);
  const module = await load('../src/composables/useAction.ts', {
    vue: fake({ ref }),
    '../services/auth': fake({ messageErreur: error => error.message }),
    './useFeedback': fake({ useFeedback: () => ({ toast: async message => notices.push(message) }) }),
    './useConnectivity': fake({ useConnectivity: () => ({ offline }), reportConnectionFailure: () => {} }),
  });
  const action = module.useAction(); let calls = 0;
  assert.equal(await action.run(async () => { calls++; }), false);
  assert.equal(calls, 0); assert.match(notices[0], /hors connexion/);
  assert.equal(await action.run(async () => { calls++; }, undefined, false), true);
  assert.equal(calls, 1);
});
