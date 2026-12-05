<template>
  <WallLayout :refresh="refreshDiscussion" title="Discussion" back="/accueil">
    <WallState v-if="loadError" role="alert" :icon="cloudOfflineOutline"
      title="Connexion interrompue" :message="loadError">
      <ion-button fill="outline" @click="retry"><ion-icon :icon="refreshOutline" slot="start" />Réessayer</ion-button>
    </WallState>

    <WallSkeleton variant="detail" v-else-if="!loaded || refreshing" />

    <WallState v-else-if="!post" :icon="alertCircleOutline"
      :title="isOffline ? 'Publication indisponible hors ligne' : 'Publication introuvable'" :message="isOffline ? 'Cette publication n’est pas disponible sur cet appareil. Réessaie avec une connexion.' : 'Elle a peut-être été supprimée.'">
      <ion-button fill="clear" router-link="/accueil" aria-label="Retour au fil" title="Retour au fil"><ion-icon slot="icon-only" :icon="chevronBackOutline" aria-hidden="true" /></ion-button>
    </WallState>

    <template v-else>
      <PostCard ref="publicationCard" :class="{ 'target-highlight': highlighted === 'post' }" :post="post" :count="commentCount" :hearts="reactionsDuPost(id)" detail />

      <h2 class="comments-title">{{ commentCount }} commentaire{{ commentCount > 1 ? 's' : '' }}</h2>
      <ion-card v-if="!thread.length" class="empty">
        <ion-card-content>Lance la discussion avec un premier commentaire.</ion-card-content>
      </ion-card>

      <ion-card v-for="branch in branches" :key="branch.id" class="comment-thread">
        <ion-card-content>
          <template v-for="c in branch.comments" :key="c.id">
            <article :id="'comment-' + c.id" class="comment" :class="{ 'target-highlight': highlighted === c.id, 'is-reply': c.depth > 0, 'has-reply-controls': c.replyControls.length > 0 }" :style="{ '--comment-depth': Math.min(c.depth, 3) }">
              <div class="comment-head">
                <router-link class="comment-avatar" :to="commentAuthorUrl(c)"
                  :aria-label="`Profil de ${c.auteur || 'ce membre'}`">
                  <MemberAvatar :src="c.avatar" :name="c.auteur" />
                </router-link>
                <div class="who">
                  <router-link class="comment-author" :to="commentAuthorUrl(c)">{{ c.auteur || 'Membre' }}</router-link>
                  <ion-note :title="formatDateTime(c.created_at)">{{ formatRelative(c.created_at) }}</ion-note>
                </div>
                <ion-button v-if="!c.supprime" class="comment-menu" fill="clear"
                  :disabled="enCours('delete:' + c.id) || enCours('edit:' + c.id)"
                  aria-label="Options du commentaire" @click="openCommentMenu(c)">
                  <ion-icon slot="icon-only" :icon="ellipsisHorizontal" />
                </ion-button>
              </div>
              <button v-if="c.parent_id" type="button" class="reply-parent" :disabled="!threadIds.has(c.parent_id)" @click="focusParent(c.parent_id)">En réponse à {{ c.parentName || 'un commentaire' }}<span v-if="c.depth > 3"> · niveau {{ c.depth + 1 }}</span></button>
              <p v-if="c.supprime" class="deleted-comment">Commentaire supprimé</p>
              <CommentText v-else :content="c.content" :mentions="c.mentions" :mention-everyone="c.mentionEveryone" />
              <div v-if="!c.supprime" class="comment-actions">
                <ion-button size="small" fill="clear" :color="liked(c.id) ? 'danger' : 'medium'" :aria-pressed="!!liked(c.id)"
                  :aria-label="'J’aime ce commentaire — ' + reactionsDuCommentaire(c.id).length" :disabled="enCours('heart:' + c.id)" @click="toggleCommentHeart(c.id)">
                  <ion-icon slot="start" :icon="liked(c.id) ? heart : heartOutline" />{{ reactionsDuCommentaire(c.id).length }}
                </ion-button>
              </div>
              <ion-note v-if="!c.supprime && modifie(c)" class="modified" :title="formatDateTime(c.updated_at)">{{ modifie(c) }}</ion-note>

              <template v-if="!c.supprime && c.user_id === auth.currentUser?.uid && edit === c.id">
                <form @submit.prevent="saveComment(c.id)">
                  <ion-textarea :ref="setEditInput" v-model="draft" fill="outline" label="Modifier le commentaire" label-placement="floating"
                    auto-grow :disabled="enCours('edit:' + c.id)" @ionInput="findEditMention" @click="findEditMention" @keyup="findEditMention" @keydown.esc="editMentionQuery = null" />
                  <MentionSuggestions :suggestions="editSuggestions" @select="selectEditMention" />
                  <div class="form-actions">
                    <ion-button size="small" type="submit" :disabled="enCours('edit:' + c.id)">
                      {{ enCours('edit:' + c.id) ? 'Enregistrement…' : 'Enregistrer' }}
                    </ion-button>
                    <ion-button size="small" fill="clear" type="button" :disabled="enCours('edit:' + c.id)" @click="edit = ''">Annuler</ion-button>
                  </div>
                </form>
              </template>
            </article>
            <div v-for="control in c.replyControls" :key="control.id" :data-parent="control.id" class="reply-pages" :style="{ '--comment-depth': Math.min(control.depth, 3) }"
              :aria-label="'Réponses à ' + control.name">
              <div class="reply-page-actions">
                <ion-button v-if="control.more" size="small" fill="clear" :aria-label="`Afficher ${control.more} réponses de plus à ${control.name}`" @click="showReplies(control.id)">
                  PLUS
                </ion-button>
                <ion-button v-if="control.less" size="small" fill="clear" color="medium" :aria-label="`Masquer ${control.less} réponses à ${control.name}`" @click="reduceReplies(control.id)">
                  Réduire
                </ion-button>
              </div>
            </div>
          </template>
        </ion-card-content>
      </ion-card>
      <div v-if="moreRoots || lessRoots" class="root-pages">
        <ion-button v-if="moreRoots" fill="clear" :aria-label="`Afficher ${moreRoots} commentaires de plus`" @click="showRoots">PLUS</ion-button>
        <ion-button v-if="lessRoots" fill="clear" color="medium" :aria-label="`Masquer ${lessRoots} commentaires`" @click="reduceRoots">Réduire</ion-button>
      </div>

    </template>

    <template #footer>
      <ion-footer v-if="post && !loadError" class="composer ion-no-border">
        <ion-toolbar>
          <div class="composer-suggestions"><MentionSuggestions :suggestions="suggestions" @select="selectMention" /></div>
          <div v-if="replyParent" class="reply-context">
            <div><b>Réponse à {{ replyParent.auteur || 'Membre' }}</b><span>{{ replyParent.content }}</span></div>
            <ion-button fill="clear" size="small" :disabled="enCours('reply')" aria-label="Annuler la réponse" @click="replyParent = undefined"><ion-icon slot="icon-only" :icon="closeOutline" /></ion-button>
          </div>
          <form class="composer-form" @submit.prevent="saveComment()">
            <textarea ref="replyInput" v-model="reply" class="composer-input" rows="1"
              required maxlength="100000" :disabled="enCours('reply')"
              :placeholder="replyParent ? 'Écris une réponse…' : 'Écris un commentaire…'" aria-label="Ton commentaire"
              @input="findMention" @click="findMention" @keyup="findMention" @keydown.esc="mentionQuery = null" />
            <ion-button type="submit" class="send" :disabled="enCours('reply') || !reply.trim() || !!replyParent?.supprime"
              aria-label="Envoyer le commentaire">
              <ion-spinner v-if="enCours('reply')" name="crescent" />
              <ion-icon v-else slot="icon-only" :icon="paperPlaneOutline" aria-hidden="true" />
            </ion-button>
          </form>
        </ion-toolbar>
      </ion-footer>
    </template>
  </WallLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch, onUnmounted } from 'vue';
