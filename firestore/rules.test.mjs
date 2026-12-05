import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, deleteDoc, deleteField, writeBatch, serverTimestamp } from 'firebase/firestore';
let environment;
before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-moodwall',
    firestore: { rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(async () => { await environment.clearFirestore(); });
after(async () => { await environment?.cleanup(); });
const userDb = () => environment.authenticatedContext('alice', { email: 'alice@example.com' }).firestore();
const dates = () => ({ created_at: serverTimestamp(), updated_at: serverTimestamp() });
async function profile(db = userDb()) {
  await setDoc(doc(db, 'users/alice'), { username: 'Alice', email: 'alice@example.com', ...dates() });
  return db;
}
async function post() {
  const db = await profile();
  await setDoc(doc(db, 'posts/p1'), { user_id: 'alice', title: 'Titre', content: 'Contenu', ...dates() });
  return db;
}
test('un profil ne peut être créé et lu que par son propriétaire', async () => {
  const db = await profile();
  await assertSucceeds(getDoc(doc(db, 'users/alice')));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(getDoc(doc(bob, 'users/alice')));
  await assertFails(setDoc(doc(bob, 'users/alice'), { username: 'Bob', email: 'bob@example.com', ...dates() }));
});
test('les publications masquées sont privées par utilisateur et référencent un post valide', async () => {
  const db = await post();
  const hidden = doc(db, 'users/alice/hiddenPosts/p1');
  await assertSucceeds(setDoc(hidden, { post_id: 'p1', title: 'Titre', cover: '', created_at: serverTimestamp() }));
  await assertSucceeds(getDoc(hidden));
  await assertSucceeds(getDocs(query(collection(db, 'users/alice/hiddenPosts'), orderBy('created_at', 'desc'))));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(getDoc(doc(bob, 'users/alice/hiddenPosts/p1')));
  await assertFails(getDocs(query(collection(bob, 'users/alice/hiddenPosts'))));
  await assertFails(setDoc(doc(bob, 'users/alice/hiddenPosts/p2'), {
    post_id: 'p2', title: 'Titre', cover: '', created_at: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(db, 'users/alice/hiddenPosts/absent'), {
    post_id: 'absent', title: 'Titre', cover: '', created_at: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(db, 'users/alice/hiddenPosts/p2'), {
    post_id: 'p1', title: 'Titre', cover: '', created_at: serverTimestamp(),
  }));
  await assertSucceeds(deleteDoc(hidden));
});
test('un e-mail falsifié ou un hash de mot de passe sont refusés', async () => {
  const db = userDb();
  await assertFails(setDoc(doc(db, 'users/alice'), { username: 'Alice', email: 'autre@example.com', ...dates() }));
  await assertFails(setDoc(doc(db, 'users/alice'), { username: 'Alice', email: 'alice@example.com', password_hash: 'secret', ...dates() }));
});
test('les publications exigent un auteur authentifié et un contenu valide', async () => {
  const db = await post();
  await assertFails(updateDoc(doc(db, 'posts/p1'), { user_id: 'bob', updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'posts/p1'), { title: '', updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'posts/p1'), { title: 'Autre titre', updated_at: serverTimestamp() }));
  await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), 'posts/p1')));
});
test('les références absentes et les dates arbitraires sont refusées', async () => {
  const db = await profile();
  await assertFails(setDoc(doc(db, 'comments/c1'), { user_id: 'alice', post_id: 'absent', content: 'Bonjour', ...dates() }));
  await assertFails(setDoc(doc(db, 'reactions/p1_alice'), { user_id: 'alice', post_id: 'absent', created_at: serverTimestamp() }));
  await assertFails(setDoc(doc(db, 'posts/p1'), { user_id: 'alice', title: 'Titre', content: 'Contenu', created_at: new Date(0), updated_at: new Date(0) }));
});
test('commentaires et réactions acceptent les références valides', async () => {
  const db = await post();
  await assertSucceeds(setDoc(doc(db, 'comments/c1'), { user_id: 'alice', post_id: 'p1', content: 'Bonjour', ...dates() }));
  await assertSucceeds(setDoc(doc(db, 'reactions/p1_alice'), { user_id: 'alice', post_id: 'p1', created_at: serverTimestamp() }));
});
test('seul l’auteur retire son post et aucun nouveau commentaire ne peut y être ajouté', async () => {
  const db = await post();
  const bob = environment.authenticatedContext('bob').firestore();
  const retrait = { supprime: true, title: 'Supprimé', content: 'Supprimé', updated_at: serverTimestamp() };
  await assertFails(updateDoc(doc(bob, 'posts/p1'), retrait));
  await assertSucceeds(updateDoc(doc(db, 'posts/p1'), retrait));
  await assertFails(setDoc(doc(db, 'comments/c2'), { user_id: 'alice', post_id: 'p1', content: 'Test', ...dates() }));
});
test('chaque membre a un seul emplacement pour son cœur', async () => {
  const db = await post();
  const coeur = { user_id: 'alice', post_id: 'p1', created_at: serverTimestamp() };
  await assertSucceeds(setDoc(doc(db, 'reactions/p1_alice'), coeur));
  await assertFails(setDoc(doc(db, 'reactions/doublon'), coeur));
});
test('le renommage propage l’auteur aux publications et commentaires existants', async () => {
  const db = await post();
  await setDoc(doc(db, 'comments/c1'), { user_id: 'alice', post_id: 'p1', content: 'Bonjour', auteur: 'Alice', ...dates() });

  // Un pseudo différent du profil courant est refusé.
  await assertFails(updateDoc(doc(db, 'posts/p1'), { auteur: 'Ancien' }));

  // Après mise à jour du profil, la cascade est autorisée sur les deux collections.
  await assertSucceeds(updateDoc(doc(db, 'users/alice'), { username: 'Alicia', updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'posts/p1'), { auteur: 'Alicia' }));
  await assertSucceeds(updateDoc(doc(db, 'comments/c1'), { auteur: 'Alicia' }));

  // Un tiers ne peut pas renommer l’auteur.
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'posts/p1'), { auteur: 'Bob' }));
});

