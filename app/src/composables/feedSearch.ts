import { ref, watch } from 'vue';
import { utilisateurConnecte } from '../services/auth';

export const feedSearch = ref('');
export const searchOpen = ref(false);
export const feedMood = ref('');
export const feedTag = ref('');
export const moods = ['Joie', 'Calme', 'Fierté', 'Surprise', 'Tristesse', 'Stress', 'Colère'];
export function clearFeedFilters() { feedSearch.value = ''; feedMood.value = ''; feedTag.value = ''; }
watch(() => utilisateurConnecte.value?.uid, () => { clearFeedFilters(); searchOpen.value = false; });
