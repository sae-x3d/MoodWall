<template>
  <WallLayout title="Paramètres" back="/profil">
    <nav class="settings-menu" aria-label="Menu des paramètres">
      <router-link v-for="item in items" :key="item.to" :to="item.to" class="settings-link">
        <span class="menu-icon"><ion-icon :icon="item.icon" aria-hidden="true" /></span>
        <span>{{ item.label }}</span><ion-icon class="menu-chevron" :icon="chevronForwardOutline" aria-hidden="true" />
      </router-link>
      <button type="button" class="settings-link logout" :disabled="busy" @click="logout">
        <span class="menu-icon"><ion-spinner v-if="busy" name="crescent" /><ion-icon v-else :icon="logOutOutline" aria-hidden="true" /></span>
        <span>{{ busy ? 'Déconnexion…' : 'Se déconnecter' }}</span>
      </button>
    </nav>
    <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
    <router-link class="help-link" to="/aide">Aide et à propos</router-link>
  </WallLayout>
</template>
<script setup lang="ts">
import { useRouter } from 'vue-router';
import { IonIcon, IonSpinner } from '@ionic/vue';
import { personOutline, lockClosedOutline, colorPaletteOutline, eyeOffOutline, logOutOutline, chevronForwardOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import { deconnexion } from '../services/auth';
import { useAction } from '../composables/useAction';
import { useFeedback } from '../composables/useFeedback';
const router = useRouter();
const { run, busy, error } = useAction();
const { confirmer } = useFeedback();
const items = [
  { to: '/parametres/profil', label: 'Modifier le profil', icon: personOutline },
  { to: '/parametres/mot-de-passe', label: 'Modifier le mot de passe', icon: lockClosedOutline },
  { to: '/parametres/apparence', label: 'Apparence', icon: colorPaletteOutline },
  { to: '/parametres/publications-masquees', label: 'Publications masquées', icon: eyeOffOutline },
];
let confirmingLogout = false;
async function logout() {
  if (busy.value || confirmingLogout) return;
  confirmingLogout = true;
  try {
    if (!(await confirmer('Tu pourras retrouver ton espace en te reconnectant.', 'Se déconnecter ?', 'Se déconnecter'))) return;
    await run(async () => { await deconnexion(); await router.replace('/login'); }, undefined, false);
  } finally { confirmingLogout = false; }
}
</script>
<style scoped>
.settings-menu { margin: 6px 0 16px; padding: 6px 14px; border: 1px solid var(--mw-border); border-radius: 24px; background: var(--mw-surface); box-shadow: var(--mw-shadow); overflow: hidden; }
.settings-link { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 72px; padding: 12px 0; border: 0; background: transparent; color: var(--mw-text); text-decoration: none; text-align: left; font: inherit; font-weight: 600; cursor: pointer; }
.settings-link + .settings-link { border-top: 1px solid var(--mw-border); }
.menu-icon { display: grid; place-items: center; flex-shrink: 0; width: 40px; height: 40px; border-radius: 13px; color: var(--mw-primary-strong); background: var(--mw-primary-soft); }
.menu-icon ion-icon { font-size: 21px; }
.menu-chevron { flex-shrink: 0; margin-left: auto; font-size: 18px; color: var(--mw-text-muted); }
.logout { color: var(--mw-danger); }
.logout .menu-icon { color: var(--mw-danger); background: var(--mw-heart-soft); }
.logout:disabled { opacity: .6; cursor: default; }
ion-spinner { width: 20px; height: 20px; }
.help-link { display: block; width: fit-content; margin: 0 auto; padding: 12px; color: var(--mw-text-muted); font-size: .8rem; text-decoration: none; }
</style>
