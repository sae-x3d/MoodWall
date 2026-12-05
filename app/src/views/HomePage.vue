<template>
  <WallLayout class="home-page" compose hide-header :refresh="refresh">
    <div class="compose-line">
      <router-link to="/publier" class="compose-prompt"><MemberAvatar :src="avatar" :name="name" class="compose-avatar" />
        <span class="compose-label">Un moment à raconter ?</span><ion-icon :icon="createOutline" aria-hidden="true" />
      </router-link>
      <ion-button fill="clear" :disabled="refreshing || !loaded || isOffline" aria-label="Actualiser le fil" @click="refresh">
        <ion-icon slot="icon-only" :icon="refreshOutline" />
      </ion-button>
    </div>
    <WallState v-if="loadError" role="alert" :icon="cloudOfflineOutline" title="Connexion interrompue" :message="loadError">
      <ion-button fill="outline" @click="retry">Réessayer</ion-button>
    </WallState>
    <WallSkeleton v-else-if="!loaded || refreshing" :count="3" />
    <WallState v-else-if="!feed.length && !hasMore" :icon="albumsOutline" :title="timeline.length ? 'Tes publications sont masquées' : 'Une histoire commence ici'"
      :message="timeline.length ? 'Retrouve-les dans les paramètres pour les réafficher.' : 'Partage la première publication de Moodwall.'"><ion-button v-if="timeline.length" router-link="/parametres">Publications masquées</ion-button><ion-button v-else router-link="/publier">Écrire une publication</ion-button></WallState>
    <template v-else><PostCard v-for="post in feed" :key="post.id" :post="post"
      :hearts="reactionsDuPost(post.id)" :count="nbCommentaires(post.id)" long-press-actions /></template>
    <p v-if="loaded && loadMoreError" class="inline-error" role="alert">{{ loadMoreError }}</p>
    <ion-button v-if="loaded && hasMore" expand="block" fill="clear" :disabled="loadingMore || refreshing || isOffline" @click="loadMore">
      {{ loadingMore ? 'Chargement…' : loadMoreError ? 'Réessayer de charger' : 'Voir plus de moments' }}
    </ion-button>
    <p v-else-if="loaded && feed.length" class="end-of-feed">Tu as vu toutes les publications.</p>
    <ion-infinite-scroll :disabled="!hasMore || !loaded || refreshing || !!loadError || !!loadMoreError || isOffline" threshold="100px" @ionInfinite="loadNext">
      <ion-infinite-scroll-content loading-text="Chargement…" />
    </ion-infinite-scroll>
  </WallLayout>
</template>
<script setup lang="ts">
import { IonButton, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, type InfiniteScrollCustomEvent } from '@ionic/vue';
import { createOutline, refreshOutline, cloudOfflineOutline, albumsOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import WallState from '../components/WallState.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import MemberAvatar from '../components/MemberAvatar.vue';
import PostCard from '../components/PostCard.vue';
import { computed } from 'vue';
import { useHiddenPosts } from '../composables/useHiddenPosts';
import { useWall } from '../composables/useWall';
import { useMemberName } from '../composables/useMemberName';
const { name, avatar } = useMemberName();
const { isOffline, timeline, hasMore, loadingMore, loadMoreError, loadMore, loaded, loadError, retry, refreshing, refresh, reactionsDuPost, nbCommentaires } = useWall();
const { hiddenIds } = useHiddenPosts();
const feed = computed(() => timeline.value.filter(post => !hiddenIds.value.has(post.id)));
async function loadNext(event: InfiniteScrollCustomEvent) {
  try { await loadMore(); } finally { await event.target.complete(); }
}
</script>
<style scoped>
.compose-line { display: flex; align-items: center; gap: 6px; padding: 0 3px 12px; }
.compose-prompt { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; min-height: 44px; color: var(--mw-text-muted); text-decoration: none; font-size: .85rem; }
.compose-label { flex: 1; }
.compose-avatar { width: 30px; height: 30px; font-size: .85rem; }
.compose-line ion-button { margin: 0; --padding-start: 6px; --padding-end: 6px; --color: var(--mw-text-muted); }
.end-of-feed { margin: 18px 0; text-align: center; color: var(--mw-text-muted); font-size: .8rem; }
</style>
