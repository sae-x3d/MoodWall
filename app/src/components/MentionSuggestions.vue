<template>
  <div v-if="suggestions.length" class="mention-suggestions" role="group" aria-label="Membres à mentionner">
    <button v-for="person in suggestions" :key="person.user_id" type="button" @mousedown.prevent @click="$emit('select', person)">
      <span>@{{ person.name }}</span><small v-if="person.everyone">Une fois par jour</small>
    </button>
  </div>
</template>
<script setup lang="ts">
import type { MentionSuggestion } from '../composables/useMentionComposer';
defineProps<{ suggestions: MentionSuggestion[] }>();
defineEmits<{ select: [person: MentionSuggestion] }>();
</script>
<style scoped>
.mention-suggestions { display: flex; flex-direction: column; max-height: 200px; overflow-y: auto; border: 1px solid var(--mw-border); border-radius: 12px; background: var(--mw-surface); }
button { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 44px; padding: 10px 12px; text-align: left; background: transparent; color: var(--mw-primary); font: inherit; }
button + button { border-top: 1px solid var(--mw-border); }
button:focus-visible { outline: 2px solid var(--mw-primary); outline-offset: -2px; }
small { font-size: .7rem; color: var(--mw-text-muted); }
</style>
