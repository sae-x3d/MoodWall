<template>
  <span class="member-avatar" :class="{ large }" :style="colors" aria-hidden="true"><img v-if="src && !failed" :src="src" alt="" @error="failed = true" /><template v-else>{{ letter }}</template></span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = defineProps<{ src?: string; name?: string | null; large?: boolean }>();
const failed = ref(false);
watch(() => props.src, () => { failed.value = false; });
const normalizedName = computed(() => props.name?.trim() || 'Membre');
const letter = computed(() => Array.from(normalizedName.value)[0].toLocaleUpperCase('fr'));
const palette = [
  ['#e8def6', '#452875'],
  ['#dceee5', '#24543e'],
  ['#f9e7d5', '#79421a'],
  ['#dfe9fa', '#304e82'],
  ['#f4dfe8', '#7c3654'],
] as const;
const colors = computed(() => {
  let hash = 0;
  for (const character of normalizedName.value.toLocaleLowerCase('fr')) {
    hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  }
  const [background, color] = palette[hash % palette.length];
  return { background, color };
});
</script>

<style scoped>
.member-avatar {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  font-size: 1rem;
  font-weight: 750;
  line-height: 1;
}
.member-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
.member-avatar.large {
  width: 68px;
  height: 68px;
  border: 4px solid var(--mw-surface);
  font-size: 1.5rem;
}
</style>
