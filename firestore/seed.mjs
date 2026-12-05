/** Script facultatif : crée un jeu d'exemple correspondant aux quatre tables SQL.
 * Usage : npm run db:seed -- --uid UID_FIREBASE
 * Auth admin : GOOGLE_APPLICATION_CREDENTIALS ou Application Default Credentials.
 * Les identifiants de service restent hors du dépôt et hors de l'application.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
const args = process.argv.slice(2);
const uid = args[args.indexOf('--uid') + 1];
if (!args.includes('--uid') || !uid || uid.startsWith('--') || uid.includes('/')) {
  console.error('Usage : npm run db:seed -- --uid UID_FIREBASE_EXISTANT');
  process.exit(1);
}
const projectId = process.env.GCLOUD_PROJECT || 's5-appli';
initializeApp(process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST
  ? { projectId } : { projectId, credential: applicationDefault() });
const user = await getAuth().getUser(uid);
if (!user.email) throw new Error('Le compte doit avoir une adresse e-mail.');
const db = getFirestore();
const profile = db.collection('users').doc(uid);
const post = db.collection('posts').doc(`exemple-${uid}`);
const comment = db.collection('comments').doc(`exemple-${uid}`);
const reaction = db.collection('reactions').doc(`${post.id}_${uid}`);
const date = FieldValue.serverTimestamp();
await db.runTransaction(async transaction => {
  const documents = await transaction.getAll(profile, post, comment, reaction);
  if (!documents[0].exists) transaction.create(profile, {
    username: (user.displayName || user.email.split('@')[0]).slice(0, 50),
    email: user.email, created_at: date, updated_at: date,
  });
  if (!documents[1].exists) transaction.create(post, {
    user_id: uid, title: 'Bienvenue sur Moodwall', content: 'Une première publication d’exemple.', created_at: date, updated_at: date,
  });
  if (!documents[2].exists) transaction.create(comment, {
    user_id: uid, post_id: post.id, content: 'Un commentaire d’exemple.', created_at: date, updated_at: date,
  });
  if (!documents[3].exists) transaction.create(reaction, { user_id: uid, post_id: post.id, created_at: date });
});
console.log(`Exemples Firestore prêts dans ${projectId}. Aucun document existant remplacé.`);
