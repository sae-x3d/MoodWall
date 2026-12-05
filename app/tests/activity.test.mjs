import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';
import { computed, ref, watch, nextTick } from 'vue';
const fake = values => new vm.SyntheticModule(Object.keys(values), function () { for (const [name, value] of Object.entries(values)) this.setExport(name, value); });
async function load(path, modules = {}) {
  const source = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = new vm.SourceTextModule(source); await module.link(name => modules[name]); await module.evaluate(); return module.namespace;
}
const time = value => ({ toMillis: () => value });
const post = { id: 'p', user_id: 'alice', title: 'Un récit', created_at: time(1) };
const comment = (id, uid, date, extra = {}) => ({ id, user_id: uid, auteur: uid, post_id: 'p', content: id, created_at: time(date), ...extra });
const settle = async () => { for (let n = 0; n < 30; n++) await Promise.resolve(); await nextTick(); };

test('1000 commentaires : une seule notification, personnes distinctes, dernière cible et remontée', async () => {
  const { buildActivities } = await load('../src/utils/activities.ts');
  const rows = Array.from({ length: 1000 }, (_, n) => comment('c' + n, 'u' + n % 7, n + 2));
  const activities = buildActivities([post], 'alice', () => rows, () => [comment('like', 'bob', 2000)]);
  assert.equal(activities.length, 2);
  const group = activities.find(item => item.type === 'comment');
  assert.equal(group.eventCount, 1000); assert.equal(group.actorCount, 7); assert.equal(group.commentId, 'c999');
  assert.equal(group.actorsLabel, 'u5 et 6 autres personnes');
  assert.equal(activities[0].type, 'heart');
  rows.push(comment('latest', 'bob', 3000));
  const next = buildActivities([post], 'alice', () => rows, () => [comment('like', 'bob', 2000)]);
  assert.equal(next[0].id, group.id); assert.equal(next[0].commentId, 'latest'); assert.equal(next.length, 2);
});

test('mention, commentaire, réponse, identification et like de commentaire restent distincts', async () => {
  const { buildActivities } = await load('../src/utils/activities.ts');
  const tagged = { id: 'tagged', user_id: 'bob', auteur: 'Bob', title: 'Ensemble', created_at: time(1), taggedAt: { alice: time(25) }, taggedPeople: [{ user_id: 'alice', name: 'Alice' }] };
  const comments = [comment('parent', 'alice', 2), comment('reply', 'bob', 4, { parent_id: 'parent', mentions: [{ user_id: 'alice', name: 'Alice' }] })];
  const items = buildActivities([post, tagged], 'alice', id => id === 'p' ? comments : [], () => [], () => [comment('heart', 'charlie', 5, { comment_id: 'parent' })]);
  assert.deepEqual(items.map(item => item.type).sort(), ['comment', 'commentHeart', 'mention', 'reply', 'tag'].sort());
  assert.equal(items.find(item => item.type === 'comment').commentId, 'reply');
  assert.equal(items.find(item => item.type === 'reply').commentId, 'reply');
  assert.equal(items.find(item => item.type === 'commentHeart').commentId, 'parent');
  assert.equal(items[0].type, 'tag'); assert.equal(items[0].time, 25);
  const own = buildActivities([post], 'alice', () => [comment('self', 'alice', 9), comment('deleted', 'bob', 10, { supprime: true })], () => []);
  assert.equal(own.length, 0);
});

