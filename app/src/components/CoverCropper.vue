<template>
  <ion-modal :is-open="!!source" @didDismiss="emit('cancel')" class="cover-cropper">
    <ion-header><ion-toolbar><ion-buttons slot="start"><ion-button :disabled="busy" @click="emit('cancel')">Annuler</ion-button></ion-buttons><ion-title>Recadrer la photo</ion-title></ion-toolbar></ion-header>
    <ion-content>
      <div class="crop-content">
        <p>Déplace la photo pour choisir ta couverture.</p>
        <div ref="frame" class="crop-frame" @pointerdown="startDrag" @pointermove="drag" @pointerup="stopDrag" @pointercancel="stopDrag">
          <img v-if="image" :src="source" :style="imageStyle" alt="Aperçu de la couverture" draggable="false" @dragstart.prevent />
          <ion-spinner v-else-if="!error" name="crescent" />
          <div v-if="image" class="crop-grid" aria-hidden="true"></div>
        </div>
        <label class="zoom-control">Zoom<input v-model.number="zoom" type="range" min="1" max="4" step="0.01" :disabled="!image || busy" /></label>
        <div class="position-controls"><label>Horizontal<input v-model.number="x" type="range" min="-1" max="1" step="0.01" :disabled="!image || busy" /></label><label>Vertical<input v-model.number="y" type="range" min="-1" max="1" step="0.01" :disabled="!image || busy" /></label></div>
        <ion-button fill="clear" :disabled="busy || !image" @click="zoom = 1; x = 0; y = 0">Recentrer</ion-button>
        <p v-if="error" class="inline-error" role="alert">{{ error }}</p>
        <ion-button expand="block" :disabled="busy || !image" @click="confirm"><ion-spinner v-if="busy" slot="start" name="crescent" />{{ busy ? 'Préparation…' : 'Utiliser cette photo' }}</ion-button>
      </div>
    </ion-content>
  </ion-modal>
</template>
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { IonModal, IonHeader, IonToolbar, IonButtons, IonTitle, IonButton, IonContent, IonSpinner } from '@ionic/vue';
import { coverCrop } from '../utils/crop';
import { encodeCover } from '../utils/cover';
const props = defineProps<{ source: string }>();
const emit = defineEmits<{ cancel: []; confirm: [cover: string] }>();
const image = shallowRef<HTMLImageElement>(), frame = ref<HTMLElement>();
const zoom = ref(1), x = ref(0), y = ref(0), busy = ref(false), error = ref('');
let pointer: { id: number; x: number; y: number } | undefined;
watch(() => props.source, async source => {
  image.value = undefined; zoom.value = 1; x.value = y.value = 0; error.value = ''; pointer = undefined;
  if (!source) return;
  try { const next = new Image(); next.src = source; await next.decode(); if (source === props.source) image.value = next; }
  catch { if (source === props.source) error.value = 'Impossible de lire cette photo. Choisis une autre image.'; }
}, { immediate: true });
const crop = computed(() => coverCrop(image.value?.naturalWidth || 4, image.value?.naturalHeight || 3, zoom.value, x.value, y.value));
const imageStyle = computed(() => ({ width: `${(image.value?.naturalWidth || 4) / crop.value.width * 100}%`, height: `${(image.value?.naturalHeight || 3) / crop.value.height * 100}%`, left: `${-crop.value.x / crop.value.width * 100}%`, top: `${-crop.value.y / crop.value.height * 100}%` }));
function startDrag(event: PointerEvent) {
  if (!image.value || busy.value || pointer || event.button !== 0) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; frame.value?.setPointerCapture(event.pointerId);
}
function drag(event: PointerEvent) {
  if (!pointer || pointer.id !== event.pointerId || !frame.value || !image.value) return;
  const width = frame.value.clientWidth, height = frame.value.clientHeight;
  const overflowX = (image.value.naturalWidth / crop.value.width - 1) * width;
  const overflowY = (image.value.naturalHeight / crop.value.height - 1) * height;
  if (overflowX > 0) x.value = Math.max(-1, Math.min(1, x.value - 2 * (event.clientX - pointer.x) / overflowX));
  if (overflowY > 0) y.value = Math.max(-1, Math.min(1, y.value - 2 * (event.clientY - pointer.y) / overflowY));
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
}
function stopDrag(event: PointerEvent) { if (pointer?.id === event.pointerId) pointer = undefined; }
async function confirm() {
  if (!image.value || busy.value) return;
  busy.value = true; error.value = '';
  try { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); emit('confirm', encodeCover(image.value, crop.value)); }
  catch (failure) { error.value = failure instanceof Error ? failure.message : 'Impossible de préparer cette photo.'; }
  finally { busy.value = false; }
}
</script>
<style scoped>
.crop-content { max-width: 600px; margin: 0 auto; padding: 20px 16px; }
p { color: var(--mw-text-muted); line-height: 1.5; }
.crop-frame { position: relative; display: grid; place-items: center; aspect-ratio: 4 / 3; overflow: hidden; border-radius: 18px; background: var(--mw-surface-muted); touch-action: none; cursor: grab; }
.crop-frame:active { cursor: grabbing; }
.crop-frame img { position: absolute; max-width: none; pointer-events: none; user-select: none; }
.crop-grid { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(to right, transparent 33%, #ffffff60 33%, #ffffff60 33.4%, transparent 33.4%, transparent 66%, #ffffff60 66%, #ffffff60 66.4%, transparent 66.4%), linear-gradient(to bottom, transparent 33%, #ffffff60 33%, #ffffff60 33.4%, transparent 33.4%, transparent 66%, #ffffff60 66%, #ffffff60 66.4%, transparent 66.4%); box-shadow: inset 0 0 0 1px #ffffff80; }
.zoom-control { display: flex; align-items: center; gap: 14px; margin-top: 16px; }
input { accent-color: var(--mw-primary); min-height: 44px; width: 100%; }
.position-controls { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; font-size: .8rem; color: var(--mw-text-muted); }
ion-spinner { width: 20px; height: 20px; }
</style>
