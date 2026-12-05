<template>
  <WallLayout :refresh="refresh" compose hide-header>
    <section class="identity" aria-labelledby="profile-name">
      <button v-if="avatar" type="button" class="profile-avatar-button" aria-label="Afficher la photo de profil" @click="openAvatar(avatar)">
        <MemberAvatar :src="avatar" :name="name" />
      </button>
      <MemberAvatar v-else :name="name" />
      <div class="identity-body">
        <h1 id="profile-name">{{ name || 'Mon profil' }}</h1>
        <p v-if="loaded && !loadError" class="profile-stats">
          {{ mine.length }} publication{{ mine.length > 1 ? 's' : '' }} ·
          {{ receivedHearts }} cœur{{ receivedHearts > 1 ? 's' : '' }} reçu{{ receivedHearts > 1 ? 's' : '' }}
        </p>
      </div>
      <ion-button fill="clear" router-link="/parametres" aria-label="Paramètres du profil">
        <ion-icon slot="icon-only" :icon="settingsOutline" />
      </ion-button>
      <p v-if="bio" class="bio">{{ bio }}</p>
    </section>
    <ion-segment :value="section" @ionChange="changeSection" aria-label="Contenu du profil">
      <ion-segment-button value="posts"><ion-label>Publications</ion-label></ion-segment-button>
      <ion-segment-button value="favoris"><ion-label>Favoris</ion-label></ion-segment-button>
    </ion-segment>
    <WallState v-if="loadError" role="alert" :icon="cloudOfflineOutline" :message="loadError"><ion-button fill="outline" @click="retry">Réessayer</ion-button></WallState>
    <WallSkeleton v-else-if="!loaded || refreshing" />
    <WallState v-else-if="!displayed.length" :icon="section === 'favoris' ? bookmarkOutline : createOutline"
      :title="section === 'favoris' ? 'Aucun favori' : 'Aucune publication'">
      <ion-button :router-link="section === 'favoris' ? '/accueil' : '/publier'">{{ section === 'favoris' ? 'Explorer le fil' : 'Écrire une publication' }}</ion-button>
    </WallState>
    <template v-else>
      <PostCard v-for="p in displayed.slice(0, limit)" :key="p.id" :post="p" :hearts="reactionsDuPost(p.id)" :count="nbCommentaires(p.id)" />
      <ion-button v-if="displayed.length > limit" expand="block" fill="outline" @click="limit += 12">Voir plus</ion-button>
    </template>
  </WallLayout>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { IonButton, IonIcon, IonLabel, IonSegment, IonSegmentButton, onIonViewWillEnter } from '@ionic/vue';
import { bookmarkOutline, cloudOfflineOutline, createOutline, settingsOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import WallState from '../components/WallState.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import PostCard from '../components/PostCard.vue';
import MemberAvatar from '../components/MemberAvatar.vue';
import { openAvatar } from '../composables/useImageViewer';
import { useWall } from '../composables/useWall';
import { useMemberName } from '../composables/useMemberName';
import { useLocalAccount } from '../composables/useLocalAccount';
import { utilisateurConnecte } from '../services/auth';

const route = useRoute(), router = useRouter();
const section = computed(() => route.query.section === 'favoris' ? 'favoris' : 'posts');
const { bookmarks } = useLocalAccount();
const { feed, loaded, loadError, retry, refresh, refreshing, reactionsDuPost, nbCommentaires } = useWall({ extraIds: () => section.value === 'favoris' ? bookmarks.value : [] });
const { name, avatar, bio } = useMemberName();
const limit = ref(12);
const mine = computed(() => feed.value.filter(post => post.user_id === utilisateurConnecte.value?.uid));
const receivedHearts = computed(() => mine.value.reduce((total, post) => total + reactionsDuPost(post.id).length, 0));
const displayed = computed(() => section.value === 'favoris' ? feed.value.filter(post => bookmarks.value.includes(post.id)) : mine.value);
watch(section, () => { limit.value = 12; });
onIonViewWillEnter(() => {
  if (route.query.section === 'compte') { void router.replace('/parametres'); return; }
});
function changeSection(event: CustomEvent) {
  if (route.path !== '/profil') return;
  void router.replace(event.detail.value === 'favoris' ? '/profil?section=favoris' : '/profil');
}
</script>

<style scoped>
.identity {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px 12px;
  padding: 8px 0 16px;
}
.identity-body h1 { margin: 0; font-size: 1.25rem; overflow-wrap: anywhere; }
.profile-avatar-button { display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: transparent; cursor: zoom-in; }
.profile-stats, .local-note { color: var(--mw-text-muted); font-size: .85rem; line-height: 1.5; }
.profile-stats { margin: 3px 0 0; }
.bio { grid-column: 1 / -1; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
ion-segment { margin-bottom: 12px; padding: 3px; border-radius: 12px; --background: var(--mw-surface-muted); }
ion-segment-button { min-height: 44px; }
.local-note { margin: 0 0 12px; }
</style>
