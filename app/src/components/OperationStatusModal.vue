<template>
  <ion-modal :is-open="status !== 'idle'" aria-label="État de l’enregistrement" :backdrop-dismiss="false" :keyboard-close="false">
    <div class="status-content" role="status" aria-live="polite">
      <ion-spinner v-if="status === 'loading'" name="crescent" aria-hidden="true" />
      <ion-icon v-else :icon="checkmarkCircleOutline" aria-hidden="true" />
      <p>{{ message }}</p>
    </div>
  </ion-modal>
</template>

<script setup lang="ts">
import { IonIcon, IonModal, IonSpinner } from '@ionic/vue';
import { checkmarkCircleOutline } from 'ionicons/icons';
import { useOperationStatus } from '../composables/useOperationStatus';

const { status, message } = useOperationStatus();
</script>

<style scoped>
ion-modal { --width: min(260px, calc(100vw - 48px)); --height: min(260px, calc(100vw - 48px)); --border-radius: 24px; --background: var(--mw-surface); --backdrop-opacity: .55; }
ion-modal::part(backdrop) { backdrop-filter: blur(8px); }
.status-content { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; width: 100%; height: 100%; padding: 24px; color: var(--mw-text); text-align: center; }
ion-spinner, ion-icon { width: 44px; height: 44px; color: var(--mw-primary); }
ion-icon { color: var(--mw-success); }
p { margin: 0; font-size: .95rem; font-weight: 650; }
</style>
