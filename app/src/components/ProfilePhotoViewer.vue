<template>
  <ion-modal :is-open="!!viewedAvatar" aria-label="Photo de profil agrandie" @didDismiss="closeAvatar">
    <div class="avatar-overlay" role="button" tabindex="0" aria-label="Fermer la photo de profil"
      @click="closeAvatar" @keydown.esc.prevent="closeAvatar" @keydown.enter.prevent="closeAvatar" @keydown.space.prevent="closeAvatar">
      <img :src="viewedAvatar" alt="Photo de profil" class="avatar-photo" draggable="false"
        @click.stop @contextmenu.prevent />
    </div>
  </ion-modal>
</template>

<script setup lang="ts">
import { IonModal } from '@ionic/vue';
import { closeAvatar, viewedAvatar } from '../composables/useImageViewer';
</script>

<style scoped>
ion-modal { --width: 100%; --height: 100%; --background: transparent; --backdrop-opacity: .9; }
ion-modal::part(backdrop) { backdrop-filter: blur(20px); }
.avatar-overlay { display: grid; place-items: center; width: 100%; height: 100%; padding: 24px; background: rgb(25 18 36 / 16%); }
.avatar-photo { width: min(76vw, 340px); aspect-ratio: 1; border: 5px solid var(--mw-surface); border-radius: 50%; object-fit: cover; box-shadow: 0 16px 56px rgb(0 0 0 / 32%); }
</style>
