<template>
  <ion-card class="post" :class="{ 'post-row': !detail, 'has-cover': !!post.cover, 'supports-long-press': longPressActions }" :data-mood="post.mood"
    @pointerdown="startHold" @pointermove="moveHold" @pointerup="endHold" @pointercancel="endHold" @contextmenu="preventContextMenu"
    @click.capture="suppressLongPressClick" @click="openPost">
    <router-link v-if="post.cover && !detail" :to="url" class="instant-hero" :aria-label="post.title || 'Lire la publication'">
      <img :src="post.cover" alt="" loading="lazy" draggable="false" @contextmenu.prevent />
      <span v-if="post.mood" class="hero-mood">{{ post.mood }}</span>
      <span class="hero-caption"><span class="hero-date">{{ formatRelative(post.created_at) }}</span>
        <span class="hero-title">{{ post.title || 'Publication' }}</span>
      </span>
    </router-link>
    <ion-card-header>
      <div class="byline">
        <router-link :to="authorUrl" class="author-avatar" :aria-label="`Profil de ${post.auteur || 'ce membre'}`">
          <MemberAvatar :name="post.auteur" :src="post.avatar" />
        </router-link>
        <div class="who">
<ion-card-title v-if="!post.cover || detail">
            <router-link v-if="!detail" :to="url">{{ post.title || 'Publication' }}</router-link>
            <span v-else>{{ post.title }}</span>
          </ion-card-title>
          <div class="post-author"><router-link :to="authorUrl">{{ post.auteur || 'Membre' }}</router-link>
            <ion-note :title="formatDateTime(post.created_at)">{{ formatRelative(post.created_at) }}</ion-note>
          </div>
          <TaggedPeople v-if="!bodyMentions.length" :people="post.taggedPeople" />
        </div>
        <ion-button v-if="!longPressActions" fill="clear" class="more" @click="openMenu" aria-label="Options de la publication">
          <ion-icon slot="icon-only" :icon="ellipsisHorizontal" />
        </ion-button>
      </div>
    </ion-card-header>
    <ion-card-content>
      <button v-if="post.cover && detail" type="button" class="cover-button" :class="{ 'detail-cover': detail }" :aria-label="detail ? 'Ouvrir et agrandir la photo' : 'Lire la publication complète'"
        @click="openCover" @contextmenu.prevent>
        <img class="cover" :class="{ thumbnail: !detail }" :src="post.cover" alt="Couverture du récit"
          loading="lazy" draggable="false" @dragstart.prevent />
      </button>
      <CommentText :class="['body-text', { excerpt: !detail }]" :content="post.content" :mentions="post.taggedPeople" :mention-everyone="post.mentionEveryone" />
      <StoryLabels :mood="!detail && post.cover ? undefined : post.mood" :tags="post.hashtags" />
      <ion-note v-if="modifie" class="modified" :title="formatDateTime(post.updated_at)">{{ modifie }}</ion-note>
      <div v-if="!previewOnly" class="actions">
        <ion-button fill="clear" size="small" :color="mine ? 'danger' : 'medium'" :aria-pressed="!!mine"
          :aria-label="`J’aime — ${hearts.length} réaction${hearts.length > 1 ? 's' : ''}`" :disabled="busy" @click="toggle">
          <ion-icon :icon="mine ? heartIcon : heartOutline" slot="start" />{{ hearts.length }}
        </ion-button>
        <ion-button fill="clear" size="small" :router-link="url" :aria-label="`${count} commentaire${count > 1 ? 's' : ''}`">
          <ion-icon :icon="chatbubbleOutline" slot="start" />{{ count }}
        </ion-button>
        <ion-button class="bookmark" fill="clear" size="small" :color="saved ? 'primary' : 'medium'" :aria-pressed="saved"
          :aria-label="saved ? 'Retirer des favoris' : 'Enregistrer dans les favoris'" @click="saveBookmark">
          <ion-icon slot="icon-only" :icon="saved ? bookmark : bookmarkOutline" />
        </ion-button>
      </div>
    </ion-card-content>
  </ion-card>
  <ion-modal v-if="longPressActions" :is-open="selectionOpen" aria-label="Actions de la publication sélectionnée" @didDismiss="selectionOpen = false">
    <div class="selection-overlay" @click.self="selectionOpen = false">
      <section class="selection-panel" aria-label="Publication sélectionnée">
        <button type="button" class="selection-close" aria-label="Fermer le menu" @click="selectionOpen = false">
          <ion-icon :icon="closeOutline" aria-hidden="true" />
        </button>
        <img v-if="post.cover" class="selection-cover" :src="post.cover" alt="" />
        <div class="selection-copy">
          <span class="selection-author">{{ post.auteur || 'Membre' }} · {{ formatRelative(post.created_at) }}</span>
          <b>{{ post.title || 'Publication' }}</b>
          <span v-if="post.content" class="selection-excerpt">{{ post.content }}</span>
        </div>
        <div class="selection-actions" aria-label="Actions">
          <button type="button" @click="selectionOpen = false; void sharePost()"><ion-icon :icon="shareSocialOutline" /><span>Partager</span></button>
          <button type="button" @click="selectionOpen = false; saveBookmark()"><ion-icon :icon="saved ? bookmark : bookmarkOutline" /><span>{{ saved ? 'Retirer des favoris' : 'Enregistrer' }}</span></button>
          <button type="button" @click="changeHiddenState"><ion-icon :icon="eyeOffOutline" /><span>{{ hiddenIds.has(post.id) ? 'Réafficher' : 'Masquer' }}</span></button>
          <template v-if="modifiable">
            <button type="button" @click="selectionOpen = false; void router.push(url + '/modifier')"><ion-icon :icon="createOutline" /><span>Modifier</span></button>
            <button type="button" class="destructive" @click="selectionOpen = false; void remove()"><ion-icon :icon="trashOutline" /><span>Supprimer</span></button>
          </template>
        </div>
      </section>
    </div>
  </ion-modal>