test('arbre : une réponse profonde reste avant la branche suivante, sans perte après suppression', async () => {
  const { commentTree } = await load('../src/utils/commentTree.ts');
  const rows = [comment('root', 'alice', 1), comment('a', 'bob', 2, { parent_id: 'root', supprime: true }), comment('b', 'bob', 3, { parent_id: 'root' }), comment('deep', 'bob', 4, { parent_id: 'a' }), comment('deeper', 'bob', 5, { parent_id: 'deep' })];
  assert.deepEqual(commentTree(rows).map(row => [row.id, row.depth]), [['root', 0], ['a', 1], ['deep', 2], ['deeper', 3], ['b', 1]]);
  const broken = commentTree([comment('orphan', 'bob', 1, { parent_id: 'missing' }), comment('cycleA', 'bob', 2, { parent_id: 'cycleB' }), comment('cycleB', 'bob', 3, { parent_id: 'cycleA' })]);
  assert.equal(broken.length, 3); assert.equal(new Set(broken.map(row => row.id)).size, 3);
  const deleted = commentTree([comment('alone', 'bob', 1, { supprime: true }), comment('parent', 'bob', 2, { supprime: true }), comment('reply', 'alice', 3, { parent_id: 'parent' })]);
  assert.deepEqual(deleted.map(row => [row.id, row.supprime]), [['parent', true], ['reply', undefined]]);
  const deep = Array.from({ length: 10000 }, (_, n) => comment('d' + n, 'bob', n, n ? { parent_id: 'd' + (n - 1) } : {}));
  assert.equal(commentTree(deep).at(-1).depth, 9999);
});

