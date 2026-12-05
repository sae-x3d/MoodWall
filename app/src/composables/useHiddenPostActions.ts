import { ref } from 'vue';
import { utilisateurConnecte } from '../services/auth';
import type { Entree } from '../types/moodwall';
import { useFeedback } from './useFeedback';
import { useLocalAccount } from './useLocalAccount';

export function useHiddenPostActions() {
  const pending = ref(false);
  const { confirmer, toast } = useFeedback();
  const { hidePost, restorePost, persistent } = useLocalAccount();
  async function change(post: Pick<Entree, 'id'> & Partial<Entree>, hidden: boolean) {
    if (pending.value) return;
    const uid = utilisateurConnecte.value?.uid; if (!uid) return;
    pending.value = true;
    try {
      const ok = await confirmer(hidden
        ? 'Cette publication sera masquée dans ton fil sur cet appareil. Tu pourras la réafficher depuis les paramètres.'
        : 'Cette publication sera à nouveau visible dans ton fil sur cet appareil.',
      hidden ? 'Masquer cette publication ?' : 'Réafficher cette publication ?', hidden ? 'Masquer' : 'Réafficher', false);
      if (!ok || uid !== utilisateurConnecte.value?.uid) return;
      if (hidden) { if (!(await hidePost(post as Entree))) return; }
      else restorePost(post.id);
      await toast(persistent.value
        ? hidden ? 'Publication masquée. Retrouve-la dans les paramètres.' : 'Publication réaffichée dans le fil.'
        : 'Changement conservé pour cette session : stockage local indisponible.');
    } finally { pending.value = false; }
  }
  return { pending, hideWithConfirmation: (post: Entree) => change(post, true),
    restoreHidden: (id: string) => change({ id }, false) };
}
