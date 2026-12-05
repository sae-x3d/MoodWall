import { ref, watch } from 'vue';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import { utilisateurConnecte } from '../services/auth';
import { normalizeSearch } from '../utils/searchTokens';

const history = ref<string[]>([]);
let key = '', session = 0, revision = 0, saving = Promise.resolve();
function parse(value: string | null) {
  try {
    const entries = JSON.parse(value || '[]');
    return Array.isArray(entries) ? entries.filter((entry: unknown) => typeof entry === 'string' && entry.length <= 120).slice(0, 15) : [];
  } catch { return []; }
}
watch(() => utilisateurConnecte.value?.uid, async uid => {
  const current = ++session;
  key = ''; history.value = [];
  if (!uid) return;
  const nextKey = 'moodwall:search-history:' + uid;
  let entries: string[] = [];
  try { entries = parse(localStorage.getItem(nextKey)); } catch {}
  key = nextKey; history.value = entries;
  const loadedRevision = revision;
  if (Capacitor.isNativePlatform()) {
    try {
      await saving;
      const { value } = await Preferences.get({ key: nextKey });
      if (current === session && loadedRevision === revision && value) history.value = parse(value);
    } catch {}
  }
}, { immediate: true, flush: 'sync' });
function persist() {
  revision++;
  if (!key) return;
  const target = key, value = JSON.stringify(history.value);
  try { localStorage.setItem(target, value); } catch {}
  if (Capacitor.isNativePlatform()) saving = saving.then(() => Preferences.set({ key: target, value })).catch(() => {});
}
export function useSearchHistory() {
  return {
    history,
    remember(text: string) {
      if (!key) return;
      const value = text.trim().slice(0, 120);
      history.value = [value, ...history.value.filter(entry => normalizeSearch(entry) !== normalizeSearch(value))].slice(0, 15);
      persist();
    },
    remove(text: string) { history.value = history.value.filter(entry => entry !== text); persist(); },
    clear() { history.value = []; persist(); },
  };
}