async function readFixture({ native = false, initial = {} } = {}) {
  const storage = new Map(Object.entries(initial)), prefs = new Map(); let blocked = false, release;
  globalThis.localStorage = { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
  const user = ref({ uid: 'alice' });
  const Preferences = { get: async ({ key }) => ({ value: prefs.get(key) || null }), set: async ({ key, value }) => { if (blocked) { blocked = false; await new Promise(resolve => release = resolve); } prefs.set(key, value); } };
  const { useActivityRead } = await load('../src/composables/useActivityRead.ts', { vue: fake({ ref, watch }), '@capacitor/preferences': fake({ Preferences }), '@capacitor/core': fake({ Capacitor: { isNativePlatform: () => native } }), '../services/auth': fake({ utilisateurConnecte: user }) });
  const read = useActivityRead(); await settle();
  return { read, user, storage, prefs, block: () => { blocked = true; }, release: () => release() };
}
const item = (events, id = 'group:comment:p') => ({ id, events: events.map(([id, time]) => ({ id, time })), time: Math.max(...events.map(([, time]) => time)) });

test('une notification regroupée lue redevient non lue au nouvel événement, y compris à la même date', async () => {
  const { read } = await readFixture();
  const first = item([['comment:a', 10]]), next = item([['comment:a', 10], ['comment:b', 10]]);
  assert.equal(read.isActivityUnread(first), true); read.markActivityRead(first);
  assert.equal(read.isActivityUnread(first), false); assert.equal(read.isActivityUnread(next), true);
  read.markActivityRead(next); assert.equal(read.isActivityUnread(next), false);
  const older = item([['comment:old', 5]]); assert.equal(read.isActivityUnread(older), false);
  read.hideActivity(next); assert.equal(read.isActivityHidden(next), true);
  const latest = item([['comment:a', 10], ['comment:new', 20]]);
  assert.equal(read.isActivityHidden(latest), false); assert.equal(read.isActivityUnread(latest), true);
  read.hideActivity(latest); read.restoreActivity(latest.id); assert.equal(read.isActivityHidden(latest), false);
  read.markAllActivityRead(20); assert.equal(read.isActivityUnread(latest), false);
  assert.equal(read.isActivityUnread(item([['comment:newer', 21]])), true);
});

test('lecture historique migrée, conservation entre comptes et écriture Android en cours', async () => {
  const { read, user, block, release, prefs } = await readFixture({ native: true, initial: { 'moodwall:activity:alice': JSON.stringify({ activityReadAt: 0, readActivities: ['comment:a'], hiddenActivities: ['heart:h'] }) } });
  const a = item([['comment:a', 10]]); assert.equal(read.isActivityUnread(a), false);
  assert.equal(read.isActivityHidden(item([['heart:h', 10]], 'group:heart:p')), true);
  user.value = { uid: 'bob' }; await settle(); assert.equal(read.isActivityUnread(a), false);
  assert.equal(read.isActivityUnread(item([['comment:future', Date.now() + 1000]])), true);
  user.value = { uid: 'alice' }; await settle(); assert.equal(read.isActivityUnread(a), false);
  const next = item([['comment:b', 20]]); block(); read.markActivityRead(next); await settle();
  user.value = null; user.value = { uid: 'bob' }; user.value = { uid: 'alice' };
  assert.equal(read.readStateReady.value, false); release(); await settle();
  assert.equal(read.isActivityUnread(next), false);
  assert.ok(JSON.parse(prefs.get('moodwall:activity:alice')).activityReadAt > next.time);
  assert.equal(JSON.parse(prefs.get('moodwall:activity:alice')).readGroups[next.id], undefined);
  assert.equal(JSON.parse(prefs.get('moodwall:activity:bob')).readGroups[next.id], undefined);
});


test('ancienne mention lue : migration dans le groupe commentaire sans lire les nouvelles mentions', async () => {
  const { buildActivities } = await load('../src/utils/activities.ts');
  const { read } = await readFixture({ initial: { 'moodwall:activity:alice': JSON.stringify({ readActivities: ['mention:old'] }) } });
  const rows = [comment('old', 'bob', 10, { mentions: [{ user_id: 'alice', name: 'Alice' }] })];
  const items = buildActivities([post], 'alice', () => rows, () => []);
  assert.ok(items.every(item => !read.isActivityUnread(item)));
  rows.push(comment('new', 'bob', 20, { mentions: [{ user_id: 'alice', name: 'Alice' }] }));
  const next = buildActivities([post], 'alice', () => rows, () => []);
  const group = next.find(item => item.type === 'comment'); read.markActivityRead(group);
  assert.equal(read.isActivityUnread(next.find(item => item.id === 'mention:new')), true);
});

test('réponses au même commentaire : un groupe, personnes distinctes et dernière réponse', async () => {
  const { buildActivities } = await load('../src/utils/activities.ts');
  const rows = [comment('parent', 'alice', 1), comment('a', 'bob', 2, { parent_id: 'parent' }), comment('b', 'charlie', 3, { parent_id: 'parent' }), comment('c', 'bob', 4, { parent_id: 'parent' })];
  const replies = buildActivities([post], 'alice', () => rows, () => []).filter(item => item.type === 'reply');
  assert.equal(replies.length, 1); assert.equal(replies[0].actorCount, 2); assert.equal(replies[0].eventCount, 3);
  assert.equal(replies[0].commentId, 'c'); assert.equal(replies[0].actorsLabel, 'bob et 1 autre personne');
  assert.equal(replies[0].action, 'ont répondu à ton commentaire sur');
  const { read } = await readFixture({ initial: { 'moodwall:activity:alice': JSON.stringify({ readGroups: { 'reply:a': { time: 2, ids: ['reply:a'] }, 'reply:b': { time: 3, ids: ['reply:b'] }, 'reply:c': { time: 4, ids: ['reply:c'] } } }) } });
  assert.equal(read.isActivityUnread(replies[0]), false);
});

test('un commentaire et tous ses descendants partagent une branche/carte', async () => {
  const { commentTree, commentBranches } = await load('../src/utils/commentTree.ts');
  const rows = [comment('a', 'alice', 1), comment('b', 'bob', 2), comment('a1', 'bob', 3, { parent_id: 'a' }), comment('a2', 'alice', 4, { parent_id: 'a1' })];
  const branches = commentBranches(commentTree(rows));
  assert.deepEqual(branches.map(branch => branch.comments.map(row => row.id)), [['a', 'a1', 'a2'], ['b']]);
});

test('mentions globales : token délimité, rendu sans faux profil et jour commun UTC+3', async () => {
  const { hasEveryoneMention, mentionParts, activeMentions, broadcastDay } = await load('../src/utils/mentions.ts');
  for (const text of ['@tout le monde', 'Salut @tout le monde !', '\n@TOUT LE MONDE\n']) assert.equal(hasEveryoneMention(text), true);
  for (const text of ['mail@tout le monde', '@tout le mondex', '@tout le']) assert.equal(hasEveryoneMention(text), false);
  const parts = mentionParts('Salut @Bob et @tout le monde !', [{ user_id: 'bob', name: 'Bob' }]);
  assert.ok(parts.some(part => part.everyone && !part.user_id));
  assert.deepEqual(activeMentions('@Bob et @tout le monde', [{ user_id: 'bob', name: 'Bob' }]), [{ user_id: 'bob', name: 'Bob' }]);
  assert.equal(broadcastDay(Date.UTC(2026, 11, 4, 21)), broadcastDay(Date.UTC(2026, 11, 4, 20, 59, 59, 999)) + 1);
});

test('tout le monde atteint les membres existants, sans notifier l’auteur ni les futurs inscrits', async () => {
  const { buildActivities } = await load('../src/utils/activities.ts');
  const global = { ...post, mentionEveryone: true, everyoneAt: time(10) };
  const rows = [comment('all', 'bob', 2, { mentionEveryone: true, everyoneAt: time(11) })];
  const existing = buildActivities([global], 'charlie', () => rows, () => [], () => [], 5);
  assert.deepEqual(existing.map(item => item.type).sort(), ['mention', 'tag']);
  const future = buildActivities([global], 'future', () => rows, () => [], () => [], 12); assert.equal(future.length, 0);
  const author = buildActivities([global], 'alice', () => [], () => []); assert.equal(author.length, 0);
});


async function commentPagesFixture() {
  const tree = await load('../src/utils/commentTree.ts');
  const rows = [];
  for (let r = 0; r < 8; r++) {
    rows.push(comment('r' + r, 'alice', r));
    for (let n = 0; n < 12; n++) rows.push(comment('r' + r + '-c' + n, 'bob', n + 20, { parent_id: 'r' + r }));
    rows.push(comment('r' + r + '-deep', 'alice', 50, { parent_id: 'r' + r + '-c10' }));
  }
  const thread = ref(tree.commentTree(rows));
  const { useCommentPages } = await load('../src/composables/useCommentPages.ts', {
    vue: fake({ ref, computed }), '../utils/commentTree': fake(Object.fromEntries(Object.keys(tree).map(key => [key, tree[key]]))),
  });
  return { pages: useCommentPages(thread), thread, rows, tree };
}

test('première réponse visible puis ajout et réduction par cinq avec un minimum de une', async () => {
  const { pages } = await commentPagesFixture();
  assert.equal(pages.branches.value.length, 5);
  assert.ok(pages.branches.value.every(branch => branch.comments.length === 2));
  assert.equal(pages.branches.value[0].comments[1].id, 'r0-c0');
  pages.showReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 7);
  pages.showReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 13); // Première réponse imbriquée incluse.
  pages.showReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 14);
  pages.reduceReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 13);
  pages.reduceReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 7);
  pages.reduceReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 2);
  pages.reduceReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 2);
  pages.showRoots(); assert.equal(pages.branches.value.length, 8); assert.equal(pages.lessRoots.value, 3);
  pages.reduceRoots(); assert.equal(pages.branches.value.length, 5);
});

