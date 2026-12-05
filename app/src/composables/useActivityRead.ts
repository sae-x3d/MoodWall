import { ref, watch } from 'vue';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import { utilisateurConnecte } from '../services/auth';
import type { ActivityEvent, ActivityItem } from '../utils/activities';

type Through = { time: number; ids: string[] };
type ReadState = {
  activityReadAt: number; readActivities: string[]; hiddenActivities: string[];
  readGroups: Record<string, Through>; hiddenGroups: Record<string, Through>; updatedAt: number;
};
const empty = (): ReadState => ({ activityReadAt: 0, readActivities: [], hiddenActivities: [], readGroups: {}, hiddenGroups: {}, updatedAt: 0 });
const state = ref<ReadState>(empty()), ready = ref(false);
let currentKey = '', lastUid = '', generation = 0, saving = Promise.resolve();
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
function throughMap(value: unknown): Record<string, Through> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([id, entry]) =>
    entry && Number.isFinite(entry.time) && entry.time >= 0 ? [[id, { time: entry.time, ids: strings(entry.ids) }]] : []));
}
function parse(value: string | null): ReadState {
  try {
    const stored = JSON.parse(value || '{}');
    return {
      activityReadAt: Number.isFinite(stored?.activityReadAt) ? stored.activityReadAt : 0,
      readActivities: strings(stored?.readActivities), hiddenActivities: strings(stored?.hiddenActivities),
      readGroups: throughMap(stored?.readGroups), hiddenGroups: throughMap(stored?.hiddenGroups),
      updatedAt: Number.isFinite(stored?.updatedAt) ? stored.updatedAt : 0,
    };
  } catch { return empty(); }
}
function merge(a: ReadState, b: ReadState): ReadState {
  return { ...(a.updatedAt >= b.updatedAt ? a : b),
    activityReadAt: Math.max(a.activityReadAt, b.activityReadAt),
    readActivities: [...new Set([...a.readActivities, ...b.readActivities])],
    hiddenActivities: [...new Set([...a.hiddenActivities, ...b.hiddenActivities])],
  };
}
watch(() => utilisateurConnecte.value?.uid, async uid => {
  const session = ++generation;
  const changedAccount = !!uid && !!lastUid && uid !== lastUid;
  if (uid) lastUid = uid;
  ready.value = false; currentKey = ''; state.value = empty();
  if (!uid) return;
  const key = 'moodwall:activity:' + uid;
  let legacy = empty(), stored = empty();
  try {
    legacy = parse(localStorage.getItem('moodwall:account:' + uid));
    stored = parse(localStorage.getItem(key));
  } catch { /* Repli sur Preferences Android. */ }
  if (Capacitor.isNativePlatform()) {
    try {
      await saving;
      stored = merge(stored, parse((await Preferences.get({ key })).value));
    } catch { /* La copie Web reste disponible. */ }
  }
  if (session !== generation) return;
  state.value = merge(stored, legacy); currentKey = key; ready.value = true;
  if (changedAccount) markAllActivityRead(Date.now());
  else persist();
}, { immediate: true, flush: 'sync' });
function persist() {
  if (!currentKey || !ready.value) return;
  state.value.updatedAt = Math.max(Date.now(), state.value.updatedAt + 1);
  const key = currentKey, value = JSON.stringify(state.value);
  try { localStorage.setItem(key, value); } catch { /* Copie native conservée. */ }
  if (Capacitor.isNativePlatform()) saving = saving.then(() => Preferences.set({ key, value })).catch(() => {});
}
function markAllActivityRead(time: number) {
  if (!ready.value) return;
  state.value.activityReadAt = Math.max(state.value.activityReadAt, time);
  state.value.readActivities = []; state.value.readGroups = {}; persist();
}
function covers(event: ActivityEvent, through?: Through) {
  return !!through && (event.time < through.time || (event.time === through.time && through.ids.includes(event.id)));
}
function wasStored(event: ActivityEvent, ids: string[]) {
  return ids.includes(event.id) || !!event.legacyIds?.some(id => ids.includes(id));
}
function watermark(item: ActivityItem, previous?: Through): Through {
  const ids = item.events.filter(event => event.time === item.time).map(event => event.id);
  if (previous && previous.time > item.time) return previous;
  return { time: item.time, ids: [...new Set([...ids, ...(previous?.time === item.time ? previous.ids : [])])] };
}
export function useActivityRead() {
  return {
    readStateReady: ready,
    isActivityHidden: (item: ActivityItem) => item.events.every(event =>
      covers(event, state.value.hiddenGroups[item.id]) || covers(event, state.value.hiddenGroups[event.id]) || wasStored(event, state.value.hiddenActivities)),
    hideActivity(item: ActivityItem) {
      if (!ready.value) return;
      state.value.hiddenGroups[item.id] = watermark(item, state.value.hiddenGroups[item.id]); persist();
    },
    restoreActivity(id: string) {
      if (!ready.value) return;
      delete state.value.hiddenGroups[id]; persist();
    },
    isActivityUnread: (item: ActivityItem) => ready.value && item.events.some(event =>
      event.time > state.value.activityReadAt && !covers(event, state.value.readGroups[item.id]) && !covers(event, state.value.readGroups[event.id])
      && !wasStored(event, state.value.readActivities) && !wasStored(event, state.value.hiddenActivities)),
    markActivityRead(item: ActivityItem) {
      if (!ready.value) return;
      state.value.readGroups[item.id] = watermark(item, state.value.readGroups[item.id]); persist();
    },
    markAllActivityRead,
  };
}
