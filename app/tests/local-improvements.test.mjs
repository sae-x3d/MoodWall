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
async function accountFixture(thumbnail = async () => 'data:image/jpeg;base64,small') {
  const storage = new Map(), user = ref({ uid: 'alice' });
  globalThis.localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  const module = await load('../src/composables/useLocalAccount.ts', {
    vue: fake({ computed, ref, watch }), '../services/auth': fake({ utilisateurConnecte: user }), '../utils/cover': fake({ coverThumbnail: thumbnail })
  });
  return { local: module.useLocalAccount(), user, storage };
}
test('masquer stocke uniquement titre et miniature, puis restaurer enlève le masquage', async () => {
  const { local, storage } = await accountFixture();
  await local.hidePost({ id: 'p', title: 'Un moment', cover: 'original', content: 'Texte privé inutile ici' });
  assert.equal(local.hiddenIds.value.has('p'), true); assert.equal(local.hiddenPosts.value.length, 1);
  assert.deepEqual(Object.keys(local.hiddenPosts.value[0]).sort(), ['cover', 'id', 'title']);
  assert.ok(!storage.get('moodwall:account:alice').includes('Texte privé'));
  await local.hidePost({ id: 'p', title: 'Titre actualisé' }); assert.equal(local.hiddenPosts.value.length, 1);
  local.restorePost('p'); assert.equal(local.hiddenIds.value.has('p'), false);
});
test('les publications masquées restent séparées par compte et survivent à la reconnexion', async () => {
  const { local, user } = await accountFixture();
  await local.hidePost({ id: 'p', title: 'Un moment' });
  user.value = { uid: 'bob' }; assert.equal(local.hiddenPosts.value.length, 0);
  user.value = { uid: 'alice' }; assert.equal(local.hiddenIds.value.has('p'), true);
  user.value = null; assert.equal(local.hiddenPosts.value.length, 0);
});
test('une miniature en préparation ne peut pas passer au compte suivant', async () => {
  let release; const { local, user } = await accountFixture(() => new Promise(resolve => { release = resolve; }));
  const pending = local.hidePost({ id: 'p', title: 'Un moment' });
  user.value = { uid: 'bob' }; release('data:image/jpeg;base64,small');
  assert.equal(await pending, false); assert.equal(local.hiddenPosts.value.length, 0);
});

async function hiddenActionsFixture() {
  const user = ref({ uid: 'alice' }), calls = [], prompts = []; let decide;
  const module = await load('../src/composables/useHiddenPostActions.ts', {
    vue: fake({ ref }), '../services/auth': fake({ utilisateurConnecte: user }),
    './useFeedback': fake({ useFeedback: () => ({ confirmer: (...args) => { prompts.push(args); return new Promise(resolve => { decide = resolve; }); }, toast: async () => {} }) }),
    './useLocalAccount': fake({ useLocalAccount: () => ({ persistent: ref(true), hidePost: async post => { calls.push(['hide', post.id]); return true; }, restorePost: id => { calls.push(['restore', id]); } }) })
  });
  return { actions: module.useHiddenPostActions(), user, calls, prompts, decide: value => decide(value) };
}
test('masquer et réafficher attendent la confirmation et Annuler ne change rien', async () => {
  const f = await hiddenActionsFixture();
  const hide = f.actions.hideWithConfirmation({ id: 'p', user_id: 'alice' });
  assert.equal(f.actions.pending.value, true); assert.equal(f.calls.length, 0);
  f.decide(false); await hide; assert.equal(f.calls.length, 0); assert.equal(f.actions.pending.value, false);
  const approved = f.actions.hideWithConfirmation({ id: 'p', user_id: 'alice' }); f.decide(true); await approved;
  assert.deepEqual(f.calls, [['hide', 'p']]);
  const restore = f.actions.restoreHidden('p'); assert.deepEqual(f.calls, [['hide', 'p']]); f.decide(false); await restore;
  assert.deepEqual(f.calls, [['hide', 'p']]);
  const restored = f.actions.restoreHidden('p'); f.decide(true); await restored;
  assert.deepEqual(f.calls, [['hide', 'p'], ['restore', 'p']]);
  assert.equal(f.prompts[0][2], 'Masquer'); assert.equal(f.prompts[2][2], 'Réafficher');
});
test('une confirmation ne passe pas au compte suivant et les doubles appuis sont ignorés', async () => {
  const f = await hiddenActionsFixture();
  const pending = f.actions.restoreHidden('p'); await f.actions.restoreHidden('p');
  assert.equal(f.prompts.length, 1);
  f.user.value = { uid: 'bob' }; f.decide(true); await pending;
  assert.equal(f.calls.length, 0); assert.equal(f.actions.pending.value, false);
});
