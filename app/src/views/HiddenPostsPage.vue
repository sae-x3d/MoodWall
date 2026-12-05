<template>
  <WallLayout title="Publications masquées" back="/parametres">
    <section class="settings-section hidden-posts-section" aria-labelledby="hidden-posts-heading">
      <h2 id="hidden-posts-heading">Publications masquées <span v-if="hiddenPosts.length">({{ hiddenPosts.length }})</span></h2>
      <p class="hidden-help">{{ error ? 'Impossible de charger les publications masquées.' : !ready ? 'Chargement des publications masquées…' : hiddenPosts.length ? 'Touche une carte pour la réafficher dans le fil.' : 'Aucune publication masquée.' }}</p>
      <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
      <div v-if="hiddenPosts.length" class="hidden-grid">
        <button v-for="post in hiddenPosts" :key="post.id" type="button" class="hidden-post" :disabled="pending || !ready" :aria-label="'Réafficher ' + post.title" @click="restoreHidden(post.id)">
          <img v-if="post.cover" :src="post.cover" alt="" loading="lazy" />
          <span v-else class="hidden-no-cover" aria-hidden="true"><ion-icon :icon="documentTextOutline" /></span>
          <b>{{ post.title }}</b>
        </button>
      </div>
    </section>
  </WallLayout>
</template>
<script setup lang="ts">
import { IonIcon } from '@ionic/vue';
import { documentTextOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import { useHiddenPosts } from '../composables/useHiddenPosts';
import { useHiddenPostActions } from '../composables/useHiddenPostActions';
const { hiddenPosts, ready, error } = useHiddenPosts();
const { restoreHidden, pending } = useHiddenPostActions();
</script>
<style scoped>
.settings-section { padding: 14px 0; }
.settings-section h2 { margin: 0 0 16px; font-size: 1rem; }
.hidden-help { color: var(--mw-text-muted); font-size: .8rem; line-height: 1.5; }
.hidden-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.hidden-post { display: flex; flex-direction: column; padding: 0; overflow: hidden; border: 1px solid var(--mw-border); border-radius: 14px; background: var(--mw-surface); color: var(--mw-text); text-align: left; font: inherit; cursor: pointer; }
.hidden-post img, .hidden-no-cover { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
.hidden-no-cover { display: grid; place-items: center; background: var(--mw-primary-soft); color: var(--mw-primary); font-size: 28px; }
.hidden-post b { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 9px 10px; font-size: .8rem; line-height: 1.4; overflow-wrap: anywhere; }
</style>
