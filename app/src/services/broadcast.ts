import { doc, runTransaction, serverTimestamp, setDoc, updateDoc, deleteField, type DocumentReference, type DocumentData } from 'firebase/firestore';
import { auth, db } from './firebase';
import { broadcastDay, hasEveryoneMention, preservesPlainEveryone } from '../utils/mentions';

export async function writeMentionedContent(kind: 'posts' | 'comments', reference: DocumentReference,
  fields: DocumentData, previous?: DocumentData) {
  const everyone = hasEveryoneMention(fields.content);
  if (!everyone || preservesPlainEveryone(previous, fields.content)) {
    const data = { ...fields, mentionEveryone: false, ...(previous ? { everyoneAt: deleteField() } : {}) };
    if (previous) await updateDoc(reference, data); else await setDoc(reference, data);
    return reference;
  }
  // La transaction empêche deux publications, commentaires ou appareils de
  // consommer la même autorisation quotidienne en parallèle.
  const userId = auth.currentUser?.uid;
  if (!userId) throw new Error('Connexion requise.');
  const quotaRef = doc(db, 'broadcastLimits', userId);
  await runTransaction(db, async transaction => {
    const current = await transaction.get(reference);
    if (previous && !current.exists()) throw new Error('Ce contenu n’est plus disponible.');
    const before = current.data();
    if (before?.mentionEveryone) {
      transaction.update(reference, { ...fields, mentionEveryone: true, everyoneAt: before.everyoneAt || before.created_at });
      return;
    }
    const quota = (await transaction.get(quotaRef)).data();
    if (quota?.used_at && broadcastDay(quota.used_at.toMillis()) >= broadcastDay(Date.now())) {
      const plain = { ...fields, mentionEveryone: false, ...(previous ? { everyoneAt: deleteField() } : {}) };
      if (previous) transaction.update(reference, plain); else transaction.set(reference, plain);
      return;
    }
    transaction.set(quotaRef, { used_at: serverTimestamp(), kind, target_id: reference.id });
    const data = { ...fields, mentionEveryone: true, everyoneAt: serverTimestamp() };
    if (previous) transaction.update(reference, data); else transaction.set(reference, data);
  });
  return reference;
}
