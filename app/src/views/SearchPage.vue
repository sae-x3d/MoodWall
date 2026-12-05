<template>
  <WallLayout hide-header>
    <template #content-header>
      <form class="search-form" role="search" @submit.prevent="submit">
        <div class="search-box"><ion-icon :icon="searchOutline" aria-hidden="true" />
          <input v-model="draft" type="search" placeholder="Rechercher quelque chose" aria-label="Recherche de publications"
            maxlength="120" autocomplete="off" enterkeyhint="search" />
        </div>
        <ion-button type="submit" :disabled="loading || !draft.trim()" aria-label="Rechercher">
          <ion-spinner v-if="loading" name="crescent" />
          <span v-else>Rechercher</span>
        </ion-button>
      </form>
    </template>
    <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
    <WallSkeleton preview-only v-if="loading && !submitted" :count="2" />
    <template v-else-if="submitted">
      <h1 class="search-title">Résultats pour « {{ submitted }} »</h1>
      <p v-if="!results.length && !loading" class="search-empty">{{ hasMore ? 'Aucun résultat dans cette page. Tu peux poursuivre la recherche.' : 'Aucun récit correspondant.' }}</p>
      <PostCard v-for="post in results" :key="post.id" :post="post" :hearts="[]" :count="0" preview-only />
      <ion-button v-if="hasMore" expand="block" fill="outline" :disabled="loading" @click="nextPage">
        {{ loading ? 'Chargement…' : 'Charger d’autres résultats' }}
      </ion-button>
    </template>
    <section v-else-if="history.length" class="history" aria-labelledby="history-title">
      <div class="history-heading"><h1 id="history-title">Recherches récentes</h1><ion-button fill="clear" size="small" @click="clear">Effacer</ion-button></div>
      <ul><li v-for="term in history" :key="term">
        <button type="button" class="history-term" @click="fromHistory(term)"><ion-icon :icon="timeOutline" aria-hidden="true" />{{ term }}</button>
        <button type="button" class="history-remove" :aria-label="'Retirer ' + term + ' de l’historique'" @click="remove(term)"><ion-icon :icon="closeOutline" aria-hidden="true" /></button>
      </li></ul>
    </section>
  </WallLayout>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { IonButton, IonIcon, IonSpinner } from '@ionic/vue';
import { searchOutline, timeOutline, closeOutline } from 'ionicons/icons';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import WallLayout from '../components/WallLayout.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import PostCard from '../components/PostCard.vue';
import { useSearchHistory } from '../composables/useSearchHistory';
import { reportConnectionFailure } from '../composables/useConnectivity';
import { searchPosts } from '../services/search';
import { utilisateurConnecte, messageErreur } from '../services/auth';
import { parseSearch } from '../utils/searchTokens';
import type { Entree } from '../types/moodwall';

const route = useRoute();
const draft = ref(''), submitted = ref(''), results = ref<Entree[]>([]);
const loading = ref(false), error = ref(''), hasMore = ref(false);
const { history, remember, remove, clear } = useSearchHistory();
let cursor: QueryDocumentSnapshot | undefined;
let generation = 0;
function resetResults() {
  generation++; submitted.value = ''; results.value = [];
  error.value = ''; hasMore.value = false; cursor = undefined; loading.value = false;
}
watch(draft, resetResults, { flush: 'sync' }); // Aucun appel réseau pendant la saisie.
watch(() => utilisateurConnecte.value?.uid, () => { draft.value = ''; resetResults(); });
watch(() => route.query.q, value => {
  if (typeof value === 'string' && value !== draft.value) draft.value = value.slice(0, 120);
}, { immediate: true });
async function submit() {
  if (loading.value) return;
  const text = draft.value.trim();
  resetResults();
  if (!parseSearch(text).length) { error.value = 'Écris au moins deux lettres ou chiffres.'; return; }
  if (parseSearch(text).length > 8) { error.value = 'Limite ta recherche à huit mots.'; return; }
  remember(text);
  await request(text);
}
async function request(text: string, append = false) {
  const current = ++generation, uid = utilisateurConnecte.value?.uid;
  loading.value = true; error.value = '';
  try {
    const page = await searchPosts(text, append ? cursor : undefined);
    if (current !== generation || uid !== utilisateurConnecte.value?.uid) return;
    results.value = [...new Map([...(append ? results.value : []), ...page.posts].map(post => [post.id, post])).values()];
    cursor = page.cursor; hasMore.value = page.hasMore; submitted.value = text;
  } catch (e) {
    if (current !== generation) return;
    reportConnectionFailure(e);
    error.value = (e as { code?: string }).code === 'failed-precondition'
      ? 'La recherche attend l’activation de son index Firebase.' : messageErreur(e);
  } finally { if (current === generation) loading.value = false; }
}
async function nextPage() { if (!loading.value && hasMore.value) await request(submitted.value, true); }
async function fromHistory(term: string) { draft.value = term; await submit(); }
</script>

<style scoped>
.search-form { display: flex; align-items: center; gap: 8px; flex-shrink: 0; padding: 10px 14px; background: var(--mw-bg); }
.search-box { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; padding: 0 12px; border-radius: 15px; background: var(--mw-surface); border: 1px solid var(--mw-border); }
.search-box input { min-width: 0; width: 100%; min-height: 46px; border: 0; color: var(--mw-text); background: transparent; font: inherit; font-size: 16px; }
.search-box ion-icon { flex-shrink: 0; color: var(--mw-text-muted); }
.search-form ion-button { margin: 0; font-size: .8rem; }
.search-form ion-spinner { width: 20px; height: 20px; }
.search-title, .history-heading h1 { margin: 8px 0 12px; font-size: 1rem; }
.search-empty { color: var(--mw-text-muted); line-height: 1.6; }
.history-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.history ul { list-style: none; padding: 0; margin: 0; }
.history li { display: flex; align-items: center; gap: 8px; }
.history-term, .history-remove { min-height: 44px; background: transparent; color: var(--mw-text-muted); font: inherit; display: flex; align-items: center; gap: 12px; }
.history-term { flex: 1; min-width: 0; text-align: left; overflow-wrap: anywhere; }
.history-remove { justify-content: center; width: 44px; flex-shrink: 0; }
</style>
