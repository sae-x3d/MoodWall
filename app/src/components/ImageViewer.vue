<template>
  <ion-modal :is-open="!!viewedImage" aria-label="Photo de couverture agrandie" @didDismiss="closeImage" @didPresent="reset">
    <div class="viewer" @contextmenu.prevent>
      <div class="tools">
        <ion-button fill="clear" aria-label="Fermer la photo" @click="closeImage"><ion-icon slot="icon-only" :icon="closeOutline" /></ion-button>
        <ion-button fill="clear" aria-label="Réduire" :disabled="scale <= 1" @click="zoom(scale - .5)"><ion-icon slot="icon-only" :icon="removeOutline" /></ion-button>
        <ion-button fill="clear" aria-label="Réinitialiser le zoom" @click="reset">{{ Math.round(scale * 100) }} %</ion-button>
        <ion-button fill="clear" aria-label="Agrandir" :disabled="scale >= 5" @click="zoom(scale + .5)"><ion-icon slot="icon-only" :icon="addOutline" /></ion-button>
      </div>
      <div ref="viewport" class="viewport" @pointerdown="pointerDown" @pointermove="pointerMove"
        @pointerup="pointerEnd" @pointercancel="pointerEnd" @lostpointercapture="pointerEnd"
        @dblclick="zoom(scale > 1 ? 1 : 2)" @wheel.prevent="zoom(scale + ($event.deltaY < 0 ? .25 : -.25))">
        <img ref="photo" :src="viewedImage" alt="Couverture du récit" draggable="false" @dragstart.prevent @load="reset"
          :style="{ transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')' }" />
      </div>
    </div>
  </ion-modal>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { IonModal, IonButton, IonIcon } from '@ionic/vue';
import { closeOutline, addOutline, removeOutline } from 'ionicons/icons';
import { viewedImage, closeImage } from '../composables/useImageViewer';

const viewport = ref<HTMLElement>();
const photo = ref<HTMLImageElement>();
const scale = ref(1), x = ref(0), y = ref(0);
const pointers = new Map<number, { x: number; y: number }>();
let origin = { x: 0, y: 0, distance: 0, scale: 1, panX: 0, panY: 0 };
function gesture() {
  const [a, b] = [...pointers.values()];
  return {
    x: b ? (a!.x + b.x) / 2 : a?.x || 0,
    y: b ? (a!.y + b.y) / 2 : a?.y || 0,
    distance: a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0,
  };
}
function anchor() { origin = { ...gesture(), scale: scale.value, panX: x.value, panY: y.value }; }
function clampPan() {
  const box = viewport.value, image = photo.value;
  if (!box || !image?.naturalWidth) return;
  const fit = Math.min(box.clientWidth / image.naturalWidth, box.clientHeight / image.naturalHeight);
  const maxX = Math.max(0, (image.naturalWidth * fit * scale.value - box.clientWidth) / 2);
  const maxY = Math.max(0, (image.naturalHeight * fit * scale.value - box.clientHeight) / 2);
  x.value = Math.max(-maxX, Math.min(maxX, x.value));
  y.value = Math.max(-maxY, Math.min(maxY, y.value));
}
function zoom(value: number) {
  scale.value = Math.max(1, Math.min(5, value));
  clampPan();
}
function reset() { pointers.clear(); scale.value = 1; x.value = 0; y.value = 0; }
function pointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  viewport.value?.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  anchor();
}
function pointerMove(event: PointerEvent) {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const current = gesture();
  const nextScale = origin.distance ? Math.max(1, Math.min(5, origin.scale * current.distance / origin.distance)) : scale.value;
  const rect = viewport.value!.getBoundingClientRect();
  const ratio = nextScale / origin.scale;
  x.value = origin.panX + current.x - origin.x + (origin.x - rect.left - rect.width / 2 - origin.panX) * (1 - ratio);
  y.value = origin.panY + current.y - origin.y + (origin.y - rect.top - rect.height / 2 - origin.panY) * (1 - ratio);
  scale.value = nextScale;
  clampPan();
}
function pointerEnd(event: PointerEvent) { pointers.delete(event.pointerId); anchor(); }
</script>

<style scoped>
ion-modal { --width: calc(100% - 32px); --height: min(82vh, 760px); --max-width: 720px; --border-radius: 24px; --background: var(--mw-surface); --backdrop-opacity: .56; }
ion-modal::part(backdrop) { backdrop-filter: blur(7px); }
.viewer { display: flex; flex-direction: column; height: 100%; background: var(--mw-surface); color: var(--mw-text); padding: max(8px, var(--ion-safe-area-top, 0px)) 10px max(10px, var(--ion-safe-area-bottom, 0px)); }
.tools { display: flex; align-items: center; flex-shrink: 0; padding: 4px; }
.tools ion-button { --color: var(--mw-text); }
.tools ion-button:first-child { margin-right: auto; }
.viewport { position: relative; flex: 1; min-height: 0; overflow: hidden; touch-action: none; border-radius: 16px; background: var(--mw-surface-muted); }
.viewport img { width: 100%; height: 100%; object-fit: contain; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
</style>
