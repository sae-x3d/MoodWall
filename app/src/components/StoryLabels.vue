<template>
  <div v-if="mood || tags?.length" class="labels">
    <span v-if="mood" class="mood">Humeur · {{ mood }}</span>
    <button v-for="tag in tags" :key="tag" type="button" class="tag" :aria-label="'Voir les publications #' + tag" @click.stop="openTag(tag)">#{{ tag }}</button>
  </div>
</template>
<script setup lang="ts">
import { useRouter } from 'vue-router';
const router = useRouter();
function openTag(tag: string) {
  void router.push({ path: '/recherche', query: { q: '#' + tag } });
}
defineProps<{ mood?: string; tags?: string[] }>();
</script>
<style scoped>
.labels { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px; margin-top: 8px; font-size: .8rem; }
.mood { color: var(--mw-text-muted); }
.tag { min-height: 32px; padding: 4px 8px; font: inherit; border-radius: 12px; background: var(--mw-primary-soft); color: var(--mw-primary-strong); overflow-wrap: anywhere; }
</style>
