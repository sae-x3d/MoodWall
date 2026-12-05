import { ref, watch } from 'vue';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

type Theme = 'light' | 'dark' | 'system';
const theme = ref<Theme>('light');
try {
  const saved = localStorage.getItem('moodwall:theme');
  if (saved === 'light' || saved === 'dark' || saved === 'system') theme.value = saved;
} catch { /* Le thème reste disponible même sans stockage local. */ }
const media = window.matchMedia('(prefers-color-scheme: dark)');
function apply() {
  const dark = theme.value === 'dark' || (theme.value === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (Capacitor.getPlatform() === 'android') {
    void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
  }
}
media.addEventListener('change', apply);
watch(theme, value => {
  apply();
  try { localStorage.setItem('moodwall:theme', value); } catch { /* Préférence en mémoire. */ }
}, { immediate: true });

export function useAppearance() { return { theme }; }