import { actionSheetController, IonButton, IonCard, IonCardContent, IonFooter, IonIcon, IonNote, IonSpinner,
  IonTextarea, IonToolbar, onIonViewWillEnter, onIonViewWillLeave } from '@ionic/vue';
import { heart, heartOutline, returnDownForwardOutline, closeOutline, ellipsisHorizontal, copyOutline, createOutline, trashOutline, chevronBackOutline, alertCircleOutline, cloudOfflineOutline, paperPlaneOutline, refreshOutline } from 'ionicons/icons';
import { Clipboard } from '@capacitor/clipboard';
import { useRoute } from 'vue-router';
import WallLayout from '../components/WallLayout.vue';
import WallSkeleton from '../components/WallSkeleton.vue';
import WallState from '../components/WallState.vue';
import CommentText from '../components/CommentText.vue';
import MentionSuggestions from '../components/MentionSuggestions.vue';
import { useCommentPages } from '../composables/useCommentPages';
import { useMentionComposer } from '../composables/useMentionComposer';
import { commentTree } from '../utils/commentTree';
import { hasEveryoneMention, type Mention } from '../utils/mentions';
import PostCard from '../components/PostCard.vue';
import MemberAvatar from '../components/MemberAvatar.vue';
import { useAction } from '../composables/useAction';
import { useFeedback } from '../composables/useFeedback';
import { useWall } from '../composables/useWall';
import { auth } from '../services/firebase';
import { creerCommentaire, creerReactionCommentaire, modifierCommentaire, retirer } from '../services/moodwall';
import type { Entree } from '../types/moodwall';
import { formatDateTime, formatModification, formatRelative } from '../utils/format';