test('humeur et hashtags facultatifs, validés et modifiables par l’auteur', async () => {
  const db = await profile();
  const ref = doc(db, 'posts/labels');
  await assertSucceeds(setDoc(ref, { user_id: 'alice', title: 'Balade', content: 'Mon récit',
    mood: 'Calme', hashtags: ['été', 'balade'], ...dates() }));
  const update = fields => updateDoc(ref, { ...fields, updated_at: serverTimestamp() });
  await assertSucceeds(update({ mood: 'Joie', hashtags: [] }));
  await assertFails(update({ mood: 'Inconnu' }));
  for (const hashtags of [['espace interdit'], ['a', 'a'], ['a','b','c','d','e','f'], [42]]) {
    await assertFails(update({ hashtags }));
  }
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'posts/labels'), { mood: 'Stress', updated_at: serverTimestamp() }));
});

test('avatar du profil et copie sur les publications et commentaires', async () => {
  const db = await post();
  const avatar = 'data:image/jpeg;base64,/9j/2Q==';
  await assertSucceeds(updateDoc(doc(db, 'users/alice'), { avatar, updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'posts/p1'), { avatar, auteur: 'Alice' }));
  await assertSucceeds(setDoc(doc(db, 'comments/avatar'), {
    user_id: 'alice', auteur: 'Alice', avatar, post_id: 'p1', content: 'Bonjour', ...dates(),
  }));
  await assertFails(updateDoc(doc(db, 'users/alice'), { avatar: 'https://example.org/avatar.jpg', updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'users/alice'), { avatar: 'data:image/jpeg;base64,' + 'A'.repeat(30000), updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'posts/p1'), { avatar: 'data:image/jpeg;base64,AAAA' }));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'users/alice'), { avatar, updated_at: serverTimestamp() }));
  await assertFails(getDoc(doc(bob, 'users/alice')));
});

