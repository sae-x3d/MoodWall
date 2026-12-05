<template>
  <p class="comment-text"><template v-for="(part, i) in parts" :key="i"><router-link v-if="part.user_id"
    :to="part.user_id === utilisateurConnecte?.uid ? '/profil' : '/membre/' + part.user_id">{{ part.text }}</router-link><span v-else-if="part.everyone" class="everyone">{{ part.text }}</span><template v-else>{{ part.text }}</template></template></p>
</template>
<script setup lang="ts">
import { computed } from 'vue';
import { mentionParts, type Mention } from '../utils/mentions';
import { utilisateurConnecte } from '../services/auth';
const props = withDefaults(defineProps<{ content?: string; mentions?: Mention[]; mentionEveryone?: boolean }>(), { mentionEveryone: false });
const parts = computed(() => mentionParts(props.content || '', props.mentions, props.mentionEveryone));
</script>
<style scoped>
.comment-text { margin: 6px 0 0; white-space: pre-wrap; line-height: 1.6; overflow-wrap: anywhere; }
a, .everyone { color: var(--mw-primary); text-decoration: none; font-weight: 600; }
</style>