</template>

<script setup lang="ts">
import { Clipboard } from '@capacitor/clipboard';
import { computed, onBeforeUnmount, ref } from 'vue';
import { useRouter } from 'vue-router';
import { actionSheetController, IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonButton, IonIcon, IonNote, IonModal } from '@ionic/vue';
import { bookmark, bookmarkOutline, chatbubbleOutline, ellipsisHorizontal, heart as heartIcon, heartOutline, shareSocialOutline, eyeOffOutline, createOutline, trashOutline, closeOutline } from 'ionicons/icons';
import { viewedImage } from '../composables/useImageViewer';
import TaggedPeople from './TaggedPeople.vue';
import CommentText from './CommentText.vue';
import { activeMentions } from '../utils/mentions';
import StoryLabels from './StoryLabels.vue';
import MemberAvatar from './MemberAvatar.vue';
import { auth } from '../services/firebase';
import { creerReaction, retirer, retirerPost } from '../services/moodwall';
import type { Entree } from '../types/moodwall';
import { useAction } from '../composables/useAction';
import { useHiddenPostActions } from '../composables/useHiddenPostActions';
import { useLocalAccount } from '../composables/useLocalAccount';
import { useHiddenPosts } from '../composables/useHiddenPosts';
import { useFeedback } from '../composables/useFeedback';
import { cancelOperation, completeOperation, startOperation } from '../composables/useOperationStatus';
import { formatDateTime, formatModification, formatRelative } from '../utils/format';

const props = withDefaults(defineProps<{ post: Entree; hearts: Entree[]; count: number; detail?: boolean; previewOnly?: boolean; longPressActions?: boolean }>(), { longPressActions: false });
const router = useRouter();
const { busy, run } = useAction();
const { toast, confirmer } = useFeedback();
const { bookmarks, toggleBookmark, persistent } = useLocalAccount();
const { hiddenIds } = useHiddenPosts();
const { hideWithConfirmation, restoreHidden } = useHiddenPostActions();
const bodyMentions = computed(() => activeMentions(props.post.content || '', props.post.taggedPeople || []));
const url = computed(() => '/publication/' + props.post.id);
const authorUrl = computed(() => props.post.user_id === auth.currentUser?.uid ? '/profil' : '/membre/' + props.post.user_id);
const mine = computed(() => props.hearts.find(h => h.user_id === auth.currentUser?.uid));
const saved = computed(() => bookmarks.value.includes(props.post.id));
const modifiable = computed(() => props.post.user_id === auth.currentUser?.uid);
const modifie = computed(() => formatModification(props.post.created_at, props.post.updated_at));
const selectionOpen = ref(false);
let holdTimer: ReturnType<typeof setTimeout> | undefined, holdPointer: number | undefined, holdStart = { x: 0, y: 0 }, suppressClick = false;
let suppressTimer: ReturnType<typeof setTimeout> | undefined;

