import { ref } from 'vue';
import { messageErreur } from '../services/auth';
import { useFeedback } from './useFeedback';

/** État partagé d'une action : occupation, erreur, exécution sécurisée. */
export function useAction() {
  const busy = ref(false), error = ref('');
  const actives = ref<Record<string, boolean>>({});
  const { toast } = useFeedback();

  /** `cle` permet de suivre plusieurs actions indépendantes dans un même écran. */
  function enCours(cle?: string) {
    return cle ? !!actives.value[cle] : busy.value;
  }

  async function run(action: () => Promise<unknown>, cle?: string) {
    if (enCours(cle)) return false;
    if (cle) actives.value[cle] = true;
    else busy.value = true;
    error.value = '';

    try {
      await action();
      return true;
    } catch (e) {
      error.value = messageErreur(e);
      void toast(error.value, 'danger');
      return false;
    } finally {
      if (cle) actives.value[cle] = false;
      else busy.value = false;
    }
  }

  return { busy, error, run, enCours };
}
