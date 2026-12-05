<template>
  <WallLayout :title="id ? 'Modifier' : 'Écrire'" :back="id ? '/publication/' + id : '/accueil'">
    <WallState v-if="error && !ready" role="alert" tone="danger" :icon="alertCircleOutline"
      title="Chargement impossible" :message="error">
      <ion-button fill="outline" @click="charger"><ion-icon :icon="refreshOutline" slot="start" />Réessayer</ion-button>
    </WallState>

    <ion-card v-else-if="ready" class="editor">
      <ion-card-content>
        <div class="editor-author"><MemberAvatar :src="avatar" :name="author" /><div><b>{{ author }}</b><span>Visible par la communauté</span></div></div>
        <div class="editor-switch"><ion-button :fill="preview ? 'clear' : 'solid'" size="small" @click="preview = false">Écrire</ion-button><ion-button :fill="preview ? 'solid' : 'clear'" size="small" @click="preview = true">Aperçu</ion-button></div>
        <div v-if="preview" class="preview"><img v-if="cover" class="cover-preview" :src="cover" alt="Couverture du récit" /><p class="eyebrow">APERÇU DE TA PUBLICATION</p><h2>{{ title.trim() || 'Le titre de ton histoire' }}</h2><CommentText :content="content.trim() || 'Ton message apparaîtra ici…'" :mentions="taggedPeople" :mention-everyone="previewBroadcast" /><StoryLabels :mood="mood" :tags="tags" /><ion-button expand="block" :disabled="busy || preparing || !!tagError || !title.trim() || !content.trim()" @click="save">{{ busy ? 'Enregistrement…' : id ? 'Enregistrer' : 'Publier' }}</ion-button></div>
        <form v-else @submit.prevent="save">
          <ion-input v-model="title" fill="outline" label="Titre" label-placement="floating"
            required :maxlength="255" :counter="true" :disabled="busy" />
          <ion-textarea ref="messageInput" v-model="content" fill="outline" label="Message" label-placement="floating"
            :rows="8" auto-grow required :maxlength="5000" :counter="true" :disabled="busy" class="message" @ionInput="findMention" @click="findMention" @keyup="findMention" @keydown.esc="mentionQuery = null" />
          <MentionSuggestions :suggestions="suggestions" @select="selectMention" />
          <div class="editor-options">
            <button type="button" class="cover-upload" :class="{ 'has-photo': cover }" :disabled="busy || preparing" @click="cover ? startCrop(cover) : picker?.click()">
              <img v-if="cover" :src="cover" alt="Couverture du récit" />
              <span class="upload-label"><ion-spinner v-if="preparing" name="crescent" /><ion-icon v-else :icon="cover ? cropOutline : cloudUploadOutline" aria-hidden="true" /><b>{{ preparing ? 'Préparation…' : cover ? 'Recadrer la photo' : 'Ajouter une photo' }}</b><small v-if="!cover">Choisis ta couverture</small></span>
            </button>
            <div class="cover-picker">
              <input ref="picker" type="file" hidden accept="image/jpeg,image/png,image/webp" @change="pickCover" />
              <ion-button v-if="cover" fill="clear" size="small" :disabled="busy || preparing" @click="picker?.click()">
                {{ preparing ? 'Préparation…' : cover ? 'Changer la photo' : 'Ajouter une photo' }}
              </ion-button>
              <ion-button v-if="cover" size="small" fill="clear" :disabled="busy || preparing" @click="cover = ''; coverError = ''">Retirer</ion-button>
            </div>
            <p v-if="coverError" class="inline-error" role="alert">{{ coverError }}</p>
            <label class="mood-field">Humeur
              <select v-model="mood" :disabled="busy">
                <option value="">Sans humeur</option>
                <option v-for="option in moods" :key="option">{{ option }}</option>
              </select>
            </label>
            <ion-input v-model="tagInput" fill="outline" label="Hashtags" label-placement="stacked"
              placeholder="#weekend #amis" :maxlength="200" :disabled="busy" />
          </div>
          <ion-button expand="block" type="submit" :disabled="busy || preparing || !!tagError || !title.trim() || !content.trim()">
            {{ busy ? 'Enregistrement…' : id ? 'Enregistrer' : 'Publier' }}
          </ion-button>
        </form>
        <p v-if="tagError" class="inline-error" role="alert">{{ tagError }}</p>
        <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
      </ion-card-content>
    </ion-card>

    <WallSkeleton variant="form" v-else />

    <ion-button v-if="id && ready" class="delete" expand="block" fill="outline" color="danger" :disabled="busy" @click="supprimer">
      Supprimer la publication
    </ion-button>
    <CoverCropper :source="cropSource" @cancel="closeCrop" @confirm="acceptCrop" />
  </WallLayout>
</template>