const route = useRoute();
const { id } = defineProps<{ id: string }>();
const { isOffline, members, feed, loaded, loadError, retry, refresh, refreshing, reactionsDuPost, commentairesDuPost, reactionsDuCommentaire } = useWall({ postId: () => id });
const { run, enCours } = useAction();
const { toast, confirmer } = useFeedback();
const post = computed(() => feed.value.find(p => p.id === id));
const thread = computed(() => commentTree(commentairesDuPost(id)));
const threadIds = computed(() => new Set(thread.value.map(comment => comment.id)));
const { branches, moreRoots, lessRoots, showRoots, reduceRoots, showReplies, reduceReplies, reveal, reset: resetCommentPages } = useCommentPages(thread);
watch(() => id, resetCommentPages, { flush: 'sync' });
const commentCount = computed(() => commentairesDuPost(id).filter(comment => !comment.supprime).length);
const replyParent = ref<Entree>();
watch(thread, rows => {
  if (!replyParent.value) return;
  replyParent.value = rows.find(row => row.id === replyParent.value?.id) || { ...replyParent.value, supprime: true, content: 'Commentaire supprimé' };
});
const publicationCard = ref<{ $el: HTMLElement }>();
const highlighted = ref('');
let highlightTimer: ReturnType<typeof setTimeout> | undefined;
let lastTarget = '';
function clearHighlight() {
  clearTimeout(highlightTimer); highlighted.value = ''; lastTarget = '';
}
async function focusParent(commentId?: string) {
  if (!commentId || !threadIds.value.has(commentId)) return;
  reveal(commentId);
  await nextTick();
  const target = document.getElementById('comment-' + commentId);
  if (!target || route.path !== '/publication/' + id) return;
  target.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  highlighted.value = commentId;
  clearTimeout(highlightTimer); highlightTimer = setTimeout(() => { highlighted.value = ''; }, 1800);
}
onUnmounted(clearHighlight);
onIonViewWillLeave(clearHighlight);
watch(() => [route.fullPath, loaded.value, refreshing.value, post.value?.id, thread.value.map(comment => comment.id).join('|')], async () => {
  if (route.path !== '/publication/' + id || !loaded.value || refreshing.value || !post.value) return;
  const commentId = typeof route.query.comment === 'string' ? route.query.comment : '';
  if (!commentId && route.query.published !== '1') return;
  const key = id + ':' + (commentId || 'post');
  if (lastTarget === key || (commentId && !thread.value.some(comment => comment.id === commentId))) return;
  if (commentId) reveal(commentId);
  await nextTick();
  if (route.path !== '/publication/' + id || lastTarget === key) return;
  const target = commentId ? document.getElementById('comment-' + commentId) : publicationCard.value?.$el;
  if (!target) return;
  lastTarget = key; highlighted.value = commentId || 'post';
  target.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(() => { highlighted.value = ''; }, 1800);
}, { immediate: true });

async function refreshDiscussion() {
  resetCommentPages(); clearTimeout(highlightTimer); highlighted.value = '';
  // L’actualisation remet une première réponse par parent même après l’ouverture d’une notification.
  const commentId = typeof route.query.comment === 'string' ? route.query.comment : '';
  lastTarget = commentId ? id + ':' + commentId : '';
  pendingCommentFocus.value = '';
  await refresh();
}
const pendingCommentFocus = ref('');
watch(() => [pendingCommentFocus.value, thread.value] as const, async ([commentId]) => {
  const comment = thread.value.find(row => row.id === commentId);
  if (!commentId || !comment?.created_at || route.path !== '/publication/' + id) return;
  reveal(commentId);
  await nextTick();
  if (pendingCommentFocus.value !== commentId || route.path !== '/publication/' + id) return;
  const target = document.getElementById('comment-' + commentId);
  if (!target) return;
  pendingCommentFocus.value = '';
  target.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  highlighted.value = commentId;
  clearTimeout(highlightTimer); highlightTimer = setTimeout(() => { highlighted.value = ''; }, 1800);
}, { flush: 'post' });

const reply = ref(''), draft = ref(''), edit = ref('');

