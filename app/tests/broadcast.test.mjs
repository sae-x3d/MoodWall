import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
const fake = values => new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); });
async function load(path, modules = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = new vm.SourceTextModule(source); await module.link(name => modules[name]); await module.evaluate(); return module.namespace;
}
async function fixture() {
  const records = new Map(), removed = Symbol('removed');
  const write = (ref, data) => {
    const next = { ...records.get(ref.path), ...data };
    for (const key of Object.keys(next)) if (next[key] === removed) delete next[key];
    records.set(ref.path, next);
  };
  const ref = (kind, id) => ({ path: kind + '/' + id, id });
  const timestamp = { toMillis: () => Date.now() };
  const mentions = await load('../src/utils/mentions.ts');
  const sdk = fake({ doc: (_, kind, id) => ref(kind, id), serverTimestamp: () => timestamp, deleteField: () => removed,
    setDoc: async (ref, data) => write(ref, data), updateDoc: async (ref, data) => write(ref, data),
    runTransaction: async (_, callback) => {
      const pending = [];
      await callback({ get: async ref => ({ exists: () => records.has(ref.path), data: () => records.get(ref.path) }),
        set: (ref, data) => pending.push([ref, data]), update: (ref, data) => pending.push([ref, data]) });
      for (const [ref, data] of pending) write(ref, data);
    } });
  const { writeMentionedContent } = await load('../src/services/broadcast.ts', {
    'firebase/firestore': sdk, './firebase': fake({ auth: { currentUser: { uid: 'alice' } }, db: {} }), '../utils/mentions': fake({ ...mentions })
  });
  return { records, ref, timestamp, writeMentionedContent };
}
test('premier envoi global puis quota partagé : le commentaire est envoyé sans tag global', async () => {
  const f = await fixture();
  await f.writeMentionedContent('posts', f.ref('posts', 'first'), { content: '@tout le monde' });
  const quota = f.records.get('broadcastLimits/alice');
  assert.equal(f.records.get('posts/first').mentionEveryone, true);
  const mentions = [{ user_id: 'bob', name: 'Bob' }];
  await f.writeMentionedContent('comments', f.ref('comments', 'second'), { content: '@Bob et @tout le monde', mentions });
  const saved = f.records.get('comments/second');
  assert.equal(saved.content, '@Bob et @tout le monde'); assert.equal(saved.mentionEveryone, false);
  assert.equal('everyoneAt' in saved, false); assert.deepEqual(saved.mentions, mentions);
  assert.equal(f.records.get('broadcastLimits/alice'), quota);
});
test('une édition ajoutant la mention quand le quota est utilisé reste envoyable', async () => {
  const f = await fixture(); f.records.set('broadcastLimits/alice', { used_at: f.timestamp });
  const previous = { content: 'Bonjour' }; f.records.set('posts/edit', previous);
  await f.writeMentionedContent('posts', f.ref('posts', 'edit'), { content: 'Bonjour @tout le monde' }, previous);
  assert.equal(f.records.get('posts/edit').mentionEveryone, false);
  assert.equal('everyoneAt' in f.records.get('posts/edit'), false);
});
test('une mention convertie en texte reste simple après édition même avec un quota disponible', async () => {
  const f = await fixture(); const previous = { content: '@tout le monde', mentionEveryone: false }; f.records.set('posts/edit', previous);
  await f.writeMentionedContent('posts', f.ref('posts', 'edit'), { content: '@tout le monde !' }, previous);
  assert.equal(f.records.get('posts/edit').mentionEveryone, false); assert.equal(f.records.has('broadcastLimits/alice'), false);
});
test('éditer une vraie mention conserve son horodatage sans consommer de quota', async () => {
  const f = await fixture(); const previous = { content: '@tout le monde', mentionEveryone: true, everyoneAt: f.timestamp }; f.records.set('posts/edit', previous);
  await f.writeMentionedContent('posts', f.ref('posts', 'edit'), { content: '@tout le monde !' }, previous);
  assert.equal(f.records.get('posts/edit').everyoneAt, f.timestamp); assert.equal(f.records.get('posts/edit').mentionEveryone, true);
  assert.equal(f.records.has('broadcastLimits/alice'), false);
});
