<template>
  <WallLayout title="Modifier le profil" back="/parametres">
    <section class="settings-section">
      <h2>Profil</h2>
      <WallSkeleton variant="form" v-if="!ready && busy" />
      <form v-else @submit.prevent="save">
        <div class="avatar-picker">
          <MemberAvatar :name="draft || name" :src="avatarDraft" large />
          <input ref="avatarPicker" hidden type="file" accept="image/jpeg,image/png,image/webp" @change="pickAvatar" />
          <ion-button type="button" fill="clear" :disabled="busy" @click="avatarPicker?.click()">Importer une photo</ion-button>
          <ion-button v-if="avatarDraft" type="button" fill="clear" :disabled="busy" @click="avatarDraft = ''">Retirer</ion-button>
        </div>
        <p v-if="avatarError" class="inline-error" role="alert">{{ avatarError }}</p>
        <ion-input v-model="draft" fill="outline" label="Pseudonyme" label-placement="floating" :maxlength="50" autocomplete="nickname" :disabled="!ready || busy" required />
        <ion-textarea v-model="bio" fill="outline" label="Bio" label-placement="floating" :disabled="!ready || busy" :maxlength="160" :counter="true" :rows="2" auto-grow helper-text="Visible par les membres sur ton profil." />
        <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
        <ion-button expand="block" type="submit" :disabled="busy || !ready || !draft.trim()">{{ busy ? 'Enregistrement…' : 'Enregistrer' }}</ion-button>
      </form>
      <ion-button v-if="!ready && !busy" fill="clear" @click="load">Réessayer</ion-button>
    </section>
  </WallLayout>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { IonButton, IonInput, IonTextarea, onIonViewWillEnter } from '@ionic/vue';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { assurerProfil, utilisateurConnecte } from '../services/auth';
import { monNom, enregistrerProfil } from '../services/moodwall';
import { prepareAvatar } from '../utils/cover';
import { useAction } from '../composables/useAction';
import { cancelOperation, completeOperation, startOperation } from '../composables/useOperationStatus';
import { useLocalAccount } from '../composables/useLocalAccount';
import { useMemberName } from '../composables/useMemberName';
import WallLayout from '../components/WallLayout.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import MemberAvatar from '../components/MemberAvatar.vue';
const router = useRouter(), route = useRoute();
const { run, busy: profileBusy, error } = useAction();
const local = useLocalAccount();
const { name } = useMemberName();
const draft = ref(''), bio = ref(''), ready = ref(false);
const avatarPreparing = ref(false), avatarDraft = ref(''), avatarError = ref('');
const avatarPicker = ref<HTMLInputElement>();
const busy = computed(() => profileBusy.value || avatarPreparing.value);
async function pickAvatar(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = '';
  if (!file || busy.value) return;
  const uid = auth.currentUser?.uid;
  avatarPreparing.value = true; avatarError.value = '';
  try { const value = await prepareAvatar(file); if (uid === auth.currentUser?.uid) avatarDraft.value = value; }
  catch (failure) { avatarError.value = failure instanceof Error ? failure.message : 'Photo illisible.'; }
  finally { avatarPreparing.value = false; }
}
async function load() {
  ready.value = false; bio.value = local.bio.value;
  await run(async () => {
    const user = utilisateurConnecte.value; if (!user) return;
    await assurerProfil(user);
    const username = await monNom(), profile = (await getDoc(doc(db, 'users', user.uid))).data();
    if (user.uid !== utilisateurConnecte.value?.uid) return;
    name.value = username; draft.value = username; avatarDraft.value = profile?.avatar || '';
    bio.value = profile?.bio ?? local.bio.value; ready.value = true;
  }, undefined, false);
}
onIonViewWillEnter(load);
async function save() {
  if (busy.value || !ready.value) return;
  const user = utilisateurConnecte.value, value = draft.value.trim();
  if (!user || !value) return;
  startOperation('Enregistrement du profil…');
  const ok = await run(async () => {
    await enregistrerProfil(user.uid, value, avatarDraft.value, bio.value.trim());
  });
  if (!ok || user.uid !== utilisateurConnecte.value?.uid) { cancelOperation(); return; }
  name.value = value; draft.value = value; local.bio.value = '';
  await completeOperation('Profil enregistré.');
  if (route.path === '/parametres/profil') await router.replace('/parametres');
}
</script>
<style scoped>
.settings-section { padding: 14px 0; }
.settings-section h2 { margin: 0 0 16px; font-size: 1rem; }
.avatar-picker { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
form { display: grid; gap: 12px; }
form ion-button { justify-self: start; margin: 0; }
</style>
