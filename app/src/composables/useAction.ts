import { ref } from 'vue';
import { messageErreur } from '../services/auth';
import { useFeedback } from './useFeedback';
import { reportConnectionFailure, useConnectivity } from './useConnectivity';

/** État partagé d'une action : occupation, erreur, exécution sécurisée. */
export function useAction() {
  const busy = ref(false), error = ref('');
  const actives = ref<Record<string, boolean>>({});
  const { toast } = useFeedback();
  const { offline } = useConnectivity();

  /** `cle` permet de suivre plusieurs actions indépendantes dans un même écran. */
  function enCours(cle?: string) {
    return cle ? !!actives.value[cle] : busy.value;
  }

  async function run(action: () => Promise<unknown>, cle?: string, networkRequired = true) {
    if (enCours(cle)) return false;
    if (networkRequired && offline.value) {
      error.value = 'Tu es hors connexion. Cette action nécessite Internet; réessaie quand le réseau sera rétabli.';
      void toast(error.value, 'danger');
      return false;
    }
    if (cle) actives.value[cle] = true;
    else busy.value = true;
    error.value = '';

    try {
      await action();
      return true;
    } catch (e) {
      reportConnectionFailure(e);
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