test('notification révélée avec ses ancêtres et actualisation ramenant la première réponse', async () => {
  const { pages } = await commentPagesFixture();
  pages.reveal('r7-deep');
  const branch = pages.branches.value.find(branch => branch.id === 'r7');
  assert.ok(branch.comments.some(comment => comment.id === 'r7-deep'));
  assert.equal(pages.branches.value.length, 8);
  pages.reset(); assert.equal(pages.branches.value.length, 5);
  assert.ok(pages.branches.value.every(branch => branch.comments.length === 2));
  pages.reveal('r0-deep'); pages.reduceReplies('r0'); pages.reduceReplies('r0');
  assert.equal(pages.branches.value[0].comments.some(comment => comment.id === 'r0-deep'), false);
  pages.showReplies('r0');
  assert.equal(pages.branches.value[0].comments.some(comment => comment.id === 'r0-deep'), false);
  pages.showReplies('r0');
  assert.equal(pages.branches.value[0].comments.some(comment => comment.id === 'r0-deep'), true);
});

test('réduire après retrait de réponses conserve la première et ajuste le nombre masqué', async () => {
  const { pages, thread, rows, tree } = await commentPagesFixture();
  pages.showReplies('r0'); pages.showReplies('r0'); pages.showReplies('r0');
  thread.value = tree.commentTree(rows.filter(row => !row.id.startsWith('r0-c') || ['r0-c0', 'r0-c1', 'r0-c2'].includes(row.id)));
  assert.equal(pages.branches.value[0].comments.length, 4);
  const control = pages.branches.value[0].comments.flatMap(row => row.replyControls).find(control => control.id === 'r0');
  assert.equal(control.less, 2);
  pages.reduceReplies('r0'); assert.equal(pages.branches.value[0].comments.length, 2);
});