test('mentions de commentaires limitées et protégées', async () => {
  const db = await post();
  const ref = doc(db, 'comments/mention');
  const mention = { user_id: 'alice', name: 'Alice' };
  await assertSucceeds(setDoc(ref, { user_id: 'alice', post_id: 'p1', content: 'Bonjour @Alice', mentions: [mention], ...dates() }));
  await assertFails(updateDoc(ref, { mentions: [{ user_id: 'absent', name: 'Absent' }], updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { mentions: Array(6).fill(mention), updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { content: 'Bonjour', mentions: [], updated_at: serverTimestamp() }));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'comments/mention'), { mentions: [mention], updated_at: serverTimestamp() }));
});


test('bio publique enregistrée avec le profil sans exposer l’e-mail', async () => {
  const db = await profile();
  const bio = 'Une petite bio';
  const batch = writeBatch(db);
  batch.update(doc(db, 'users/alice'), { bio, updated_at: serverTimestamp() });
  batch.set(doc(db, 'publicProfiles/alice'), { username: 'Alice', bio, updated_at: serverTimestamp() });
  await assertSucceeds(batch.commit());
  const bob = environment.authenticatedContext('bob').firestore();
  await assertSucceeds(getDoc(doc(bob, 'publicProfiles/alice')));
  await assertFails(getDoc(doc(bob, 'users/alice')));
  await assertFails(updateDoc(doc(bob, 'publicProfiles/alice'), { bio: 'Autre', updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'users/alice'), { bio: 'a'.repeat(161), updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'publicProfiles/alice'), { email: 'alice@example.com', updated_at: serverTimestamp() }));
  const remove = writeBatch(db);
  remove.update(doc(db, 'users/alice'), { bio: '', updated_at: serverTimestamp() });
  remove.set(doc(db, 'publicProfiles/alice'), { username: 'Alice', bio: '', updated_at: serverTimestamp() });
  await assertSucceeds(remove.commit());
});

test('identification de personnes dans une publication', async () => {
  const db = await post();
  const ref = doc(db, 'posts/p1');
  const person = { user_id: 'alice', name: 'Alice' };
  await assertSucceeds(updateDoc(ref, { taggedPeople: [person], updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { taggedPeople: Array(6).fill(person), updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { taggedPeople: [{ user_id: 'absent', name: 'Absent' }], updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { taggedPeople: ['alice'], updated_at: serverTimestamp() }));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'posts/p1'), { taggedPeople: [], updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { taggedPeople: [], updated_at: serverTimestamp() }));
});


test('indexation des anciens récits sans modifier leur date, réservée à leur auteur', async () => {
  const db = await post();
  const ref = doc(db, 'posts/p1');
  const before = (await getDoc(ref)).data().updated_at;
  await assertSucceeds(updateDoc(ref, { searchTokens: ['titre', 'ti', 'contenu'] }));
  const after = (await getDoc(ref)).data();
  if (!after.updated_at.isEqual(before)) throw new Error('La date a changé');
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'posts/p1'), { searchTokens: ['faux'] }));
  await assertFails(updateDoc(ref, { searchTokens: 'invalide' }));
  await assertFails(updateDoc(ref, { searchTokens: Array(4001).fill('a') }));
  await assertFails(updateDoc(ref, { searchTokens: ['autre'], content: 'Modification sans date' }));
});

test('les récits créés et modifiés acceptent les mots-clés de recherche', async () => {
  const db = await profile();
  const ref = doc(db, 'posts/search');
  await assertSucceeds(setDoc(ref, { user_id: 'alice', title: 'Balade', content: 'Au soleil', searchTokens: ['balade', 'soleil'], ...dates() }));
  await assertSucceeds(updateDoc(ref, { title: 'Plage', searchTokens: ['plage', 'soleil'], updated_at: serverTimestamp() }));
});