const replyInput = ref<HTMLTextAreaElement>();
async function resizeReply() {
  await nextTick();
  const input = replyInput.value;
  if (!input) return;
  input.style.height = 'auto';
  input.style.height = Math.min(132, Math.max(44, input.scrollHeight)) + 'px';
}
watch(reply, resizeReply);
watch(replyInput, resizeReply);

const replyMentions = ref<Mention[]>([]), editMentions = ref<Mention[]>([]);
const { mentionQuery, suggestions, findMention, selectMention } = useMentionComposer(reply, replyMentions, members, async () => replyInput.value);
const editInput = ref<{ $el: HTMLIonTextareaElement }>();
function setEditInput(value: unknown) { editInput.value = value ? value as { $el: HTMLIonTextareaElement } : undefined; }
const { mentionQuery: editMentionQuery, suggestions: editSuggestions, findMention: findEditMention, selectMention: selectEditMention } =
  useMentionComposer(draft, editMentions, members, async () => editInput.value?.$el.getInputElement());
const modifie = (c: Entree) => formatModification(c.created_at, c.updated_at);

onIonViewWillEnter(() => {
  pendingCommentFocus.value = '';
  reply.value = ''; replyParent.value = undefined;
  replyMentions.value = []; mentionQuery.value = null;
  draft.value = '';
  edit.value = '';
});

function commentAuthorUrl(comment: Entree) {
  return comment.user_id === auth.currentUser?.uid ? '/profil' : '/membre/' + comment.user_id;
}

async function startReply(comment: Entree) {
  replyParent.value = comment;
  await nextTick(); replyInput.value?.focus();
}
function liked(commentId: string) { return reactionsDuCommentaire(commentId).find(row => row.user_id === auth.currentUser?.uid); }
function toggleCommentHeart(commentId: string) {
  const current = liked(commentId);
  void run(() => current ? retirer('commentReactions', current.id) : creerReactionCommentaire(commentId), 'heart:' + commentId);
}

async function copyComment(comment: Entree) {
  try {
    await Clipboard.write({ string: comment.content || '' });
    await toast('Commentaire copié.', 'success');
  } catch {
    await toast('Impossible de copier le commentaire. Réessaie.', 'danger');
  }
}

async function openCommentMenu(comment: Entree) {
  const sheet = await actionSheetController.create({
    header: 'Commentaire',
    buttons: [
      { text: 'Répondre', icon: returnDownForwardOutline, handler: () => { if (!enCours('reply')) void startReply(comment); } },
      { text: 'Copier', icon: copyOutline, handler: () => { void copyComment(comment); } },
      ...(comment.user_id === auth.currentUser?.uid ? [
        { text: 'Modifier', icon: createOutline, handler: () => {
          if (comment.user_id === auth.currentUser?.uid) startEdit(comment);
        } },
        { text: 'Supprimer', icon: trashOutline, role: 'destructive', handler: () => {
          if (comment.user_id === auth.currentUser?.uid) void supprimer(comment.id);
        } },
      ] : []),
      { text: 'Annuler', role: 'cancel' },
    ],
  });
  await sheet.present();
}

function startEdit(c: Entree) {
  editMentionQuery.value = null;
  edit.value = c.id;
  draft.value = c.content || '';
  editMentions.value = c.mentions || [];
}

async function saveComment(commentId?: string) {
  if (!commentId && replyParent.value?.supprime) return void toast('Ce commentaire a été supprimé. Choisis un autre commentaire ou annule la réponse.', 'danger');
  const text = (commentId ? draft.value : reply.value).trim();
  if (!text) return void toast('Écris un commentaire avant de l’envoyer.', 'danger');

  const cle = commentId ? `edit:${commentId}` : 'reply';
  const ok = await run(async () => {
    if (commentId) {
      await modifierCommentaire(commentId, text, editMentions.value);
      edit.value = '';
    } else {
      const created = await creerCommentaire(id, text, replyMentions.value, replyParent.value?.id);
      reply.value = ''; replyParent.value = undefined;
      pendingCommentFocus.value = created.id;
    }
  }, cle);
  if (ok) void toast(commentId ? 'Commentaire modifié.' : 'Commentaire publié.', 'success');
}

async function supprimer(commentId: string) {
  if (!(await confirmer('Le texte sera supprimé. Ses réponses resteront dans la discussion.', 'Supprimer le commentaire ?'))) return;

  const ok = await run(() => retirer('comments', commentId), `delete:${commentId}`);
  if (ok) void toast('Commentaire supprimé.', 'success');
}
</script>

