import type { Entree } from '../types/moodwall';
export type ActivityType = 'heart' | 'comment' | 'mention' | 'reply' | 'commentHeart' | 'tag';
export type ActivityEvent = { id: string; time: number; legacyIds?: string[] };
export type ActivityItem = {
  id: string; postId: string; title: string; type: ActivityType; author: string;
  actorCount: number; eventCount: number; time: number; timestamp: Entree['created_at'];
  commentId?: string; events: ActivityEvent[]; actorsLabel: string; action: string;
};
export function buildActivities(posts: Entree[], userId: string,
  commentsFor: (postId: string) => Entree[], heartsFor: (postId: string) => Entree[],
  commentHeartsFor: (postId: string) => Entree[] = () => [], memberSince = 0): ActivityItem[] {
  if (!userId) return [];
  function broadcastForMember(entry: Entree) {
    const stamp = (entry.everyoneAt || entry.created_at)?.toMillis();
    return !!entry.mentionEveryone && stamp !== undefined && stamp >= memberSince;
  }
  const result: ActivityItem[] = [];
  function add(post: Entree, type: ActivityType, entries: Entree[], grouped: boolean, commentId?: string, groupId?: string) {
    if (!entries.length) return;
    const rows = entries.slice().sort((a, b) => (b.created_at?.toMillis() || 0) - (a.created_at?.toMillis() || 0) || b.id.localeCompare(a.id));
    const latest = rows[0], actorCount = new Set(rows.map(row => row.user_id)).size;
    const plural = actorCount > 1, anonymous = type === 'heart' || type === 'commentHeart';
    const author = anonymous ? (plural ? `${actorCount} personnes` : 'Une personne') : latest.auteur || 'Un membre';
    const actorsLabel = anonymous ? author
      : author + (plural ? ` et ${actorCount - 1} autre${actorCount > 2 ? 's' : ''} personne${actorCount > 2 ? 's' : ''}` : '');
    const action = type === 'heart' ? `${plural ? 'ont réagi' : 'a réagi'} à ta publication`
      : type === 'comment' ? `${plural ? 'ont commenté' : 'a commenté'} ta publication`
      : type === 'commentHeart' ? `${plural ? 'ont aimé' : 'a aimé'} ton commentaire sur`
      : type === 'reply' ? `${plural ? 'ont répondu' : 'a répondu'} à ton commentaire sur`
      : type === 'tag' ? 't’a identifié dans une publication' : 't’a mentionné dans un commentaire sur';
    result.push({
      id: grouped ? `group:${type}:${groupId || commentId || post.id}` : `${type}:${latest.id}`,
      postId: post.id, title: post.title || 'Publication', type, author, actorCount, eventCount: rows.length,
      timestamp: latest.created_at, time: latest.created_at?.toMillis() || 0,
      commentId: commentId || (['comment', 'mention', 'reply'].includes(type) ? latest.id : undefined),
      events: rows.map(row => ({ id: `${type}:${row.id}`, time: row.created_at?.toMillis() || 0,
        ...(type === 'comment' && row.mentions?.some(person => person.user_id === userId) ? { legacyIds: ['mention:' + row.id] } : {}) })), actorsLabel, action,
    });
  }
  for (const post of posts) {
    if (post.supprime) continue;
    const allComments = commentsFor(post.id), byId = new Map(allComments.map(row => [row.id, row]));
    const comments = allComments.filter(row => !row.supprime && row.user_id !== userId);
    if (post.user_id === userId) {
      add(post, 'heart', heartsFor(post.id).filter(row => row.user_id !== userId), true);
      add(post, 'comment', comments, true);
    }
    const repliesByParent = new Map<string, Entree[]>();
    for (const comment of comments) {
      if (comment.mentions?.some(person => person.user_id === userId) || broadcastForMember(comment)) {
        add(post, 'mention', [{ ...comment, created_at: comment.mentionEveryone ? comment.everyoneAt || comment.created_at : comment.created_at }], false);
      }
      if (comment.parent_id && byId.get(comment.parent_id)?.user_id === userId) {
        const rows = repliesByParent.get(comment.parent_id) || []; rows.push(comment); repliesByParent.set(comment.parent_id, rows);
      }
    }
    for (const [parentId, rows] of repliesByParent) add(post, 'reply', rows, true, undefined, parentId);
    const heartsByComment = new Map<string, Entree[]>();
    for (const reaction of commentHeartsFor(post.id)) {
      if (reaction.user_id === userId || !reaction.comment_id) continue;
      const comment = byId.get(reaction.comment_id);
      if (!comment || comment.supprime || comment.user_id !== userId) continue;
      const rows = heartsByComment.get(comment.id) || []; rows.push(reaction); heartsByComment.set(comment.id, rows);
    }
    for (const [commentId, reactions] of heartsByComment) add(post, 'commentHeart', reactions, true, commentId);
    if (post.user_id !== userId && (post.taggedPeople?.some(person => person.user_id === userId) || broadcastForMember(post))) {
      const direct = post.taggedAt?.[userId] || post.created_at;
      const stamp = post.mentionEveryone && (post.everyoneAt?.toMillis() || 0) > (direct?.toMillis() || 0) ? post.everyoneAt : direct;
      add(post, 'tag', [{ ...post, created_at: stamp }], false);
    }
  }
  return result.sort((a, b) => b.time - a.time || a.id.localeCompare(b.id));
}
