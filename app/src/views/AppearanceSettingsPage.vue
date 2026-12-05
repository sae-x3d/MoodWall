<template>
  <WallLayout title="Apparence" back="/parametres">
    <section class="settings-section">
      <h2>Apparence</h2>
      <ion-radio-group v-model="theme" class="theme-options" aria-label="Thème de l’application">
        <ion-radio value="light" label-placement="end">Clair</ion-radio>
        <ion-radio value="dark" label-placement="end">Sombre</ion-radio>
        <ion-radio value="system" label-placement="end">Système</ion-radio>
      </ion-radio-group>
    </section>
  </WallLayout>
</template>
<script setup lang="ts">
import { IonRadio, IonRadioGroup } from '@ionic/vue';
import { useAppearance } from '../composables/useAppearance';
import WallLayout from '../components/WallLayout.vue';
const { theme } = useAppearance();
</script>
<style scoped>
.settings-section { padding: 14px 0; }
.settings-section h2 { margin: 0 0 16px; font-size: 1rem; }
.theme-options { display: grid; gap: 8px; }
ion-radio { min-height: 48px; padding: 0 10px; border: 1px solid var(--mw-border); border-radius: 12px; }
</style>
