<template>
  <div v-if="people?.length" class="people" @click.stop>
    avec <router-link :to="profile(people[0]!)">{{ people[0]!.name }}</router-link>
    <button v-if="people.length > 1" type="button" :aria-expanded="expanded" @click="expanded = !expanded">
      et {{ people.length - 1 }} autre{{ people.length > 2 ? 's' : '' }}
    </button>
    <ul v-if="expanded"><li v-for="person in people.slice(1)" :key="person.user_id">
      <router-link :to="profile(person)">{{ person.name }}</router-link>
    </li></ul>
  </div>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import type { Mention } from '../utils/mentions';
import { utilisateurConnecte } from '../services/auth';
defineProps<{ people?: Mention[] }>();
const expanded = ref(false);
function profile(person: Mention) {
  return person.user_id === utilisateurConnecte.value?.uid ? '/profil' : '/membre/' + person.user_id;
}
</script>
<style scoped>
.people { font-size: .8rem; color: var(--mw-text-muted); line-height: 1.5; overflow-wrap: anywhere; }
a, button { color: var(--mw-primary); font: inherit; text-decoration: none; }
button { padding: 4px; background: transparent; text-align: left; }
ul { list-style: none; margin: 4px 0; padding: 0; }
li a { display: inline-block; padding: 6px 0; }
</style>
