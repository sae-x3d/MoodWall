<template>
  <WallLayout title="Retrouver mon compte" back="/login">
    <section class="reset-card">
      <span class="reset-icon"><ion-icon :icon="sent ? mailOutline : keyOutline" aria-hidden="true" /></span>
      <p class="eyebrow">UN NOUVEAU DÉPART</p>
      <h1>{{ sent ? 'Vérifie ta boîte mail' : 'Mot de passe oublié ?' }}</h1>
      <template v-if="sent"><p>Si un compte correspond à cette adresse, tu recevras un lien pour choisir un nouveau mot de passe. Pense à vérifier les courriers indésirables.</p><ion-button fill="clear" router-link="/login" aria-label="Retour à la connexion" title="Retour à la connexion"><ion-icon slot="icon-only" :icon="chevronBackOutline" aria-hidden="true" /></ion-button><ion-button expand="block" fill="clear" @click="sent = false">Utiliser une autre adresse</ion-button></template>
      <form v-else @submit.prevent="submit"><p>Indique l’adresse e-mail de ton compte pour recevoir un lien de réinitialisation.</p><ion-input v-model="email" type="email" fill="outline" label="Adresse e-mail" label-placement="floating" autocomplete="email" required :disabled="busy" /><p v-if="error" class="inline-error" role="alert">{{ error }}</p><ion-button expand="block" type="submit" :disabled="busy || !email.trim()">{{ busy ? 'Envoi en cours…' : 'Envoyer le lien' }}</ion-button></form>
    </section>
  </WallLayout>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import { IonButton, IonIcon, IonInput } from '@ionic/vue';
import { chevronBackOutline, keyOutline, mailOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import { reinitialiserMotDePasse, messageErreur } from '../services/auth';
const email = ref(''), error = ref(''), busy = ref(false), sent = ref(false);
async function submit() {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await reinitialiserMotDePasse(email.value); sent.value = true; }
  catch (failure) {
    if ((failure as { code?: string }).code === 'auth/user-not-found') sent.value = true;
    else error.value = messageErreur(failure);
  } finally { busy.value = false; }
}
</script>
<style scoped>
.reset-card { margin: 40px auto; max-width: 440px; padding: 32px 24px; border: 1px solid var(--mw-border); background: var(--mw-surface); border-radius: 24px; }
.reset-icon { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 18px; background: var(--mw-primary-soft); color: var(--mw-primary-strong); font-size: 1.8rem; margin-bottom: 24px; }
h1 { margin: 10px 0 16px; font-size: 1.8rem; letter-spacing: -0.04em; }
p { color: var(--mw-text-muted); line-height: 1.7; }
ion-input { margin: 24px 0; }
ion-button { margin-top: 14px; }
</style>
