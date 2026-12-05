<template>
  <WallLayout compose title="Notifications" :refresh="refresh">
    <template #actions>
      <ion-button v-if="unread" fill="clear" @click="markAllRead">Tout marquer comme lu</ion-button>
    </template>
    <WallState v-if="loadError" :icon="cloudOfflineOutline" title="Chargement interrompu" :message="loadError" role="alert"><ion-button @click="retry">Réessayer</ion-button></WallState>
    <WallSkeleton variant="compact" v-else-if="!loaded || refreshing" />
    <WallState v-else-if="!activities.length" :icon="notificationsOutline" title="Aucune interaction pour le moment" />
    <ul v-else class="activity-list">
      <li v-for="item in activities.slice(0, limit)" :key="item.id" class="activity-row" :class="{ unread: isActivityUnread(item) }">
        <router-link :to="activityTarget(item)" class="activity-item" @click="markActivityRead(item)">
          <span class="activity-icon" :class="item.type"><ion-icon :icon="activityIcon(item.type)" /></span>
          <div class="activity-content">
            <p><b>{{ item.actorsLabel }}</b> {{ item.action }} « {{ item.title }} »</p>
            <span class="activity-time">{{ formatRelative(item.timestamp) }}</span>
          </div>
          <span v-if="isActivityUnread(item)" class="unread-dot" aria-label="Non lu"></span>
        </router-link>
        <ion-button class="delete-notification" fill="clear"
          :aria-label="item.type === 'heart' || item.type === 'commentHeart' ? 'Supprimer la notification de J’aime' : `Supprimer la notification de ${item.author}`" title="Supprimer la notification"
          @click="removeNotification(item)">
          <ion-icon slot="icon-only" :icon="trashOutline" />
        </ion-button>
      </li>
    </ul>
    <ion-button v-if="activities.length > limit" expand="block" fill="outline" @click="limit += 20">Voir plus</ion-button>
  </WallLayout>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { toastController, IonButton, IonIcon } from '@ionic/vue';
import { trashOutline, atOutline, personAddOutline, returnDownForwardOutline, chatbubbleOutline, cloudOfflineOutline, heartOutline, notificationsOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import WallState from '../components/WallState.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import { useActivity } from '../composables/useActivity';
import { utilisateurConnecte } from '../services/auth';
import type { ActivityItem, ActivityType } from '../utils/activities';
import { formatRelative } from '../utils/format';
const { restoreActivity, hideActivity, markActivityRead, activities, unread, isActivityUnread, markAllRead, loaded, loadError, retry, refreshing, refresh } = useActivity();
const limit = ref(20);
function activityIcon(type: ActivityType) {
  return type === 'heart' || type === 'commentHeart' ? heartOutline : type === 'mention' ? atOutline
    : type === 'tag' ? personAddOutline : type === 'reply' ? returnDownForwardOutline : chatbubbleOutline;
}
function activityTarget(item: ActivityItem) {
  return { path: '/publication/' + item.postId, query: item.commentId ? { comment: item.commentId } : {} };
}
async function removeNotification(item: ActivityItem) {
  const id = item.id;
  const uid = utilisateurConnecte.value?.uid;
  hideActivity(item);
  const toast = await toastController.create({
    message: 'Notification supprimée.', duration: 5000, position: 'bottom',
    buttons: [{ text: 'Annuler', handler: () => {
      if (uid === utilisateurConnecte.value?.uid) restoreActivity(id);
    } }],
  });
  await toast.present();
}
</script>

<style scoped>
.activity-list { list-style: none; padding: 0; margin: 0 0 16px; display: grid; gap: 10px; }
.activity-row { display: flex; align-items: center; border: 1px solid var(--mw-border); border-radius: var(--mw-radius); background: var(--mw-surface); }
.activity-row.unread { border-color: var(--mw-border-strong); background: var(--mw-unread-bg); }
.activity-item { display: flex; flex: 1; min-width: 0; align-items: flex-start; gap: 12px; padding: 12px; text-decoration: none; color: var(--mw-text); border-radius: inherit; }
.delete-notification { flex-shrink: 0; margin: 0 4px 0 0; min-width: 44px; min-height: 44px; --padding-start: 10px; --padding-end: 10px; --color: var(--mw-text-muted); }
.delete-notification ion-icon { font-size: 18px; }
.activity-icon { display: grid; place-items: center; flex-shrink: 0; width: 42px; height: 42px; border-radius: 14px; background: var(--mw-primary-soft); color: var(--mw-primary-strong); font-size: 1.3rem; }
.activity-icon.heart, .activity-icon.commentHeart { color: var(--mw-danger); background: var(--mw-heart-soft); }
.activity-content { min-width: 0; flex: 1; overflow-wrap: anywhere; }
.activity-content p { margin: 0 0 2px; line-height: 1.5; font-size: 0.9rem; }
.activity-time { color: var(--mw-text-muted); font-size: 0.75rem; }
.unread-dot { flex-shrink: 0; width: 7px; height: 7px; border-radius: 50%; background: var(--mw-primary); margin-top: 7px; }
</style>
