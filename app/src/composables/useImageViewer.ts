import { ref } from 'vue';

export const viewedImage = ref('');
export function closeImage() { viewedImage.value = ''; }
