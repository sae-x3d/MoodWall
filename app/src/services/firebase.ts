import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator } from 'firebase/firestore';

const env = import.meta.env;
export const configurationManquante = !env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_PROJECT_ID;

const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY || 'configuration-manquante',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID || 'demo-moodwall',
  // Facultatif pour Auth/Firestore ; utiliser l'appId Web si renseigné.
  appId: env.VITE_FIREBASE_APP_ID,
});
export const auth = getAuth(app);
auth.languageCode = 'fr';
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (env.VITE_USE_EMULATORS === 'true') {
  const host = env.VITE_EMULATOR_HOST || '127.0.0.1';
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
}