function cancelHold() {
  clearTimeout(holdTimer); holdTimer = undefined; holdPointer = undefined;
}
function startHold(event: PointerEvent) {
  if (!props.longPressActions || (event.pointerType === 'mouse' && event.button !== 0)
    || (event.target instanceof Element && event.target.closest('button, ion-button'))) return;
  cancelHold(); holdPointer = event.pointerId; holdStart = { x: event.clientX, y: event.clientY };
  holdTimer = setTimeout(() => {
    selectionOpen.value = true; suppressClick = true; holdTimer = undefined;
    clearTimeout(suppressTimer);
    suppressTimer = setTimeout(() => { suppressClick = false; }, 900);
  }, 500);
}
function moveHold(event: PointerEvent) {
  if (event.pointerId === holdPointer && Math.hypot(event.clientX - holdStart.x, event.clientY - holdStart.y) > 12) cancelHold();
}
function endHold(event: PointerEvent) {
  if (event.pointerId === holdPointer) cancelHold();
}
function suppressLongPressClick(event: MouseEvent) {
  if (!suppressClick) return;
  suppressClick = false; clearTimeout(suppressTimer); event.preventDefault(); event.stopPropagation();
}
function preventContextMenu(event: Event) { if (props.longPressActions) event.preventDefault(); }
async function changeHiddenState() {
  const uid = auth.currentUser?.uid, shouldHide = !hiddenIds.value.has(props.post.id);
  selectionOpen.value = false;
  if (uid !== auth.currentUser?.uid) return;
  if (shouldHide) await hideWithConfirmation(props.post);
  else await restoreHidden(props.post.id);
}
onBeforeUnmount(() => { cancelHold(); clearTimeout(suppressTimer); });

function openPost(event: MouseEvent) {
  if (props.detail) return;
  // Les profils, réactions et menus gardent leur propre action.
  if (event.composedPath().some(node => node instanceof Element
    && node.matches('a, button, ion-button'))) return;
  void router.push(url.value);
}

function openCover() {
  if (props.detail) viewedImage.value = props.post.cover || '';
  else void router.push(url.value);
}

function toggle() {
  const actuelle = mine.value;
  void run(() => actuelle ? retirer('reactions', actuelle.id) : creerReaction(props.post.id));
}
function saveBookmark() {
  toggleBookmark(props.post.id);
  void toast(persistent.value ? (saved.value ? 'Ajouté aux favoris sur cet appareil.' : 'Retiré des favoris.') : 'Favoris gardés pour cette session : stockage local indisponible.');
}
async function remove() {
  if (!(await confirmer('Cette publication sera supprimée pour tous les membres.', 'Supprimer la publication ?'))) return;
  const ok = await run(async () => {
    await retirerPost(props.post.id);
    if (props.detail) await router.replace('/accueil');
  });
  if (ok) void toast('Publication supprimée.', 'success');
}
async function sharePost() {
  const text = [props.post.title, props.post.content, ...(props.post.hashtags || []).map(tag => '#' + tag)].filter(Boolean).join('\n\n');
  startOperation('Copie du texte…');
  try {
    await Clipboard.write({ string: text });
    await completeOperation('Texte copié.');
  } catch {
    cancelOperation();
    await toast('Impossible de copier la publication.', 'danger');
  }
}
async function openMenu() {
  const uid = auth.currentUser?.uid;
  let hiddenAction: boolean | undefined;
  const sheet = await actionSheetController.create({
    header: 'Cette publication',
    buttons: [
      { text: 'Partager le texte', handler: () => { void sharePost(); } },
      { text: saved.value ? 'Retirer des favoris' : 'Enregistrer dans les favoris', handler: () => { saveBookmark(); } },
      { text: hiddenIds.value.has(props.post.id) ? 'Réafficher dans le fil' : 'Masquer dans le fil', handler: () => {
        hiddenAction = !hiddenIds.value.has(props.post.id);
      } },
      ...(modifiable.value ? [
        { text: 'Modifier', handler: () => { void router.push(url.value + '/modifier'); } },
        { text: 'Supprimer', role: 'destructive', handler: () => { void remove(); } },
      ] : []),
      { text: 'Annuler', role: 'cancel' },
    ],
  });
  await sheet.present();
  await sheet.onDidDismiss();
  // Attendre la fermeture du menu avant d’ouvrir la confirmation Ionic.
  if (hiddenAction !== undefined && uid === auth.currentUser?.uid) {
    if (hiddenAction) await hideWithConfirmation(props.post);
    else await restoreHidden(props.post.id);
  }
}
</script>

