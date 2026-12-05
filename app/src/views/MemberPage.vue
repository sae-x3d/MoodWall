<template>
  <WallLayout :refresh="refresh" title="Profil du membre" back="/accueil">
    <section v-if="loaded" class="member-header"><button v-if="avatar" type="button" class="profile-avatar-button" aria-label="Afficher la photo de profil" @click="openAvatar(avatar)"><MemberAvatar :src="avatar" :name="name" large /></button><MemberAvatar v-else :name="name" large /><p class="eyebrow">DANS LA COMMUNAUTÉ</p><h1>{{ name }}</h1><p v-if="publicProfile?.bio" class="member-bio">{{ publicProfile.bio }}</p><p>{{ posts.length }} publication{{ posts.length > 1 ? 's' : '' }} sur Moodwall</p></section>
    <WallState v-if="loadError" role="alert" :icon="cloudOfflineOutline" :message="loadError"><ion-button @click="retry">Réessayer</ion-button></WallState>
    <WallSkeleton v-else-if="!loaded || refreshing" />
    <WallState v-else-if="!posts.length" :icon="personOutline" title="Aucune publication disponible" message="Les publications de ce membre apparaîtront ici." />
    <template v-else><PostCard v-for="p in posts.slice(0, limit)" :key="p.id" :post="p" :hearts="reactionsDuPost(p.id)" :count="nbCommentaires(p.id)" /><ion-button v-if="posts.length > limit" expand="block" fill="outline" @click="limit += 12">Voir plus</ion-button></template>
  </WallLayout>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { IonButton } from '@ionic/vue';
import { cloudOfflineOutline, personOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import MemberAvatar from '../components/MemberAvatar.vue';
import { openAvatar } from '../composables/useImageViewer';
import PostCard from '../components/PostCard.vue';
import WallState from '../components/WallState.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import { utilisateurConnecte } from '../services/auth';
import { useWall } from '../composables/useWall';
const props = defineProps<{ id: string }>();
const { feed, loaded, loadError, retry, refresh, refreshing, reactionsDuPost, nbCommentaires } = useWall({ authorId: () => props.id });
const posts = computed(() => feed.value.filter(post => post.user_id === props.id));
const publicProfile = ref<{ username?: string; avatar?: string; bio?: string }>();
const name = computed(() => publicProfile.value?.username || posts.value[0]?.auteur || 'Membre');
const avatar = computed(() => publicProfile.value?.avatar || posts.value[0]?.avatar || '');
watch(() => [props.id, utilisateurConnecte.value?.uid] as const, ([id, uid], _, onCleanup) => {
  publicProfile.value = undefined;
  if (!uid) return;
  const stop = onSnapshot(doc(db, 'publicProfiles', id), snapshot => {
    publicProfile.value = snapshot.data();
  }, () => { publicProfile.value = undefined; });
  onCleanup(stop);
}, { immediate: true });
const limit = ref(12);
watch(() => props.id, () => { limit.value = 12; });
</script>
<style scoped>
.member-bio { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 100%; line-height: 1.5; }
.member-header { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 32px 20px; background: var(--mw-surface); border: 1px solid var(--mw-border); border-radius: 24px; margin: 8px 0 24px; }
.profile-avatar-button { display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: transparent; cursor: zoom-in; }
.member-header .eyebrow { margin-top: 20px; }
.member-header h1 { margin: 8px 0; font-size: 1.8rem; overflow-wrap: anywhere; max-width: 100%; }
.member-header > p:last-child { margin: 0; color: var(--mw-text-muted); }
</style>
