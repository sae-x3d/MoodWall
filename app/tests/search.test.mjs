import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
import { ref, watch, nextTick } from 'vue';
function fake(values) { return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }); }
async function load(path, modules = {}) {
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = new vm.SourceTextModule(code); await module.link(name => modules[name]); await module.evaluate(); return module;
}
test('mots, accents, débuts de mots, auteur et hashtags, tous les termes requis', async () => {
  const { namespace: search } = await load('../src/utils/searchTokens.ts');
  const post = { title: 'Une journée à la plage', content: 'Grand soleil', auteur: 'Émilie', hashtags: ['été'] };
  for (const query of ['journee', 'plag soleil', 'emil #été']) assert.equal(search.matchesSearch(post, search.parseSearch(query)), true, query);
  assert.equal(search.matchesSearch(post, search.parseSearch('plage neige')), false);
  assert.equal(search.matchesSearch({ ...post, supprime: true }, ['plage']), false);
  assert.equal(search.buildSearchTokens({ title: 'x'.repeat(100), content: 'soleil '.repeat(1000) }).length < 4000, true);
});
test('recherche serveur filtrée, 20 candidats maximum, curseur et validation avant toute lecture', async () => {
  const tokens = await load('../src/utils/searchTokens.ts');
  const requests = [], cursor = { id: 'last' };
  const rows = [ { id: 'match', title: 'Plage soleil' }, { id: 'other', title: 'Plage neige' }, { id: 'deleted', title: 'Plage soleil', supprime: true } ];
  const firestore = fake({ collection: () => 'posts', query: (collection, ...constraints) => ({ collection, constraints }), where: (...args) => ['where', ...args], orderBy: (...args) => ['orderBy', ...args], limit: n => ['limit', n], startAfter: value => ['after', value], getDocs: async query => { requests.push(query); return { size: 20, docs: rows.map(row => ({ id: row.id, data: () => row })) }; } });
  const { namespace: search } = await load('../src/services/search.ts', { 'firebase/firestore': firestore, './firebase': fake({ db: {} }), '../utils/searchTokens': tokens });
  assert.equal(requests.length, 0);
  const page = await search.searchPosts('plage soleil', cursor);
  assert.deepEqual(page.posts.map(row => row.id), ['match']);
  assert.deepEqual(requests[0].constraints, [['where', 'searchTokens', 'array-contains', 'plage'], ['orderBy', 'created_at', 'desc'], ['after', cursor], ['limit', 20]]);
  assert.equal(page.hasMore, true);
  await assert.rejects(search.searchPosts('a'));
  await assert.rejects(search.searchPosts('un deux trois quatre cinq six sept huit neuf'));
  assert.equal(requests.length, 1);
});
test('historique local, dédoublonné et isolé par compte, effacement persistant', async () => {
  const tokens = await load('../src/utils/searchTokens.ts');
  const storage = new Map(); globalThis.localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  const user = ref({ uid: 'alice' });
  const { namespace } = await load('../src/composables/useSearchHistory.ts', { vue: fake({ ref, watch }), '@capacitor/preferences': fake({ Preferences: {} }), '@capacitor/core': fake({ Capacitor: { isNativePlatform: () => false } }), '../services/auth': fake({ utilisateurConnecte: user }), '../utils/searchTokens': tokens });
  const history = namespace.useSearchHistory(); history.remember('Été'); history.remember('ete');
  assert.deepEqual([...history.history.value], ['ete']);
  user.value = { uid: 'bob' }; await nextTick(); assert.equal(history.history.value.length, 0);
  user.value = { uid: 'alice' }; await nextTick(); assert.equal(history.history.value[0], 'ete');
  history.clear(); user.value = null; user.value = { uid: 'alice' }; await nextTick(); assert.equal(history.history.value.length, 0);
});