<script setup lang="ts">
import { computed, ref, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { IonButton, IonCard, IonCardContent, IonIcon, IonInput, IonTextarea, IonSpinner, onIonViewWillEnter, onIonViewWillLeave } from '@ionic/vue';
import { alertCircleOutline, refreshOutline, cloudUploadOutline, cropOutline } from 'ionicons/icons';
import WallLayout from '../components/WallLayout.vue';
import CoverCropper from '../components/CoverCropper.vue';
import CommentText from '../components/CommentText.vue';
import MentionSuggestions from '../components/MentionSuggestions.vue';
import { useMentionComposer } from '../composables/useMentionComposer';
import { useWall } from '../composables/useWall';
import type { Entree } from '../types/moodwall';
import { activeMentions, hasEveryoneMention, preservesPlainEveryone, type Mention } from '../utils/mentions';
import StoryLabels from '../components/StoryLabels.vue';
import MemberAvatar from '../components/MemberAvatar.vue';
import WallState from '../components/WallState.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import { useAction } from '../composables/useAction';
import { useEditorDraft } from '../composables/useEditorDraft';
import { useMemberName } from '../composables/useMemberName';
import { useFeedback } from '../composables/useFeedback';
import { validateCoverFile } from '../utils/cover';
import { auth } from '../services/firebase';
import { lirePost, creerPost, modifierPost, retirerPost, monNom } from '../services/moodwall';

const { id } = defineProps<{ id?: string }>();
const router = useRouter();
const { busy, error, run } = useAction();
const { toast, confirmer } = useFeedback();
const draft = useEditorDraft();
const taggedPeople = id ? ref<Mention[]>([]) : draft.taggedPeople;
const { members, refresh } = useWall();
const moods = ['Joie', 'Calme', 'Fierté', 'Surprise', 'Tristesse', 'Stress', 'Colère'];
const mood = id ? ref('') : draft.mood;
const tagInput = id ? ref('') : draft.tagInput;
const tags = computed(() => [...new Set(tagInput.value.normalize('NFC').toLowerCase()
  .split(/[\s,#]+/u).filter(Boolean))]);
const tagError = computed(() => {
  if (tags.value.length > 5) return 'Choisis cinq hashtags maximum.';
  if (tags.value.some(tag => !/^[\p{L}\p{N}_]{1,24}$/u.test(tag))) {
    return 'Chaque hashtag accepte 1 à 24 lettres, chiffres ou tirets bas.';
  }
  return '';
});
const editedCover = ref('');
const cover = computed({
  get: () => id ? editedCover.value : draft.cover.value,
  set: (value: string) => { if (id) editedCover.value = value; else draft.cover.value = value; },
});
const picker = ref<HTMLInputElement>();
const cropSource = ref('');
const preparing = computed(() => !!cropSource.value);
const coverError = ref('');
let cropOwner: string | undefined, cropObjectUrl = '';
function closeCrop() {
  cropSource.value = '';
  if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
  cropObjectUrl = ''; cropOwner = undefined;
}
function startCrop(source: string) {
  if (busy.value || preparing.value) return;
  closeCrop(); cropOwner = auth.currentUser?.uid; cropSource.value = source;
}
function acceptCrop(photo: string) {
  if (cropOwner && cropOwner === auth.currentUser?.uid) { cover.value = photo; coverError.value = ''; }
  closeCrop();
}
function pickCover(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0]; input.value = '';
  if (!file || preparing.value || busy.value) return;
  coverError.value = '';
  try {
    validateCoverFile(file); closeCrop();
    cropOwner = auth.currentUser?.uid; cropObjectUrl = URL.createObjectURL(file); cropSource.value = cropObjectUrl;
  } catch (failure) { coverError.value = failure instanceof Error ? failure.message : 'Image illisible.'; }
}
onIonViewWillLeave(closeCrop);
onUnmounted(closeCrop);
const preview = ref(false);
const { name: author, avatar } = useMemberName();
const titreModifie = ref(''), contenuModifie = ref('');
// En création, le brouillon partagé survit aux changements d'onglet ;
// en modification, on garde les valeurs locales rechargées depuis Firestore.
const title = computed({
  get: () => (id ? titreModifie.value : draft.titre.value),
  set: (valeur: string) => { if (id) titreModifie.value = valeur; else draft.titre.value = valeur; },
});
const content = computed({
  get: () => (id ? contenuModifie.value : draft.contenu.value),
  set: (valeur: string) => { if (id) contenuModifie.value = valeur; else draft.contenu.value = valeur; },
});
const messageInput = ref<{ $el: HTMLIonTextareaElement }>();
const { mentionQuery, suggestions, findMention, selectMention } = useMentionComposer(content, taggedPeople, members,
  async () => messageInput.value?.$el.getInputElement());
const editedSource = ref<Entree>();
const previewBroadcast = computed(() => hasEveryoneMention(content.value) && !preservesPlainEveryone(editedSource.value, content.value));
const ready = ref(!id);

async function charger() {
  // Onglet « Écrire » : on conserve le brouillon entre deux passages.
  // Seul le mode modification recharge depuis Firestore.
  if (!id) return;

  ready.value = false;
  await run(async () => {
    const p = await lirePost(id);
    if (!p || p.supprime || p.user_id !== auth.currentUser?.uid) throw new Error('Cette publication ne peut pas être modifiée.');
    editedSource.value = p;
    taggedPeople.value = p.taggedPeople || [];
    mood.value = p.mood || '';
    tagInput.value = (p.hashtags || []).map(tag => '#' + tag).join(' ');
    cover.value = p.cover || '';
    title.value = p.title || '';
    const missing = taggedPeople.value.filter(person => !activeMentions(p.content || '', [person]).length);
    content.value = (p.content || '') + (missing.length ? '\n\n' + missing.map(person => '@' + person.name).join(' ') : '');
    ready.value = true;
  }, undefined, false);
}

onIonViewWillEnter(() => {
  preview.value = false;
  void monNom().then(name => { author.value = name; }).catch(() => { /* Le formulaire reste disponible. */ });
  if (id) charger();
});

function save() {
  if (preparing.value || tagError.value) return;
  void run(async () => {
    const t = title.value.trim(), c = content.value.trim();
    if (!t || !c) throw new Error('Renseigne un titre et un message contenant du texte.');
    const mentions = activeMentions(c, taggedPeople.value);
    const labels = { ...(mentions.length ? { taggedPeople: mentions } : {}), ...(mood.value && { mood: mood.value }), ...(tags.value.length ? { hashtags: tags.value } : {}) };
    let target = id;
    if (target) await modifierPost(target, t, c, cover.value, labels);
    else {
      target = (await creerPost(t, c, cover.value, labels)).id;
      // Après publication, l’auteur récupère aussi les récits parus entre-temps.
      await refresh();
    }
    // On ne vide le brouillon qu'après une publication réussie.
    if (!id) { draft.titre.value = ''; draft.contenu.value = ''; draft.cover.value = ''; taggedPeople.value = []; mood.value = ''; tagInput.value = ''; }
    void toast(id ? 'Publication enregistrée.' : 'Publication publiée.', 'success');
    await router.replace({ path: '/publication/' + target, query: { published: '1' } });
  });
}

async function supprimer() {
  if (!id) return;
  if (!(await confirmer('Le contenu de cette publication sera définitivement remplacé par « Supprimé ».', 'Supprimer la publication ?'))) return;

  const ok = await run(async () => {
    await retirerPost(id);
    await router.replace('/accueil');
  });
  if (ok) void toast('Publication supprimée.', 'success');
}
</script>

<style scoped>
.editor-options { margin-top: 16px; }
.mention-hint { color: var(--mw-text-muted); font-size: .8rem; line-height: 1.5; }
.mood-field { display: flex; align-items: center; gap: 12px; margin: 16px 0; }
.mood-field select { padding: 8px; font: inherit; color: var(--mw-text); background: var(--mw-surface); border: 1px solid var(--mw-border); border-radius: 8px; }
.cover-preview { display: block; width: 100%; max-height: 280px; object-fit: contain; margin-bottom: 8px; }
.cover-picker { margin-bottom: 12px; }
.editor { margin: 8px 0 0; border: 1px solid var(--mw-border); border-radius: var(--mw-radius); box-shadow: var(--mw-shadow); }
.editor ion-input { --border-radius: var(--mw-radius-sm); --background: var(--mw-surface); }
.editor .message { margin-top: 22px; --border-radius: var(--mw-radius-sm); --background: var(--mw-surface); }
.editor form ion-button { margin-top: 24px; min-height: 46px; }
.delete { margin-top: 24px; min-height: 44px; }
.editor-author { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
.editor-author > div { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
.editor-author span { color: var(--mw-text-muted); font-size: 0.8rem; }
.editor-switch { display: flex; gap: 4px; margin: 0 0 24px; padding-bottom: 16px; border-bottom: 1px solid var(--mw-border); }
.preview h2 { font-size: 1.4rem; line-height: 1.4; overflow-wrap: anywhere; }
.preview > p:not(.eyebrow) { white-space: pre-wrap; line-height: 1.8; overflow-wrap: anywhere; }
.draft-note { color: var(--mw-text-muted); font-size: 0.8rem; margin: 20px 0 0; line-height: 1.6; }
</style>

<style scoped>
.cover-upload { position: relative; display: grid; place-items: center; width: 100%; aspect-ratio: 4 / 3; padding: 16px; border: 2px dashed var(--mw-border-strong); border-radius: 20px; background: var(--mw-surface-muted); color: var(--mw-primary-strong); cursor: pointer; overflow: hidden; font: inherit; }
.cover-upload:disabled { opacity: .6; cursor: default; }
.upload-label { display: grid; justify-items: center; gap: 10px; }
.upload-label ion-icon { font-size: 36px; }
.upload-label small { color: var(--mw-text-muted); }
.cover-upload img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.has-photo .upload-label { position: absolute; right: 10px; bottom: 10px; display: flex; padding: 8px 12px; border-radius: 12px; background: var(--mw-surface); font-size: .8rem; box-shadow: var(--mw-shadow); }
.has-photo .upload-label ion-icon { font-size: 20px; }
.cover-picker { display: flex; align-items: center; gap: 8px; }
.editor .cover-picker ion-button { margin-top: 4px; }
</style>
