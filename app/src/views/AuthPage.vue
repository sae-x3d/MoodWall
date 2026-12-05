<template>
  <ion-page class="mw-page">
    <ion-content :fullscreen="true">
      <main class="auth-shell" data-page-content>
        <section class="auth-card" :aria-labelledby="`${formId}-title`" :aria-busy="occupe">
          <p class="brand"><img src="/favicon.svg" width="36" height="36" alt="" />Moodwall</p>
          <h1 :id="`${formId}-title`">{{ inscription ? 'Créer un compte' : 'Connexion' }}</h1>

          <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
          <form @submit.prevent="soumettre">
            <ion-input v-if="inscription" v-model="username" fill="outline" label="Nom d’utilisateur"
              label-placement="floating" autocomplete="username" required :maxlength="50" :disabled="occupe" />
            <ion-input v-model="email" type="email" fill="outline" label="Adresse e-mail"
              label-placement="floating" autocomplete="email" required :disabled="occupe" />
            <ion-input v-model="password" type="password" fill="outline" label="Mot de passe"
              label-placement="floating" :autocomplete="inscription ? 'new-password' : 'current-password'"
              required :minlength="inscription ? 6 : undefined" :disabled="occupe">
              <ion-input-password-toggle slot="end" />
            </ion-input>
            <ion-input v-if="inscription" v-model="confirmation" type="password" fill="outline"
              label="Confirmer le mot de passe" label-placement="floating" autocomplete="new-password"
              required :minlength="6" :disabled="occupe">
              <ion-input-password-toggle slot="end" />
            </ion-input>
            <router-link v-if="!inscription && !occupe" class="forgot" to="/mot-de-passe-oublie">Mot de passe oublié ?</router-link>
            <ion-button expand="block" type="submit" :disabled="occupe">
              {{ occupe ? 'Patiente…' : inscription ? 'S’inscrire' : 'Se connecter' }}
            </ion-button>
          </form>

          <div class="separator">ou</div>

          <ion-button expand="block" fill="outline" :disabled="occupe" @click="google">
            <ion-icon :icon="logoGoogle" slot="start" /> Continuer avec Google
          </ion-button>

          <p class="switch">{{ inscription ? 'Déjà un compte ?' : 'Pas encore de compte ?' }}
            <router-link v-if="!occupe" :to="inscription ? '/login' : '/register'">{{ inscription ? 'Se connecter' : 'S’inscrire' }}</router-link>
          </p>
        </section>
      </main>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { IonPage, IonContent, IonInput, IonInputPasswordToggle, IonButton, IonIcon } from '@ionic/vue';
import { logoGoogle } from 'ionicons/icons';
import { connexion, inscription as creerCompte, connexionGoogle, messageErreur } from '../services/auth';
import { useFeedback } from '../composables/useFeedback';
import { authLoadingMessage, withAuthLoading } from '../composables/useAuthLoading';

const props = defineProps<{ inscription: boolean }>();
const router = useRouter();
const { toast } = useFeedback();
const formId = computed(() => props.inscription ? 'register' : 'login');
const email = ref(''), password = ref(''), username = ref(''), confirmation = ref('');
const occupe = computed(() => !!authLoadingMessage.value), error = ref('');

watch(() => props.inscription, () => {
  password.value = '';
  confirmation.value = '';
  error.value = '';
});

async function executer(action: () => Promise<unknown>, label: string) {
  if (occupe.value) return;
  error.value = '';

  try {
    await withAuthLoading(action, label, async () => {
      password.value = '';
      confirmation.value = '';
      await router.replace('/accueil');
    });
  } catch (failure) {
    error.value = messageErreur(failure);
  }
}

function soumettre() {
  if (props.inscription && !username.value.trim()) return void toast('Indique un nom d’utilisateur.', 'danger');
  if (props.inscription && password.value !== confirmation.value) return void toast('Les mots de passe ne correspondent pas.', 'danger');
  void executer(() => props.inscription ? creerCompte(username.value, email.value, password.value) : connexion(email.value, password.value),
    props.inscription ? 'Création de ton compte…' : 'Vérification de tes identifiants…');
}

function google() {
  void executer(connexionGoogle, 'Connexion avec Google…');
}
</script>

<style scoped>
ion-content { --background: var(--mw-bg); }
.auth-shell {
  min-height: 100%;
  display: grid;
  align-items: center;
  justify-items: center;
  padding: max(24px, var(--ion-safe-area-top)) 20px max(24px, var(--ion-safe-area-bottom));
}
.auth-card { width: 100%; max-width: 400px; padding: 12px 0; }
.brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  margin: 0 0 20px;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -.04em;
}
h1 { margin: 0 0 20px; font-size: 1.25rem; text-align: center; }
form { display: grid; gap: 12px; }
ion-input { --border-radius: var(--mw-radius-sm); --background: var(--mw-surface); }
ion-button { margin: 0; min-height: 46px; --border-radius: var(--mw-radius-sm); }
.separator { display: flex; align-items: center; gap: 12px; margin: 16px 0; color: var(--mw-text-muted); font-size: .85rem; }
.separator::before, .separator::after { content: ''; height: 1px; flex: 1; background: var(--mw-border); }
.switch { margin: 16px 0 0; text-align: center; font-size: .9rem; color: var(--mw-text-muted); line-height: 1.5; }
a { color: var(--mw-primary); font-weight: 600; text-decoration: none; }
.switch a { display: inline-block; padding: 12px 4px; }
.forgot { justify-self: end; display: grid; align-items: center; min-height: 44px; font-size: .85rem; }
@media (max-height: 620px) { .auth-shell { align-items: start; } }
</style>
