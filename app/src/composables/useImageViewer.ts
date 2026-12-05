import { ref } from 'vue';

export const viewedImage = ref('');
export const viewedAvatar = ref('');
export function openAvatar(source: string) {
  viewedImage.value = '';
  viewedAvatar.value = source;
}
export function closeAvatar() { viewedAvatar.value = ''; }
export function closeImage() { viewedImage.value = ''; }