test('réponses imbriquées : parent existant dans le même post et lien immuable', async () => {
  const db = await post();
  const base = { user_id: 'alice', post_id: 'p1', content: 'Bonjour', ...dates() };
  await assertSucceeds(setDoc(doc(db, 'comments/root'), base));
  await assertSucceeds(setDoc(doc(db, 'comments/reply'), { ...base, parent_id: 'root' }));
  await assertSucceeds(setDoc(doc(db, 'comments/deep'), { ...base, parent_id: 'reply' }));
  await assertFails(setDoc(doc(db, 'comments/self'), { ...base, parent_id: 'self' }));
  await assertFails(setDoc(doc(db, 'comments/missing'), { ...base, parent_id: 'absent' }));
  await setDoc(doc(db, 'posts/p2'), { user_id: 'alice', title: 'Autre', content: 'Contenu', ...dates() });
  await assertFails(setDoc(doc(db, 'comments/wrongPost'), { ...base, post_id: 'p2', parent_id: 'root' }));
  await assertFails(updateDoc(doc(db, 'comments/root'), { parent_id: 'deep', updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(db, 'comments/reply'), { parent_id: 'deep', updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'comments/root'), { content: 'Commentaire supprimé', supprime: true, updated_at: serverTimestamp() }));
  await assertFails(setDoc(doc(db, 'comments/onDeleted'), { ...base, parent_id: 'root' }));
  await assertSucceeds(getDoc(doc(db, 'comments/deep')));
  await assertFails(updateDoc(doc(db, 'comments/root'), { content: 'Restauré', supprime: false, updated_at: serverTimestamp() }));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(updateDoc(doc(bob, 'comments/reply'), { content: 'Supprimé', supprime: true, updated_at: serverTimestamp() }));
});

test('likes de commentaire : emplacement unique, destinataire vérifié, retrait par son propriétaire', async () => {
  const db = await post();
  await setDoc(doc(db, 'comments/root'), { user_id: 'alice', post_id: 'p1', content: 'Bonjour', ...dates() });
  const data = { user_id: 'alice', auteur: 'Alice', post_id: 'p1', comment_id: 'root', comment_author_id: 'alice', created_at: serverTimestamp() };
  const ref = doc(db, 'commentReactions/root_alice');
  await assertFails(setDoc(doc(db, 'commentReactions/duplicate'), data));
  await assertFails(setDoc(ref, { ...data, comment_author_id: 'bob' }));
  await assertFails(setDoc(ref, { ...data, post_id: 'absent' }));
  await assertFails(setDoc(ref, { ...data, auteur: 'Bob' }));
  await assertSucceeds(setDoc(ref, data));
  await assertFails(updateDoc(ref, { auteur: 'Bob' }));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(deleteDoc(doc(bob, 'commentReactions/root_alice')));
  await assertSucceeds(deleteDoc(ref));
  await updateDoc(doc(db, 'comments/root'), { supprime: true, content: 'Commentaire supprimé', updated_at: serverTimestamp() });
  await assertFails(setDoc(ref, data));
});

test('identifications : index et dates correspondent exactement aux personnes choisies', async () => {
  const db = await post();
  const ref = doc(db, 'posts/p1');
  const taggedPeople = [{ user_id: 'alice', name: 'Alice' }];
  await assertFails(updateDoc(ref, { taggedPeople, taggedUserIds: ['bob'], taggedAt: { bob: serverTimestamp() }, updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { taggedPeople, taggedUserIds: ['alice'], taggedAt: { alice: new Date(0) }, updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { taggedPeople, taggedUserIds: ['alice'], taggedAt: { alice: serverTimestamp() }, updated_at: serverTimestamp() }));
  const taggedAt = (await getDoc(ref)).data().taggedAt;
  await assertSucceeds(updateDoc(ref, { title: 'Nouveau titre', taggedAt, updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { taggedUserIds: ['alice', 'bob'], taggedAt: { ...taggedAt, bob: serverTimestamp() }, updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { taggedPeople: [], taggedUserIds: [], taggedAt: {}, updated_at: serverTimestamp() }));
});

test('anciens posts : indexation des identifications sans changer leur date', async () => {
  const db = await post();
  const ref = doc(db, 'posts/p1');
  await updateDoc(ref, { taggedPeople: [{ user_id: 'alice', name: 'Alice' }], updated_at: serverTimestamp() });
  const previous = (await getDoc(ref)).data();
  await assertSucceeds(updateDoc(ref, { searchTokens: ['titre'], taggedUserIds: ['alice'], taggedAt: { alice: previous.created_at } }));
  const next = (await getDoc(ref)).data();
  if (!next.updated_at.isEqual(previous.updated_at)) throw new Error('La date de modification a changé');
});

test('cinq identifications avec index et dates peuvent être publiées ensemble', async () => {
  const db = await profile();
  const ids = ['u1', 'u2', 'u3', 'u4', 'u5'];
  await environment.withSecurityRulesDisabled(async context => {
    for (const id of ids) await setDoc(doc(context.firestore(), 'users/' + id), { username: id, email: id + '@example.com', ...dates() });
  });
  await assertSucceeds(setDoc(doc(db, 'posts/five'), { user_id: 'alice', auteur: 'Alice', title: 'Ensemble', content: 'Avec tout le monde',
    taggedPeople: ids.map(id => ({ user_id: id, name: id })), taggedUserIds: ids,
    taggedAt: Object.fromEntries(ids.map(id => [id, serverTimestamp()])), searchTokens: ['ensemble'], ...dates() }));
  const saved = (await getDoc(doc(db, 'posts/five'))).data();
  await assertSucceeds(updateDoc(doc(db, 'posts/five'), { title: 'Nouveau titre', taggedAt: saved.taggedAt, updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(db, 'posts/five'), { taggedPeople: [...ids].reverse().map(id => ({ user_id: id, name: id })), taggedUserIds: [...ids].reverse(), updated_at: serverTimestamp() }));
  const broadcast = writeBatch(db);
  broadcast.set(doc(db, 'broadcastLimits/alice'), { used_at: serverTimestamp(), kind: 'posts', target_id: 'everyoneFive' });
  broadcast.set(doc(db, 'posts/everyoneFive'), { user_id: 'alice', title: 'Ensemble', content: '@tout le monde',
    taggedPeople: ids.map(id => ({ user_id: id, name: id })), taggedUserIds: ids,
    taggedAt: Object.fromEntries(ids.map(id => [id, serverTimestamp()])),
    mentionEveryone: true, everyoneAt: serverTimestamp(), ...dates() });
  await assertSucceeds(broadcast.commit());
});

async function sendBroadcast(db, kind, id, quotaTarget = id) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'broadcastLimits/alice'), { used_at: serverTimestamp(), kind, target_id: quotaTarget });
  const data = { user_id: 'alice', content: 'Salut @tout le monde !', mentionEveryone: true, everyoneAt: serverTimestamp(), ...dates() };
  batch.set(doc(db, kind + '/' + id), kind === 'posts' ? { ...data, title: 'Annonce' } : { ...data, post_id: 'p1' });
  return batch.commit();
}

test('tout le monde : une utilisation par jour commune aux publications et commentaires', async () => {
  const db = await post();
  await assertSucceeds(sendBroadcast(db, 'posts', 'broadcast'));
  await assertFails(sendBroadcast(db, 'comments', 'second'));
  if ((await getDoc(doc(db, 'comments/second'))).exists()) throw new Error('Le commentaire refusé a été écrit');
  await assertFails(deleteDoc(doc(db, 'broadcastLimits/alice')));
  await assertFails(updateDoc(doc(db, 'broadcastLimits/alice'), { used_at: new Date(0) }));
  const bob = environment.authenticatedContext('bob').firestore();
  await assertFails(getDoc(doc(bob, 'broadcastLimits/alice')));
  await assertFails(updateDoc(doc(bob, 'broadcastLimits/alice'), { used_at: serverTimestamp() }));
  const day = Math.floor((Date.now() + 10800000) / 86400000);
  await environment.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'broadcastLimits/alice'), { used_at: new Date(day * 86400000 - 10800000 - 1) });
  });
  await assertSucceeds(sendBroadcast(db, 'comments', 'nextDay'));
  await assertFails(sendBroadcast(db, 'posts', 'third'));
});

