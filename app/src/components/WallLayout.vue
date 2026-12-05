<template>
  <ion-page class="mw-page">
    <ion-header v-if="!hideHeader" class="ion-no-border">
      <ion-toolbar>
        <ion-buttons v-if="back" slot="start">
          <ion-back-button :default-href="back" text="" :icon="chevronBackOutline" aria-label="Retour" title="Retour" />
        </ion-buttons>
        <ion-title>
          <span v-if="title === 'Moodwall'" class="wordmark"><img src="/favicon.svg" alt="" width="30" height="30" />{{ title }}</span>
          <template v-else>{{ title }}</template>
        </ion-title>
        <ion-buttons v-if="$slots.actions" slot="end">
          <slot name="actions" />
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <slot name="content-header" />
    <ion-content>
      <ion-refresher v-if="refresh" slot="fixed" @ionRefresh="handleRefresh">
        <ion-refresher-content pulling-text="Tire pour actualiser" refreshing-text="Actualisation…" />
      </ion-refresher>
      <div data-page-content class="page" :class="{ 'with-compose': compose }"><OfflineNotice /><slot /></div>
      <slot name="fixed" />
      <ion-fab v-if="compose" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button aria-label="Écrire une publication" @click="router.push('/publier')">
          <ion-icon :icon="addOutline" aria-hidden="true" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
    <slot name="footer" />
  </ion-page>
</template>

<script setup lang="ts">
import { IonFab, IonFabButton, IonIcon, IonPage, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonContent, IonRefresher, IonRefresherContent, type RefresherCustomEvent } from '@ionic/vue';

import { addOutline, chevronBackOutline } from 'ionicons/icons';
import { useRouter } from 'vue-router';
import OfflineNotice from './OfflineNotice.vue';

const router = useRouter();
const props = withDefaults(defineProps<{ hideHeader?: boolean; compose?: boolean; title?: string; back?: string; refresh?: () => Promise<void> }>(), { title: 'Moodwall', back: undefined });
async function handleRefresh(event: RefresherCustomEvent) {
  try { await props.refresh?.(); } finally { await event.target.complete(); }
}
</script>

<style scoped>
ion-toolbar { --background: var(--mw-bg); --border-color: var(--mw-border); --min-height: 56px; }
ion-title { font-weight: 800; letter-spacing: -0.04em; font-size: 1.25rem; }
.wordmark { display: inline-flex; align-items: center; gap: 9px; vertical-align: middle; }
ion-back-button { min-width: 44px; min-height: 44px; }
.page { max-width: var(--mw-max-width); margin: 0 auto; padding: 10px 12px 32px; }
.with-compose { padding-bottom: calc(88px + var(--ion-safe-area-bottom, 0px)); }
ion-fab-button { --border-radius: 18px; }
</style>
