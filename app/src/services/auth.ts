import { readonly, shallowRef, triggerRef } from 'vue';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged,
  signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut,
  updateProfile, sendPasswordResetEmail, EmailAuthProvider, linkWithCredential,
  reauthenticateWithCredential, reauthenticateWithPopup, updatePassword, type User,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { readProfile, rememberProfile, clearProfileCache } from './memberProfile';
import { auth, db, configurationManquante } from './firebase';

const utilisateur = shallowRef<User | null>(null);
onAuthStateChanged(auth, user => {
  if (utilisateur.value?.uid !== user?.uid) clearProfileCache();
  utilisateur.value = user;
});
export const utilisateurConnecte = readonly(utilisateur);
export const sessionPrete = auth.authStateReady();

function verifierConfiguration() {
  if (configurationManquante) throw new Error('Configuration Firebase manquante dans app/.env.local.');
}

export async function assurerProfil(user: Pick<User, 'uid' | 'displayName' | 'email'>, username?: string) {
  const reference = doc(db, 'users', user.uid);
  if (!(await readProfile(user.uid))) {
    const profile = {
      username: (username || user.displayName || user.email?.split('@')[0] || 'Utilisateur').slice(0, 50),
      email: user.email || '', created_at: serverTimestamp(), updated_at: serverTimestamp(),
    };
    await setDoc(reference, profile);
    rememberProfile(user.uid, profile);
  }
}

export async function connexion(email: string, password: string) {
  verifierConfiguration();
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  await assurerProfil(result.user);
  return result.user;
}

export async function reinitialiserMotDePasse(email: string) {
  verifierConfiguration();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function inscription(username: string, email: string, password: string) {
  verifierConfiguration();
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(result.user, { displayName: username.trim() });
  await assurerProfil(result.user, username.trim());
  return result.user;
}

async function googleCredential() {
  const result = await FirebaseAuthentication.signInWithGoogle();
  const token = result.credential?.idToken;
  if (!token) throw new Error('Google n’a pas retourné de jeton de connexion.');
  return GoogleAuthProvider.credential(token, result.credential?.accessToken);
}

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export async function connexionGoogle() {
  verifierConfiguration();
  const result = Capacitor.isNativePlatform()
    ? await signInWithCredential(auth, await googleCredential())
    : await signInWithPopup(auth, googleProvider());
  await assurerProfil(result.user);
  return result.user;
}

export async function enregistrerMotDePasse(ancien: string, nouveau: string, confirmation: string) {
  verifierConfiguration();
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Reconnecte-toi pour modifier ton mot de passe.');
  if (nouveau.length < 6) throw new Error('Le nouveau mot de passe doit contenir au moins 6 caractères.');
  if (nouveau !== confirmation) throw new Error('Les nouveaux mots de passe ne correspondent pas.');

  const hasPassword = user.providerData.some(provider => provider.providerId === 'password');
  if (hasPassword) {
    if (!ancien) throw new Error('Renseigne ton mot de passe actuel.');
    if (ancien === nouveau) throw new Error('Choisis un mot de passe différent de l’ancien.');
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, ancien));
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        throw new Error('L’ancien mot de passe ne correspond pas.');
      }
      throw error;
    }
  } else {
    if (!user.providerData.some(provider => provider.providerId === 'google.com')) {
      throw new Error('Ce mode de connexion ne permet pas encore d’ajouter un mot de passe.');
    }
    if (Capacitor.isNativePlatform()) {
      await reauthenticateWithCredential(user, await googleCredential());
    } else {
      await reauthenticateWithPopup(user, googleProvider());
    }
  }

  if (auth.currentUser?.uid !== user.uid) throw new Error('Le compte a changé. Reconnecte-toi.');
  if (hasPassword) await updatePassword(user, nouveau);
  else await linkWithCredential(user, EmailAuthProvider.credential(user.email, nouveau));
  triggerRef(utilisateur);
}

export async function deconnexion() {
  if (Capacitor.isNativePlatform()) await FirebaseAuthentication.signOut();
  await signOut(auth);
}

export function messageErreur(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const messages: Record<string, string> = {
    'auth/configuration-not-found': 'Firebase Authentication n’est pas configuré. Ouvre Authentication dans le projet s5-appli et active le mode de connexion.',
    'auth/wrong-password': 'Le mot de passe actuel est incorrect.',
    'auth/user-mismatch': 'Choisis le compte Google associé à ton profil Moodwall.',
    'auth/requires-recent-login': 'Reconnecte-toi puis réessaie de modifier ton mot de passe.',
    'auth/password-does-not-meet-requirements': 'Ce mot de passe ne respecte pas les exigences du compte.',
    'auth/provider-already-linked': 'Un mot de passe est déjà associé à ce compte. Rouvre les paramètres.',
    'SIGN_IN_CANCELED': 'La confirmation Google a été annulée.',
    'auth/invalid-credential': 'Adresse e-mail ou mot de passe incorrect.',
    'auth/email-already-in-use': 'Un compte utilise déjà cette adresse e-mail. Connecte-toi.',
    'auth/invalid-email': 'Adresse e-mail invalide.',
    'auth/weak-password': 'Le mot de passe ne respecte pas la politique Firebase.',
    'auth/operation-not-allowed': 'Active ce mode de connexion dans Firebase Authentication.',
    'auth/unauthorized-domain': 'Ce domaine doit être autorisé dans Firebase Authentication.',
    'auth/popup-closed-by-user': 'La fenêtre Google a été fermée.',
    'auth/cancelled-popup-request': 'La connexion Google a été interrompue.',
    'auth/popup-blocked': 'Autorise les fenêtres de connexion Google dans ton navigateur.',
    'auth/network-request-failed': 'Connexion impossible. Vérifie ta connexion Internet.',
    'auth/too-many-requests': 'Trop de tentatives. Réessaie plus tard.',
    'permission-denied': 'Accès Firestore refusé. Vérifie que les règles Moodwall sont déployées.',
    'unavailable': 'Firestore est indisponible. Réessaie avec une connexion Internet.',
  };
  if (code) return messages[code] || `Erreur Firebase (${code}).`;
  return error instanceof Error ? error.message : 'Une erreur est survenue. Réessaie.';
}
