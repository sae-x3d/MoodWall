<template>
  <p v-if="offline" class="offline-notice" role="status"><ion-icon :icon="cloudOfflineOutline" aria-hidden="true" /><span>Hors ligne · contenu déjà chargé</span></p>
</template>
<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import { IonIcon } from '@ionic/vue';
import { cloudOfflineOutline } from 'ionicons/icons';
const offline = ref(!navigator.onLine);
function update() { offline.value = !navigator.onLine; }
onMounted(() => { update(); window.addEventListener('online', update); window.addEventListener('offline', update); });
onUnmounted(() => { window.removeEventListener('online', update); window.removeEventListener('offline', update); });
</script>
<style scoped>
.offline-notice { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0 0 12px; padding: 9px 12px; border: 1px solid var(--mw-border); border-radius: 12px; background: var(--mw-surface-muted); color: var(--mw-text); font-size: .8rem; }
ion-icon { flex-shrink: 0; font-size: 18px; }
</style>