<style scoped>
.target-highlight { outline: 2px solid var(--mw-primary); outline-offset: 2px; }
.comments-title { margin: 26px 2px 10px; font-size: 1.1rem; font-weight: 700; }
.comment-thread, .empty { margin: 12px 0; border: 1px solid var(--mw-border); border-radius: var(--mw-radius); box-shadow: none; }
.comment { margin-inline-start: calc(var(--comment-depth, 0) * 12px); padding: 12px 0; }
.comment:first-child { padding-top: 0; }
.comment:last-child, .comment.has-reply-controls { padding-bottom: 0; }
.comment:not(:first-child) { border-top: 1px solid var(--mw-border); }
.is-reply { border-inline-start: 2px solid var(--mw-primary-soft); padding-inline-start: 10px; }
.reply-pages { margin-inline-start: calc(var(--comment-depth, 0) * 12px); padding: 0; }
.reply-page-actions, .root-pages { display: flex; align-items: center; flex-wrap: nowrap; gap: 8px; }
.reply-page-actions ion-button, .root-pages ion-button { margin: 0; min-height: 44px; --padding-start: 6px; --padding-end: 6px; }
.reply-parent { display: block; margin: 4px 0; min-height: 32px; padding: 4px 0; border: 0; background: transparent; font: inherit; font-size: .75rem; color: var(--mw-primary); text-align: left; cursor: pointer; }
.reply-parent:disabled { color: var(--mw-text-muted); cursor: default; }
.deleted-comment { color: var(--mw-text-muted); font-style: italic; }
.comment-actions { display: flex; gap: 8px; margin: 8px 0 0; }
.comment-actions ion-button { margin: 0; --padding-start: 4px; --padding-end: 4px; }
.reply-context { display: flex; align-items: center; gap: 8px; max-width: var(--mw-max-width); margin: 0 auto 8px; padding: 0 14px; color: var(--mw-primary); font-size: .8rem; }
.reply-context div { flex: 1; min-width: 0; border-inline-start: 2px solid var(--mw-primary); padding-inline-start: 10px; }
.reply-context span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--mw-text-muted); margin-top: 3px; }
.comment-head { display: flex; align-items: center; gap: 10px; }
.comment-avatar { flex-shrink: 0; display: grid; place-items: center; min-width: 44px; min-height: 44px; border-radius: 50%; text-decoration: none; }
.comment-author { color: var(--mw-text); font-weight: 700; text-decoration: none; }
.comment-menu { margin: 0 0 0 auto; flex-shrink: 0; min-width: 44px; --padding-start: 8px; --padding-end: 8px; --color: var(--mw-text-muted); }
.comment-head .who { display: grid; flex: 1; min-width: 0; gap: 4px; line-height: 1.3; overflow-wrap: anywhere; }
.body-text { margin: 6px 0 0; white-space: pre-wrap; line-height: 1.6; overflow-wrap: anywhere; }
.modified { display: block; margin-top: 6px; font-size: 0.78rem; }
.comment form { margin-top: 14px; }
.comment ion-textarea { --border-radius: var(--mw-radius-sm); --background: var(--mw-surface); }
.form-actions { display: flex; gap: 4px; margin-top: 10px; }
.form-actions ion-button { min-height: 44px; }
.composer { background: var(--mw-surface); border-top: 1px solid var(--mw-border); }
.composer ion-toolbar {
  --background: var(--mw-surface);
  --border-width: 0;
  --padding-top: 8px;
  --padding-bottom: 8px;
  --padding-start: 0;
  --padding-end: 0;
}
.composer-suggestions { max-width: var(--mw-max-width); margin: 0 auto; padding: 0 12px; }
.mention-hint { max-width: var(--mw-max-width); margin: 6px auto; padding: 0 12px; font-size: .75rem; color: var(--mw-text-muted); }
.composer-form {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  max-width: var(--mw-max-width);
  margin: 0 auto;
  padding: 0 12px;
}
.composer-input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  max-height: 132px;
  padding: 11px 14px;
  border: 1px solid var(--mw-border);
  border-radius: 20px;
  background: var(--mw-surface-muted);
  color: var(--mw-text);
  font: inherit;
  font-size: 16px;
  line-height: 20px;
  resize: none;
  overflow-y: auto;
}
.composer-input::placeholder { color: var(--mw-text-muted); opacity: 1; }
.composer-input:focus { outline: 2px solid var(--mw-primary); outline-offset: -1px; }
.composer .send {
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  margin: 0;
  --padding-start: 0;
  --padding-end: 0;
  --border-radius: 50%;
  --box-shadow: none;
}
.send ion-spinner { width: 20px; height: 20px; }
.empty ion-card-content { color: var(--mw-text-muted); text-align: center; }
</style>
