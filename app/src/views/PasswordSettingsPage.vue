<template>
  <WallLayout title="Mot de passe" back="/parametres">
    <section class="settings-section" aria-labelledby="password-heading">
      <h2 id="password-heading">{{ hasPassword ? 'Modifier le mot de passe' : 'Définir un mot de passe' }}</h2>
      <form @submit.prevent="savePassword">
        <ion-input v-if="hasPassword" v-model="oldPassword" type="password" fill="outline"
          label="Mot de passe actuel" label-placement="floating" autocomplete="current-password"
          required :disabled="busy"><ion-input-password-toggle slot="end" /></ion-input>
        <ion-input v-model="newPassword" type="password" fill="outline"
          label="Nouveau mot de passe" label-placement="floating" autocomplete="new-password"
          required :minlength="6" :disabled="busy"><ion-input-password-toggle slot="end" /></ion-input>
        <ion-input v-model="passwordConfirmation" type="password" fill="outline"
          label="Confirmer le nouveau mot de passe" label-placement="floating" autocomplete="new-password"
          required :minlength="6" :disabled="busy"><ion-input-password-toggle slot="end" /></ion-input>
        <p v-if="!hasPassword" class="password-note">Confirme ton compte Google pour ajouter un mot de passe Moodwall.</p>
        <p v-if="passwordError" class="inline-error" role="alert">{{ passwordError }}</p>
        <ion-button type="submit" :disabled="busy || !newPassword || !passwordConfirmation || (hasPassword && !oldPassword)">
          <ion-spinner v-if="passwordBusy" slot="start" name="crescent" />
          {{ passwordBusy ? 'Enregistrement…' : 'Enregistrer le mot de passe' }}
        </ion-button>
      </form>
    </section>
  </WallLayout>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { IonButton, IonInput, IonInputPasswordToggle, IonSpinner, onIonViewWillLeave } from '@ionic/vue';
import { enregistrerMotDePasse, utilisateurConnecte } from '../services/auth';
import { useAction } from '../composables/useAction';
import { cancelOperation, completeOperation, startOperation } from '../composables/useOperationStatus';
import WallLayout from '../components/WallLayout.vue';
const router = useRouter(), route = useRoute();
const { run, busy, error: passwordError } = useAction();
const passwordBusy = busy;
const oldPassword = ref(''), newPassword = ref(''), passwordConfirmation = ref('');
const hasPassword = computed(() => utilisateurConnecte.value?.providerData.some(provider => provider.providerId === 'password') ?? false);
function clearPasswords() { oldPassword.value = ''; newPassword.value = ''; passwordConfirmation.value = ''; passwordError.value = ''; }
watch(() => utilisateurConnecte.value?.uid, clearPasswords);
onIonViewWillLeave(clearPasswords);
async function savePassword() {
  if (busy.value) return;
  const wasLinked = hasPassword.value, uid = utilisateurConnecte.value?.uid;
  if (!uid) return;
  startOperation('Mise à jour du mot de passe…');
  const ok = await run(async () => {
    await enregistrerMotDePasse(oldPassword.value, newPassword.value, passwordConfirmation.value);
  });
  if (!ok || uid !== utilisateurConnecte.value?.uid) { cancelOperation(); return; }
  clearPasswords();
  await completeOperation(wasLinked ? 'Mot de passe modifié.' : 'Mot de passe ajouté.');
  if (route.path === '/parametres/mot-de-passe') await router.replace('/parametres');
}
</script>
<style scoped>
.settings-section { padding: 14px 0; }
.settings-section h2 { margin: 0 0 16px; font-size: 1rem; }
form { display: grid; gap: 12px; }
form ion-button { justify-self: start; margin: 0; }
.password-note { margin: 0; color: var(--mw-text-muted); font-size: .85rem; line-height: 1.5; }
ion-spinner { width: 18px; height: 18px; }
</style>