test('une réponse unique reste visible sans commandes inutiles', async () => {
  const { pages, thread, rows, tree } = await commentPagesFixture();
  thread.value = tree.commentTree(rows.filter(row => row.id === 'r0' || row.id === 'r0-c0'));
  assert.deepEqual(pages.branches.value[0].comments.map(row => row.id), ['r0', 'r0-c0']);
  assert.equal(pages.branches.value[0].comments.flatMap(row => row.replyControls).length, 0);
});


test('les likes de commentaires et de publications ne révèlent aucun nom, même sur les anciens documents', async () => {
  const { buildActivities } = await load('../src/utils/activities.ts');
  const ownComment = comment('own', 'alice', 1);
  const single = buildActivities([post], 'alice', () => [ownComment], () => [comment('pLike', 'bob', 2, { auteur: 'Bob Secret' })],
    () => [comment('cLike', 'charlie', 3, { auteur: 'Charlie Secret', comment_id: 'own' })]);
  assert.equal(single.length, 2);
  for (const notification of single) {
    assert.equal(notification.actorsLabel, 'Une personne'); assert.equal(notification.author, 'Une personne');
    assert.ok(!JSON.stringify([notification.author, notification.actorsLabel, notification.action]).includes('Secret'));
  }
  const many = buildActivities([post], 'alice', () => [ownComment], () => [], () => [
    comment('c1', 'bob', 2, { auteur: 'Bob Secret', comment_id: 'own' }),
    comment('c2', 'charlie', 3, { auteur: 'Charlie Secret', comment_id: 'own' }),
    comment('self', 'alice', 4, { auteur: 'Alice Secret', comment_id: 'own' }),
  ]);
  assert.equal(many.length, 1); assert.equal(many[0].actorCount, 2);
  assert.equal(many[0].actorsLabel, '2 personnes'); assert.equal(many[0].action, 'ont aimé ton commentaire sur');
  assert.equal(many[0].commentId, 'own');
});


test('tout le monde converti en texte : pas de surbrillance globale ni de notification, mentions personnelles conservées', async () => {
  const { mentionParts, preservesPlainEveryone } = await load('../src/utils/mentions.ts');
  const parts = mentionParts('@Bob et @tout le monde', [{ user_id: 'bob', name: 'Bob' }], false);
  assert.equal(parts.some(part => part.everyone), false); assert.equal(parts.find(part => part.user_id)?.user_id, 'bob');
  assert.equal(parts.map(part => part.text).join(''), '@Bob et @tout le monde');
  assert.equal(preservesPlainEveryone({ content: '@tout le monde', mentionEveryone: false }, 'Edition @tout le monde'), true);
  assert.equal(preservesPlainEveryone({ content: 'Sans mention', mentionEveryone: false }, '@tout le monde'), false);
  const { buildActivities } = await load('../src/utils/activities.ts');
  const plain = { ...post, content: '@tout le monde', mentionEveryone: false };
  const rows = [comment('plain', 'bob', 5, { content: '@tout le monde', mentionEveryone: false })];
  assert.equal(buildActivities([plain], 'charlie', () => rows, () => []).length, 0);
});