<style scoped>
.post { margin: 0 0 16px; border: var(--mw-card-border); border-radius: 26px; background: var(--mw-surface); box-shadow: none; overflow: hidden; }
.post-row { cursor: pointer; }
.post-row.supports-long-press { touch-action: pan-y; }
.post-row:not(.has-cover) { background: var(--mw-primary-soft); }
.post-row:not(.has-cover)[data-mood="Calme"] { background: color-mix(in srgb, var(--mw-surface) 85%, var(--ion-color-success)); }
.post-row:not(.has-cover)[data-mood="Joie"] { background: color-mix(in srgb, var(--mw-surface) 88%, var(--ion-color-warning)); }
ion-card-header { padding: 16px 18px 12px; }
ion-card-content { padding: 0 18px 12px; }
.instant-hero { position: relative; display: block; width: 100%; aspect-ratio: 4 / 3; color: #fff; overflow: hidden; text-decoration: none; isolation: isolate; }
.instant-hero img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; -webkit-touch-callout: none; user-select: none; z-index: -2; }
.instant-hero::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgb(9 18 10 / 10%) 15%, rgb(9 18 10 / 3%) 35%, rgb(9 18 10 / 88%) 100%); z-index: -1; }
.hero-mood { position: absolute; top: 14px; left: 16px; padding: 5px 10px; border-radius: 20px; color: #fff; background: rgb(15 22 18 / 78%); font-size: .75rem; }
.hero-caption { position: absolute; left: 20px; right: 20px; bottom: 20px; display: grid; gap: 7px; }
.hero-date { font-size: .65rem; letter-spacing: .1em; text-transform: uppercase; }
.hero-title { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; font-size: clamp(1.5rem, 6vw, 2.2rem); line-height: 1.08; letter-spacing: -.04em; font-weight: 750; overflow-wrap: anywhere; }
.byline { display: flex; align-items: center; gap: 10px; }
.author-avatar { text-decoration: none; flex-shrink: 0; border-radius: 50%; }
.who { display: grid; gap: 3px; min-width: 0; margin-right: auto; flex: 1; }
ion-card-title { margin: 0 0 6px; font-size: 1.35rem; line-height: 1.2; letter-spacing: -.035em; overflow-wrap: anywhere; }
ion-card-title a { color: var(--mw-text); text-decoration: none; }
.post-author { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
.post-author a { color: var(--mw-text); text-decoration: none; font-size: .85rem; font-weight: 650; }
.post-author ion-note { font-size: .7rem; }
.more { margin: 0 -8px 0 0; flex-shrink: 0; --padding-start: 8px; --padding-end: 8px; --color: var(--mw-text-muted); }
.cover-button { display: block; width: 100%; padding: 0; background: transparent; border-radius: 14px; }
.detail-cover { display: grid; place-items: center; aspect-ratio: 4 / 3; max-height: 65vh; margin: 4px 0 12px; overflow: hidden; background: var(--mw-surface-muted); }
.cover { width: 100%; height: 100%; min-height: 0; max-height: 65vh; object-fit: contain; object-position: center; user-select: none; -webkit-touch-callout: none; }
.body-text { margin: 0; white-space: pre-wrap; line-height: 1.65; overflow-wrap: anywhere; color: var(--mw-text-muted); font-size: .9rem; }
.excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.modified { display: block; margin-top: 8px; font-size: .7rem; }
.actions { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.actions ion-button { --padding-start: 6px; --padding-end: 6px; margin: 0; }
.actions .bookmark { margin-left: auto; }
ion-modal { --width: 100%; --height: 100%; --background: transparent; --backdrop-opacity: .64; }
ion-modal::part(backdrop) { backdrop-filter: blur(20px); }
.selection-overlay { display: grid; align-content: center; justify-items: center; width: 100%; height: 100%; padding: 24px 18px; }
.selection-panel { position: relative; width: min(100%, 440px); overflow: hidden; border: 1px solid var(--mw-border); border-radius: 24px; background: var(--mw-surface); color: var(--mw-text); box-shadow: 0 18px 56px rgb(0 0 0 / 28%); animation: selection-enter 180ms ease-out; }
.selection-close { position: absolute; z-index: 1; top: 10px; right: 10px; display: grid; place-items: center; width: 38px; height: 38px; border: 0; border-radius: 50%; background: rgb(20 16 28 / 62%); color: #fff; font-size: 20px; cursor: pointer; }
.selection-cover { display: block; width: 100%; max-height: 34vh; aspect-ratio: 4 / 3; object-fit: cover; background: var(--mw-surface-muted); }
.selection-copy { display: grid; gap: 7px; padding: 18px 18px 14px; }
.selection-author { color: var(--mw-text-muted); font-size: .75rem; }
.selection-copy b { font-size: 1.15rem; line-height: 1.3; overflow-wrap: anywhere; }
.selection-excerpt { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 3; -webkit-box-orient: vertical; color: var(--mw-text-muted); font-size: .85rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.selection-actions { display: grid; padding: 4px 12px 12px; }
.selection-actions button { display: flex; align-items: center; gap: 13px; min-height: 48px; padding: 0 8px; border: 0; border-top: 1px solid var(--mw-border); background: transparent; color: var(--mw-text); text-align: left; font: inherit; font-size: .9rem; cursor: pointer; }
.selection-actions ion-icon { flex-shrink: 0; color: var(--mw-primary-strong); font-size: 19px; }
.selection-actions .destructive, .selection-actions .destructive ion-icon { color: var(--mw-danger); }
@keyframes selection-enter { from { opacity: 0; transform: scale(.96) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }
@media (prefers-reduced-motion: reduce) { .selection-panel { animation: none; } }
</style>
