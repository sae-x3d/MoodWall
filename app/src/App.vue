<template>
  <ion-app>
    <ion-router-outlet :key="utilisateurConnecte?.uid || 'anonymous'" />
    <ion-loading :is-open="!!authLoadingMessage" :message="authLoadingMessage"
      spinner="crescent" :backdrop-dismiss="false" :keyboard-close="true" />
    <ImageViewer />
    <ProfilePhotoViewer />
    <OperationStatusModal />
  </ion-app>
</template>

<script setup lang="ts">
import { IonApp, IonRouterOutlet, IonLoading, useBackButton, useIonRouter } from '@ionic/vue';
import { authLoadingMessage } from './composables/useAuthLoading';
import { utilisateurConnecte } from './services/auth';
import { useAppearance } from './composables/useAppearance';

import ImageViewer from './components/ImageViewer.vue';
import ProfilePhotoViewer from './components/ProfilePhotoViewer.vue';
import OperationStatusModal from './components/OperationStatusModal.vue';
import { useRoute, useRouter } from 'vue-router';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

useAppearance();
const route = useRoute(), router = useRouter();
const ionRouter = useIonRouter();
useBackButton(10, async () => {
  if (ionRouter.canGoBack()) { ionRouter.back(); return; }
  if (route.path === '/register' || route.path === '/mot-de-passe-oublie') {
    await router.replace('/login');
  } else if (route.path !== '/accueil' && route.path !== '/login') {
    await router.replace('/accueil');
  } else if (Capacitor.isNativePlatform()) {
    await App.exitApp();
  }
});
</script>
