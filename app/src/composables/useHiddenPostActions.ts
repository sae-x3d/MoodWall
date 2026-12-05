import { ref } from 'vue';
import { messageErreur, utilisateurConnecte } from '../services/auth';
import type { Entree } from '../types/moodwall';
import { useFeedback } from './useFeedback';
import { useHiddenPosts } from './useHiddenPosts';
import { reportConnectionFailure, useConnectivity } from './useConnectivity';
import { cancelOperation, completeOperation, startOperation } from './useOperationStatus';

export function useHiddenPostActions() {
  const pending = ref(false);
  const { confirmer, toast } = useFeedback();
  const { hidePost, restorePost } = useHiddenPosts();
  const { offline } = useConnectivity();
  async function change(post: Pick<Entree, 'id'> & Partial<Entree>, hidden: boolean) {
    if (pending.value) return;
    const uid = utilisateurConnecte.value?.uid; if (!uid) return;
    pending.value = true;
    try {
      const ok = await confirmer(hidden
        ? 'Cette publication sera masquée dans ton fil sur tous tes appareils. Tu pourras la réafficher depuis les paramètres.'
        : 'Cette publication sera à nouveau visible dans ton fil sur tous tes appareils.',
      hidden ? 'Masquer cette publication ?' : 'Réafficher cette publication ?', hidden ? 'Masquer' : 'Réafficher', false);
      if (!ok || uid !== utilisateurConnecte.value?.uid) return;
      if (offline.value) {
        await toast('Tu es hors connexion. Cette action nécessite Internet; réessaie quand le réseau sera rétabli.', 'danger');
        return;
      }
      startOperation(hidden ? 'Masquage de la publication…' : 'Réaffichage de la publication…');
      if (hidden) {
        if (!(await hidePost(post))) { cancelOperation(); return; }
      } else await restorePost(post.id);
      await completeOperation(hidden ? 'Publication masquée.' : 'Publication réaffichée.');
    } catch (failure) {
      cancelOperation();
      reportConnectionFailure(failure);
      await toast(messageErreur(failure), 'danger');
    } finally { pending.value = false; }
  }
  return { pending, hideWithConfirmation: (post: Entree) => change(post, true),
    restoreHidden: (id: string) => change({ id }, false) };
}
