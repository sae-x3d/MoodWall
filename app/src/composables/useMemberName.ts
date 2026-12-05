import { computed, ref, watch } from 'vue';
import { doc, onSnapshot } from 'firebase/firestore';
import { rememberProfile } from '../services/memberProfile';
import { db } from '../services/firebase';
import { utilisateurConnecte } from '../services/auth';

// Les onglets Ionic restent montés : partager le nom évite un ancien pseudo
// dans les en-têtes après un retour depuis les paramètres.
const currentName = ref('');
const avatar = ref(''), bio = ref('');
let stop: (() => void) | undefined;
watch(() => utilisateurConnecte.value?.uid, uid => {
  stop?.();
  currentName.value = ''; avatar.value = ''; bio.value = '';
  if (uid) stop = onSnapshot(doc(db, 'users', uid), snapshot => {
    rememberProfile(uid, snapshot.data());
    currentName.value = snapshot.data()?.username || '';
    avatar.value = snapshot.data()?.avatar || '';
    bio.value = snapshot.data()?.bio || '';
  }, () => { avatar.value = ''; });
}, { flush: 'sync', immediate: true });

export function useMemberName() {
  return { avatar, bio, name: computed({
    get: () => currentName.value || utilisateurConnecte.value?.displayName || '',
    set: (value: string) => { currentName.value = value; },
  }) };
}
