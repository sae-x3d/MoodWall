<template>
  <ion-page ref="tabsPage" class="tabs-page">
    <header class="brand-header"><span class="brand">Moodwall<span aria-hidden="true">•</span></span></header>
    <ion-tabs>
      <ion-tab-bar slot="top">
        <ion-tab-button tab="accueil" href="/accueil" aria-label="Fil" title="Fil" @click.capture="scrollHomeToTop"><ion-icon :icon="homeOutline" /></ion-tab-button>
        <ion-tab-button tab="recherche" href="/recherche" aria-label="Recherche" title="Recherche"><ion-icon :icon="searchOutline" /></ion-tab-button>
        <ion-tab-button tab="activite" href="/activite" aria-label="Activité" title="Activité"><ion-icon :icon="notificationsOutline" /><ActivityBadge v-if="activityStarted" /></ion-tab-button>
        <ion-tab-button tab="profil" href="/profil" aria-label="Profil" title="Profil"><ion-icon :icon="personCircleOutline" /></ion-tab-button>
      </ion-tab-bar>
      <ion-router-outlet />
    </ion-tabs>
  </ion-page>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { IonPage, IonTabs, IonRouterOutlet, IonTabBar, IonTabButton, IonIcon } from '@ionic/vue';
import { homeOutline, searchOutline, notificationsOutline, personCircleOutline } from 'ionicons/icons';
import ActivityBadge from '../components/ActivityBadge.vue';
const route = useRoute();
const router = useRouter();
const tabsPage = ref<{ $el: HTMLElement }>();
function scrollHomeToTop() {
  if (router.currentRoute.value.path !== '/accueil') return;
  const content = tabsPage.value?.$el.querySelector<HTMLIonContentElement>('.home-page ion-content');
  const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
  void content?.scrollToTop(duration);
}
const activityStarted = ref(false);
watch(() => route.path, path => { if (path !== '/recherche') activityStarted.value = true; }, { immediate: true });
</script>
<style scoped>
.tabs-page { --mw-nav-height: 66px; }
.brand-header { position: absolute; z-index: 2; top: 0; left: max(14px, var(--ion-safe-area-left, 0px)); height: calc(var(--mw-nav-height) + var(--ion-safe-area-top, 0px)); box-sizing: border-box; padding-top: calc(4px + var(--ion-safe-area-top, 0px)); padding-bottom: 6px; display: flex; align-items: center; }
.brand { display: block; transform: translateY(5px); line-height: 1; color: var(--mw-text); text-decoration: none; font-size: 1.35rem; letter-spacing: -.06em; font-weight: 800; white-space: nowrap; }
.brand span { color: var(--mw-primary); }
ion-tab-bar { height: calc(var(--mw-nav-height) + var(--ion-safe-area-top, 0px)); box-sizing: border-box; flex-shrink: 0; padding: calc(4px + var(--ion-safe-area-top, 0px)) max(8px, var(--ion-safe-area-right, 0px)) 6px 134px; border: 0; box-shadow: inset 0 -1px 0 var(--mw-border); --background: var(--mw-bg); }
ion-tab-button { min-width: 0; min-height: 46px; --padding-start: 0; --padding-end: 0; --ripple-color: var(--mw-primary-soft); }
ion-tab-button ion-icon { font-size: 22px; }
ion-tab-button.tab-selected::part(native) { background: var(--mw-primary-soft); border-radius: 14px; }
ion-router-outlet { --ion-safe-area-top: 0px; }
</style>