test('tout le monde : quota atomique, pas de faux texte et pas de double cible', async () => {
  const db = await post();
  const data = { user_id: 'alice', title: 'Annonce', content: '@tout le monde', mentionEveryone: true, everyoneAt: serverTimestamp(), ...dates() };
  await assertFails(setDoc(doc(db, 'posts/noQuota'), data));
  await assertFails(setDoc(doc(db, 'posts/missingFlag'), { ...data, mentionEveryone: false }));
  const fake = writeBatch(db);
  fake.set(doc(db, 'broadcastLimits/alice'), { used_at: serverTimestamp(), kind: 'posts', target_id: 'fake' });
  fake.set(doc(db, 'posts/fake'), { ...data, content: 'Pas de mention globale' });
  await assertFails(fake.commit());
  const two = writeBatch(db);
  two.set(doc(db, 'broadcastLimits/alice'), { used_at: serverTimestamp(), kind: 'posts', target_id: 'p2' });
  two.set(doc(db, 'posts/p2'), data); two.set(doc(db, 'posts/p3'), data);
  await assertFails(two.commit());
  const tries = await Promise.allSettled([sendBroadcast(db, 'posts', 'one'), sendBroadcast(db, 'comments', 'two')]);
  if (tries.filter(result => result.status === 'fulfilled').length !== 1) throw new Error('Le quota a été consommé deux fois ou jamais');
});

