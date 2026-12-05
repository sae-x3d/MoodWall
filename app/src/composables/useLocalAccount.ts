import { computed, ref, watch } from 'vue';
import { coverThumbnail } from '../utils/cover';
import type { Entree } from '../types/moodwall';
import type { Mention } from '../utils/mentions';
import { utilisateurConnecte } from '../services/auth';

export type HiddenPost = { id: string; title: string; cover: string };
interface LocalAccount {
  hiddenPosts: HiddenPost[];
  bookmarks: string[];
  title: string;
  content: string;
  mood: string;
  tagInput: string;
  taggedPeople: Mention[];
  cover: string;
  bio: string;
  activityReadAt: number;
  readActivities: string[];
}
const empty = (): LocalAccount => ({ hiddenPosts: [], bookmarks: [], title: '', content: '', cover: '', mood: '', tagInput: '', taggedPeople: [], bio: '', activityReadAt: 0, readActivities: [] });
const data = ref<LocalAccount>(empty());
const persistent = ref(true);
let accountKey = '';

// Les données locales sont séparées par compte, y compris sur un appareil partagé.
watch(() => utilisateurConnecte.value?.uid, uid => {
  accountKey = '';
  let next = empty();
  persistent.value = true;
  if (uid) {
    try {
      const stored = JSON.parse(localStorage.getItem(`moodwall:account:${uid}`) || 'null');
      if (stored && typeof stored === 'object') {
        next = {
          hiddenPosts: Array.isArray(stored.hiddenPosts) ? stored.hiddenPosts.filter((post: unknown) => post && typeof post === 'object' && 'id' in post && typeof post.id === 'string')
            .map((post: HiddenPost) => ({ id: post.id, title: typeof post.title === 'string' ? post.title.slice(0, 255) : 'Publication', cover: typeof post.cover === 'string' && post.cover.startsWith('data:image/jpeg;base64,') && post.cover.length <= 30000 ? post.cover : '' })) : [],
          bookmarks: Array.isArray(stored.bookmarks) ? stored.bookmarks.filter((id: unknown) => typeof id === 'string') : [],
          title: typeof stored.title === 'string' ? stored.title.slice(0, 255) : '',
          content: typeof stored.content === 'string' ? stored.content.slice(0, 5000) : '',
          mood: typeof stored.mood === 'string' ? stored.mood : '',
          taggedPeople: Array.isArray(stored.taggedPeople) ? stored.taggedPeople.filter((person: unknown) =>
            person && typeof person === 'object' && 'user_id' in person && typeof person.user_id === 'string'
            && 'name' in person && typeof person.name === 'string').slice(0, 5) : [],
          tagInput: typeof stored.tagInput === 'string' ? stored.tagInput.slice(0, 200) : '',
          cover: typeof stored.cover === 'string' && stored.cover.startsWith('data:image/jpeg;base64,') && stored.cover.length <= 120000 ? stored.cover : '',
          bio: typeof stored.bio === 'string' ? stored.bio.slice(0, 160) : '',
          readActivities: Array.isArray(stored.readActivities) ? stored.readActivities.filter((id: unknown) => typeof id === 'string') : [],
          activityReadAt: Number.isFinite(stored.activityReadAt) ? stored.activityReadAt : 0,
        };
      }
    } catch { persistent.value = false; }
  }
  data.value = next;
  accountKey = uid ? `moodwall:account:${uid}` : '';
}, { immediate: true, flush: 'sync' });

watch(data, value => {
  if (!accountKey) return;
  try {
    localStorage.setItem(accountKey, JSON.stringify(value));
    persistent.value = true;
  } catch { persistent.value = false; }
}, { deep: true, flush: 'sync' });

export function useLocalAccount() {
  const hiddenPosts = computed(() => data.value.hiddenPosts);
  const hiddenIds = computed(() => new Set(hiddenPosts.value.map(post => post.id)));
  const bookmarks = computed(() => data.value.bookmarks);
  function toggleBookmark(id: string) {
    data.value.bookmarks = bookmarks.value.includes(id)
      ? bookmarks.value.filter(value => value !== id) : [...bookmarks.value, id];
  }
  return {
    bookmarks, toggleBookmark, persistent, hiddenPosts, hiddenIds,
    hidePost: async (post: Entree) => {
      const uid = utilisateurConnecte.value?.uid; if (!uid) return false;
      const thumbnail = await coverThumbnail(post.cover || '');
      if (uid !== utilisateurConnecte.value?.uid) return false;
      data.value.hiddenPosts = [{ id: post.id, title: post.title || 'Publication', cover: thumbnail }, ...hiddenPosts.value.filter(row => row.id !== post.id)];
      return true;
    },
    restorePost: (id: string) => { data.value.hiddenPosts = hiddenPosts.value.filter(row => row.id !== id); },
    title: computed({ get: () => data.value.title, set: (value: string) => { data.value.title = value; } }),
    content: computed({ get: () => data.value.content, set: (value: string) => { data.value.content = value; } }),
    mood: computed({ get: () => data.value.mood, set: (value: string) => { data.value.mood = value; } }),
    taggedPeople: computed({ get: () => data.value.taggedPeople, set: (value: Mention[]) => { data.value.taggedPeople = value; } }),
    tagInput: computed({ get: () => data.value.tagInput, set: (value: string) => { data.value.tagInput = value; } }),
    cover: computed({ get: () => data.value.cover, set: (value: string) => { data.value.cover = value; } }),
    bio: computed({ get: () => data.value.bio, set: (value: string) => { data.value.bio = value; } }),
    activityReadAt: computed(() => data.value.activityReadAt),
    isActivityUnread: (id: string, time: number) => time > data.value.activityReadAt && !data.value.readActivities.includes(id),
    markActivityRead: (id: string) => {
      if (!data.value.readActivities.includes(id)) data.value.readActivities.push(id);
    },
    markAllActivityRead: (time: number) => {
      data.value.activityReadAt = Math.max(data.value.activityReadAt, time);
      data.value.readActivities = [];
    },
  };
}
