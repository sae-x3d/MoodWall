import { readonly, ref } from 'vue';

// Persiste quand le changement de session recrée les pages du routeur.
const message = ref('');
export const authLoadingMessage = readonly(message);

export async function withAuthLoading(action: () => Promise<unknown>, label: string,
  openHome: () => Promise<unknown>) {
  if (message.value) return;
  message.value = label;
  try {
    await action();
    message.value = 'Ouverture de ton espace…';
    await openHome();
  } finally {
    message.value = '';
  }
}