test('édition globale : conserver la mention ne renotifie pas et supprimer ne rend pas le quota', async () => {
  const db = await post();
  await assertSucceeds(sendBroadcast(db, 'comments', 'all'));
  const ref = doc(db, 'comments/all');
  const saved = (await getDoc(ref)).data();
  await assertSucceeds(updateDoc(ref, { content: 'Modification @TOUT LE MONDE !', everyoneAt: saved.everyoneAt, updated_at: serverTimestamp() }));
  await assertFails(updateDoc(ref, { everyoneAt: serverTimestamp(), updated_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(ref, { content: 'Sans mention', mentionEveryone: false, everyoneAt: deleteField(), updated_at: serverTimestamp() }));
  await assertFails(sendBroadcast(db, 'posts', 'again'));
});

test('mention globale : activation contrôlée et texte ordinaire autorisé', async () => {
  const db = await profile();
  for (const [id, content] of [['email', 'email@tout le monde'], ['suffix', '@tout le mondex']]) {
    await assertSucceeds(setDoc(doc(db, 'posts/' + id), { user_id: 'alice', title: id, content, mentionEveryone: false, ...dates() }));
  }
  await assertSucceeds(setDoc(doc(db, 'posts/case'), { user_id: 'alice', title: 'Annonce', content: '\n@TOUT LE MONDE !', mentionEveryone: false, ...dates() }));
});


test('quota utilisé : publication et commentaire restent autorisés comme texte sans tag', async () => {
  const db = await post();
  await sendBroadcast(db, 'posts', 'first');
  const before = (await getDoc(doc(db, 'broadcastLimits/alice'))).data();
  await assertSucceeds(setDoc(doc(db, 'comments/plain'), { user_id: 'alice', post_id: 'p1', content: 'Encore @tout le monde', mentionEveryone: false, ...dates() }));
  await assertSucceeds(setDoc(doc(db, 'posts/plain'), { user_id: 'alice', title: 'Encore', content: '@tout le monde', mentionEveryone: false, ...dates() }));
  const after = (await getDoc(doc(db, 'broadcastLimits/alice'))).data();
  if (!after.used_at.isEqual(before.used_at) || after.target_id !== before.target_id) throw new Error('Le quota a changé');
  await assertFails(sendBroadcast(db, 'comments', 'taggedAgain'));
});
