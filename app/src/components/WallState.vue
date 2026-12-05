<template>
  <div class="state" :class="{ danger: tone === 'danger' }" :role="role">
    <ion-icon v-if="icon" :icon="icon" aria-hidden="true" />
    <h2 v-if="title">{{ title }}</h2>
    <p v-if="message">{{ message }}</p>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { IonIcon } from '@ionic/vue';

withDefaults(defineProps<{
  icon?: string;
  title?: string;
  message?: string;
  role?: string;
  tone?: 'primary' | 'danger';
}>(), { role: undefined, tone: 'primary' });
</script>

<style scoped>
.state { padding: 48px 16px; text-align: center; color: var(--mw-text-muted); }
.state ion-icon { font-size: 2.4rem; color: var(--mw-primary); }
.state.danger ion-icon { color: var(--mw-danger); }
.state h2 { margin: 12px 0 4px; color: var(--mw-text); font-size: 1.25rem; }
.state p { margin: 0 0 18px; line-height: 1.5; }
:slotted(ion-button) { min-height: 44px; }
</style>
