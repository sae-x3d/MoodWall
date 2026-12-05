import { computed } from 'vue';
import { useWall } from './useWall';
import { useActivityRead } from './useActivityRead';
import { utilisateurConnecte } from '../services/auth';
import { buildActivities } from '../utils/activities';

export function useActivity() {
  const wall = useWall();
  const read = useActivityRead();
  const activities = computed(() => wall.loaded.value && read.readStateReady.value
    ? buildActivities(wall.feed.value, utilisateurConnecte.value?.uid || '', wall.commentairesDuPost,
      wall.reactionsDuPost, wall.reactionsCommentairesDuPost, Date.parse(utilisateurConnecte.value?.metadata.creationTime || '') || 0).filter(item => !read.isActivityHidden(item)) : []);
  const unread = computed(() => activities.value.filter(read.isActivityUnread).length);
  return { ...wall, ...read, loaded: computed(() => wall.loaded.value && read.readStateReady.value), activities, unread,
    markAllRead: () => read.markAllActivityRead(activities.value.reduce((latest, item) => Math.max(latest, item.time), 0)),
  };
}
